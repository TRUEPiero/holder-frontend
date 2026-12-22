import { beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ApiFailure, createClient } from '../app/composables/api'
import { useCashboxStore } from '../app/stores/cashbox'
import { executeIntent, normalizeAmount } from '../app/components/features/transaction-transfer/lib/transfer'

const boxes = [1, 2].map(id => ({ id, title: String(id), balance: '0', description: '' }))
const intent = () => ({
    projectId: 7, from: 1, to: 2, key: crypto.randomUUID(), started: Date.now(),
    amount: '9007199254740993.01', description: ''
})

beforeEach(() => {
    setActivePinia(createPinia())
    useCashboxStore().setCashboxes(boxes)
    const { api } = createClient('3000', vi.fn())
    vi.stubGlobal('useApi', () => api)
    vi.stubGlobal('ApiFailure', ApiFailure)
})

test('T02 decimal input respects the server range and kopecks', () => {
    for (const raw of ['0', '00.00', '-1', '1e2', '1.111', '1,2.3', '1' + '0'.repeat(35), '0'.repeat(100) + '1']) {
        expect(normalizeAmount(raw)).toBeUndefined()
    }
    expect(normalizeAmount('000,01')).toBe('0.01')
    const max = '9'.repeat(35) + '.99'
    expect(normalizeAmount(max)).toBe(max)
    expect(normalizeAmount(intent().amount)).toBe(intent().amount)
})

test('T01 T09 double submission, refresh and new untagged operation', async () => {
    const store = useCashboxStore()
    const writes: { key: string | null, body: string }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        if (url.endsWith('refresh')) return Response.json(true)
        if (init.method === 'POST') {
            writes.push({ key: new Headers(init.headers).get('idempotency-key'), body: String(init.body) })
            if (writes.length === 1) return Response.json({}, { status: 401 })
        }
        return Response.json({ data: boxes[url.endsWith('/2') ? 1 : 0] })
    })
    const command = { ...intent(), tag: 'Food' }
    const first = executeIntent(store, command)
    expect(await executeIntent(store, intent())).toBe(false)
    expect(await first).toBe(true)
    expect(writes).toHaveLength(2)
    expect(writes[1]).toEqual(writes[0])
    expect(writes[0]?.key).toBe(command.key)
    expect(JSON.parse(writes[0]?.body ?? '')).toMatchObject({ amount: command.amount, tag: { title: 'Food' } })
    await executeIntent(store, { ...intent(), from: 0 })
    expect(writes[2]?.key).not.toBe(command.key)
    const external = JSON.parse(writes[2]?.body ?? '')
    expect(external.amount).toBe(command.amount)
    expect(external.tag).toBeUndefined()
})

test('T01 timeout requires explicit retry, conflict blocks further requests', async () => {
    const store = useCashboxStore()
    const command = intent()
    const fetcher = vi.fn().mockRejectedValueOnce(new Error())
        .mockResolvedValueOnce(Response.json({ code: 'IDEMPOTENCY_CONFLICT' }, { status: 409 }))
    vi.stubGlobal('fetch', fetcher)
    await expect(executeIntent(store, command)).rejects.toMatchObject({ status: 0 })
    expect(store.outcome).toBe('unknown')
    expect(await executeIntent(store, command)).toBe(false)
    expect(await executeIntent(store, intent(), 7)).toBe(false)
    expect(fetcher).toHaveBeenCalledTimes(1)
    await expect(executeIntent(store, command, 7)).rejects.toMatchObject({ status: 409 })
    expect(await executeIntent(store, command, 7)).toBe(false)
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher.mock.calls[0]?.[1].body).toEqual(fetcher.mock.calls[1]?.[1].body)
})

test('T01 expired key never replays', async () => {
    const store = useCashboxStore()
    const command = { ...intent(), started: Date.now() - 7 * 86400000 }
    store.pending = command
    store.outcome = 'unknown'
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    expect(await executeIntent(store, command, 7)).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
})

test.each([0, 1])('T08 newer read wins, first completion %i', async first => {
    const store = useCashboxStore()
    store.setActive(boxes[0])
    const pending: Array<(r: Response) => void> = []
    vi.stubGlobal('fetch', () => new Promise<Response>(resolve => pending.push(resolve)))
    const reads = [store.refresh(7, [1, 1]), store.refresh(7, [1])]
    await vi.waitFor(() => expect(pending).toHaveLength(2))
    for (const index of [first, 1 - first]) {
        pending[index]?.(Response.json({ data: { ...boxes[0], balance: String(index) } }))
        await reads[index]
    }
    expect(store.active?.balance).toBe('1')
    expect(store.cashboxes[0]?.balance).toBe('1')
})

test('T08 partial read failure only retries GET', async () => {
    const store = useCashboxStore()
    const methods: string[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        methods.push(init.method ?? '')
        if (url.endsWith('/2') && methods.length === 3) throw new Error()
        return Response.json({ data: boxes[url.endsWith('/2') ? 1 : 0] })
    })
    expect(await executeIntent(store, intent())).toBe(true)
    expect(store.stale).toEqual([2])
    await store.refresh(7, store.stale)
    expect(store.stale).toEqual([])
    expect(methods).toEqual(['POST', 'GET', 'GET', 'GET'])
})

test('classification conflict releases only the rejected command and preserves exact payload', async () => {
    const store = useCashboxStore()
    const command = { ...intent(), to: 0, categoryId: 3, tag: 'Food' }
    const writes: unknown[] = []
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
        writes.push(JSON.parse(String(init.body)))
        return Response.json({ code: 'CLASSIFICATION_CONFLICT' }, { status: 409 })
    })
    await expect(executeIntent(store, command)).rejects.toMatchObject({ status: 409 })
    expect(store.pending).toBeNull()
    expect(store.outcome).toBe('idle')
    expect(writes).toEqual([{ type: 'expense', amount: command.amount, description: '',
        categoryId: 3, tag: { title: 'Food' } }])
})

test('internal transfers never include a stale category from the external form', async () => {
    const store = useCashboxStore()
    const command = { ...intent(), categoryId: 5 }
    const writes: unknown[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        if (init.method === 'POST') writes.push(JSON.parse(String(init.body)))
        return Response.json({ data: boxes[url.endsWith('/2') ? 1 : 0] })
    })
    await executeIntent(store, command)
    expect(writes).toEqual([{ to: 2, amount: command.amount, description: '' }])
})

test('a late list cannot undo either side of a refresh or clear a pending operation', async () => {
    const store = useCashboxStore()
    const command = intent()
    store.pending = command
    vi.stubGlobal('fetch', async (url: string) => {
        const id = Number(url.split('/').pop())
        return Response.json({ data: { ...boxes[id - 1], balance: id === 1 ? '-42' : '42' } })
    })
    const before = { ...store.revisions }
    const refresh = store.refresh(7, [1, 2])
    const during = { ...store.revisions }
    await refresh
    for (const snapshot of [before, during]) {
        store.reconcileList(boxes, snapshot)
        expect(store.cashboxes.map(box => box.balance)).toEqual(['-42', '42'])
        expect(store.pending?.key).toBe(command.key)
    }
})
