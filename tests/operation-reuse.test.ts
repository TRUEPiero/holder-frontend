import { beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ApiFailure, createClient } from '../app/composables/api'
import { useCashboxStore } from '../app/stores/cashbox'
import { useProjectStore } from '../app/stores/project'
import { useUserStore } from '../app/stores/user'
import { executeIntent } from '../app/components/features/transaction-transfer/lib/transfer'
import { createFavorite, deleteFavorite, listFavorites, readFavorite, updateFavorite,
    type Favorite, type FavoriteFields } from '../app/components/entities/transaction'

const fields: FavoriteFields = {
    type: 'expense', cashboxId: 2, title: 'Lunch', amount: '15.99',
    description: null, categoryId: 4, tagIds: [1, 3]
}
const row: Favorite = { ...fields, available: true, id: 8, version: 3 }
const intent = () => ({
    favorite: { id: 8, version: 3 }, projectId: 7, from: 2, to: 0, amount: '9007199254740993.99',
    key: crypto.randomUUID(), started: Date.now(), description: ''
})
const boxes = [1, 2].map(id => ({ id, title: String(id), balance: '0', description: '' }))

beforeEach(() => {
    setActivePinia(createPinia())
    useProjectStore().enter(7)
    useCashboxStore().setCashboxes(boxes)
    const { api } = createClient('3000', vi.fn())
    vi.stubGlobal('useNuxtApp', () => ({ $holder: { api } }))
    vi.stubGlobal('useApi', () => api)
    vi.stubGlobal('ApiFailure', ApiFailure)
})

test('personal templates preserve all tags and version, delete uses query only', async () => {
    const fetcher = vi.fn().mockImplementation(async () => Response.json({ data: row }))
    vi.stubGlobal('fetch', fetcher)
    const key = crypto.randomUUID()
    await createFavorite(7, fields, key)
    await updateFavorite(7, row, { ...fields, title: 'Dinner' })
    await deleteFavorite(7, row)
    expect(new Headers(fetcher.mock.calls[0]?.[1].headers).get('idempotency-key')).toBe(key)
    expect(JSON.parse(fetcher.mock.calls[1]?.[1].body)).toEqual({ ...fields, title: 'Dinner', version: 3 })
    expect(String(fetcher.mock.calls[2]?.[0])).toContain('/favorites/8?version=3')
    expect(fetcher.mock.calls[2]?.[1].body).toBeUndefined()
})

test('stale version never leaves a payment pending or retries', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ code: 'FAVORITE_CONFLICT' }, { status: 409 }))
    vi.stubGlobal('fetch', fetcher)
    const store = useCashboxStore()
    await expect(executeIntent(store, intent())).rejects.toMatchObject({ status: 409 })
    expect(store.pending).toBeNull()
    expect(fetcher).toHaveBeenCalledTimes(1)
})

test('lost reply keeps immutable application, replay cannot substitute another amount', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('timeout'))
        .mockResolvedValueOnce(Response.json({ data: {} }))
        .mockResolvedValueOnce(Response.json({ data: boxes[1] }))
    vi.stubGlobal('fetch', fetcher)
    const store = useCashboxStore()
    const command = intent()
    await expect(executeIntent(store, command)).rejects.toMatchObject({ status: 0 })
    expect(await executeIntent(store, command)).toBe(false)
    expect(await executeIntent(store, { ...command, amount: '1' }, 7)).toBe(true)
    for (const [url, options] of fetcher.mock.calls.slice(0, 2)) {
        expect(String(url)).toContain('/favorites/8/apply')
        expect(new Headers(options.headers).get('idempotency-key')).toBe(command.key)
        expect(JSON.parse(options.body)).toEqual({ amount: command.amount, version: 3 })
    }
    expect(store.pending).toBeNull()
})

test.each(['project', 'logout'])('late application after %s cannot refresh the next scope', async action => {
    let finish = () => {}
    const wait = new Promise<void>(resolve => { finish = resolve })
    const fetcher = vi.fn(async () => { await wait; return Response.json({ data: {} }) })
    vi.stubGlobal('fetch', fetcher)
    const store = useCashboxStore()
    const result = executeIntent(store, intent())
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledOnce())
    if (action === 'project') useProjectStore().enter(9)
    else useUserStore().unauthorize()
    finish()
    expect(await result).toBe(false)
    expect(store.pending).toBeNull()
    expect(store.cashboxes).toEqual([])
    expect(fetcher).toHaveBeenCalledOnce()
})

test('denial and empty page are distinct, cursor goes to the project endpoint', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({}, { status: 403 }))
        .mockResolvedValueOnce(Response.json({ data: [], nextAfterId: null }))
    vi.stubGlobal('fetch', fetcher)
    await expect(readFavorite(7, 8)).rejects.toMatchObject({ status: 403 })
    expect((await listFavorites(7, 8)).data).toEqual([])
    expect(String(fetcher.mock.calls[1]?.[0])).toContain('afterId=8')
})

test('both balance reads can fail after commit without resubmitting payment', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ data: {} })).mockRejectedValue(new Error('offline'))
    vi.stubGlobal('fetch', fetcher)
    const store = useCashboxStore()
    const { favorite, ...transfer } = intent()
    expect(favorite.id).toBe(8)
    expect(await executeIntent(store, { ...transfer, to: 1 })).toBe(true)
    expect(store.stale.sort()).toEqual([1, 2])
    expect(store.pending).toBeNull()
    await store.refresh(7, store.stale)
    expect(fetcher.mock.calls.filter(([, options]) => options.method === 'POST')).toHaveLength(1)
})
