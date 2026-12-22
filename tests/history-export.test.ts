import { beforeEach, expect, test, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import HistoryExport from '../app/components/features/transaction-history/ui/HistoryExport.vue'
import { createClient } from '../app/composables/api'
import { exportHistory } from '../app/components/features/transaction-history/lib/csv'

const fetcher = vi.fn<typeof fetch>()
const header = 'id,createdAt,direction,amount,tag,description,status\r\n'
const timestamp = '2026-03-29T00:59:59.999Z'

function row(id: number) {
    return { id, cashboxId: 7, type: 'expense', amount: '9007199254740993.99',
        createdAt: timestamp, cancellationStatus: 'active', tag: null, description: null }
}

function page(ids: number[], nextCursor: string | null) {
    return Response.json({ data: ids.map(row), nextCursor })
}

function read(blob: Blob) {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = reject
        reader.readAsText(blob)
    })
}

const download = (signal = new AbortController().signal) => exportHistory(2, 7, {}, signal, vi.fn())

beforeEach(() => {
    fetcher.mockReset()
    vi.stubGlobal('fetch', fetcher)
    const { api } = createClient('3000', vi.fn())
    vi.stubGlobal('useNuxtApp', () => ({ $holder: { api } }))
})

test('three pages start at the beginning, freeze filters and preserve exact amounts and ordering', async () => {
    const filter = { start: new Date(timestamp), end: new Date('2026-03-30T00:00:00Z'), tag: 4 }
    fetcher.mockResolvedValueOnce(page([5,4], 'a')).mockResolvedValueOnce(page([4,3], 'b'))
        .mockResolvedValueOnce(page([2,1], null))
    const counts: number[] = []
    const result = await exportHistory(2, 7, filter, new AbortController().signal, count => {
        counts.push(count)
        filter.start.setTime(0)
        filter.tag = 5
    })
    expect(counts).toEqual([2,3,5])
    const queries = fetcher.mock.calls.map(([url]) => new URL(String(url)).searchParams)
    expect(queries.map(query => query.get('cursor'))).toEqual([null, 'a', 'b'])
    for (const query of queries) {
        expect(query.get('start')).toBe(timestamp)
        expect(query.get('end')).toBe(filter.end.toISOString())
        expect(query.get('tag')).toBe('4')
        expect(query.get('paged')).toBe('true')
    }
    const csv = await read(result)
    expect(csv).toBe(header + [5,4,3,2,1].map(id =>
        id + ',2026-03-29T00:59:59.999+00:00,expense,9007199254740993.99,"","",active\r\n').join(''))
})

test.each(['=1+2','+2','-4','@SUM(A1)','  =A1','\t=2','\r\n+3'])('escape formula prefixes and quoted multiline fields: %j', async prefix => {
    const description = prefix + ',"кофе"\r\nчай'
    const entry = { ...row(1), tag: { title: prefix }, description, cancellationStatus: 'compensation' }
    fetcher.mockResolvedValueOnce(Response.json({ data: [entry], nextCursor: null }))
    const csv = await read(await download())
    expect(csv).toContain(`"'${prefix}","'${prefix},""кофе""\r\nчай",compensation\r\n`)
})

test('looping or missing cursor cannot produce a partial file', async () => {
    fetcher.mockResolvedValueOnce(page([3], 'a')).mockResolvedValueOnce(page([2], 'b'))
        .mockResolvedValueOnce(page([1], 'a')).mockResolvedValueOnce(Response.json({ data: [row(3)] }))
    await expect(download()).rejects.toMatchObject({ code: 'INVALID_HISTORY_CURSOR' })
    await expect(download()).rejects.toMatchObject({ code: 'INVALID_HISTORY_CURSOR' })
})

test.each([0,403,404])('page failure %i does not yield a file and retry starts fresh', async status => {
    fetcher.mockResolvedValueOnce(page([2], 'next'))
    if (status) fetcher.mockResolvedValueOnce(Response.json({}, { status }))
    else fetcher.mockRejectedValueOnce(new Error('offline'))
    fetcher.mockResolvedValueOnce(page([], null))
    await expect(download()).rejects.toMatchObject({ status })
    expect(await read(await download())).toBe(header)
    expect(String(fetcher.mock.calls[2]?.[0])).not.toContain('cursor=')
})

test('reject a response for a different account', async () => {
    fetcher.mockResolvedValueOnce(Response.json({ data: [{ ...row(1), cashboxId: 8 }], nextCursor: null }))
    await expect(download()).rejects.toMatchObject({ status: 500 })
})

test('cancellation while waiting discards even a successful late last page', async () => {
    const controller = new AbortController()
    let release = () => {}
    const delayed = new Promise<void>(resolve => { release = resolve })
    fetcher.mockResolvedValueOnce(page([2], 'next')).mockImplementationOnce(async () => {
        await delayed
        return page([1], null)
    })
    const pending = download(controller.signal)
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
    controller.abort()
    release()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
})

test.each(['account', 'project', 'logout', 'filter'])('discard the pending file after changing %s', async change => {
    const project = reactive({ id: 2, generation: 1, role: 'viewer' })
    const user = reactive<{ user: { id: number } | null }>({ user: { id: 3 } })
    const boxes = reactive({ activeId: 7, active: { title: 'Cash' } })
    vi.stubGlobal('useI18n', () => ({ t: (key: string) => key, locale: ref('en') }))
    vi.stubGlobal('useProjectStore', () => project)
    vi.stubGlobal('useUserStore', () => user)
    vi.stubGlobal('useCashboxStore', () => boxes)
    const link = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    let release = () => {}
    const delayed = new Promise<void>(resolve => { release = resolve })
    fetcher.mockImplementationOnce(async () => {
        await delayed
        return page([1], null)
    })
    const wrapper = mount(HistoryExport, {
        props: { pid: 2, cid: 7, filter: {}, disabled: false },
        global: { stubs: {
            UModal: { props: ['open'], template: `<div><button @click="$emit('update:open', true)">open</button><slot v-if="open" name="body" /></div>` },
            UButton: { template: '<button><slot /></button>' }, UProgress: true
        } }
    })
    await wrapper.get('button').trigger('click')
    await wrapper.get('button:last-child').trigger('click')
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledOnce())
    if (change === 'account') boxes.activeId++
    if (change === 'project') project.generation++
    if (change === 'logout') user.user = null
    if (change === 'filter') await wrapper.setProps({ filter: { tag: 4 } })
    release()
    await flushPromises()
    expect(fetcher.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
    expect(wrapper.text()).toBe('open')
    expect(link).not.toHaveBeenCalled()
    wrapper.unmount()
    link.mockRestore()
})
