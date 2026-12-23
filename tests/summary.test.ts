import { expenses } from '../app/components/entities/project/api/expenses'
import { instant } from '../app/utils/instant'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import { afterEach, expect, test, vi } from 'vitest'
import { createClient } from '../app/composables/api'
import { getProjectSummary, type ProjectSummaryData } from '../app/components/entities/project/api/getSummary'
import { summaryQuery, widths } from '../app/components/widgets/project/info/lib/summary'
import Summary from '../app/components/widgets/project/info/ui/ProjectSummary.vue'

const now = new Date(2026, 11, 18, 12, 0, 0, 123)
const filters = { from: '2026-12-01', to: '2026-12-18', all: false, ids: [7, 2, 7] }
const query = { start: new Date(2026, 11, 1).toISOString(), end: now.toISOString(), cashboxIds: '2,7' }

test('inclusive local dates, exact now and unique scoped IDs', () => {
    expect(summaryQuery(filters, [2, 7], now)).toEqual(query)
    for (const invalid of [{ ids: [] }, { ids: [9] }, { from: '2026-12-20' }, { to: '2026-12-19' }, { from: '2026-02-30' }]) {
        expect(summaryQuery({ ...filters, ...invalid }, [2, 7], now)).toBeUndefined()
    }
    for (const day of ['2026-03-08', '2026-11-01']) {
        const result = summaryQuery({ ...filters, from: day, to: day, all: true }, [], now)
        expect(result).toEqual({ start: new Date(day + 'T00:00:00').toISOString(),
            end: new Date(day + 'T23:59:59.999').toISOString() })
    }
    expect(widths(['-9007199254740993.01', '9007199254740993.01', '0'])).toEqual([100, 100, 0])
    expect(widths(['0'])).toEqual([0])
})

function snapshot(url: string) {
    const params = new URL(url).searchParams
    const end = params.get('end')
    return { projectId: 1, start: params.get('start'), end, balanceAsOf: end,
        balance: '9007199254740993.01', income: '0', expense: '0', net: '0',
        cashboxes: [], expensesByTag: [], operationCount: 0 }
}

function client(fetcher: typeof fetch) {
    vi.stubGlobal('fetch', fetcher)
    const $holder = createClient('https://api.example.invalid', vi.fn())
    vi.stubGlobal('useNuxtApp', () => ({ $holder }))
}

test('expense drilldown preserves scope, counts compensations once and rejects drift', async () => {
    const group = { pid: 1, tagId: null, title: '', period: query, amount: '9007199254740993.01' }
    const row = { id: 2, cashboxId: 7, createdAt: query.end, operationKind: 'expense', signedExpense: '9007199254740993.12' }
    const first = { tagId: null, count: 2, total: group.amount, data: [row], nextCursor: 'next' }
    const last = { ...first, nextCursor: null, data: [{ ...row, id: 1, operationKind: 'compensation', signedExpense: '-0.11' }] }
    const fetcher = vi.fn(async (url: string) => Response.json(url.includes('cursor=next') ? last : first))
    client(fetcher)
    const page = await expenses(group)
    expect((await expenses(group, page)).data).toHaveLength(2)
    expect(Object.fromEntries(new URL(fetcher.mock.calls[0]![0]).searchParams)).toEqual({ ...query, tag: 'none', limit: '50' })
    last.total = '0'
    await expect(expenses(group, page)).rejects.toMatchObject({ status: 409 })
})

test('Eden preserves milliseconds, rejects invalid DTOs and sends no pagination', async () => {
    let patch: Record<string, unknown> = {}
    const fetcher = vi.fn(async (url: string) => Response.json({ data: { ...snapshot(url), ...patch } }))
    client(fetcher)
    const data = await getProjectSummary(1, query)
    expect(data.balance).toBe('9007199254740993.01')
    expect(new URL(fetcher.mock.calls[0]?.[0] ?? '').pathname).toBe('/project/1/summary')
    expect(Object.fromEntries(new URL(fetcher.mock.calls[0]?.[0] ?? '').searchParams)).toEqual(query)
    for (patch of [{ projectId: 2 }, { balance: 42 }, { end: query.start }, { cashboxes: [{ id: 8, balance: '1' }] }]) {
        await expect(getProjectSummary(1, query)).rejects.toMatchObject({ status: 500 })
    }
    const balance: ProjectSummaryData['balance'] = data.balance
    expect(typeof balance).toBe('string')
})

test.each([true, false])('summary respects shared session refresh success=%s', async success => {
    let refreshed = false
    const fetcher = vi.fn(async (url: string) => {
        if (url.endsWith('/auth/refresh') && success) {
            refreshed = true
            return Response.json(true)
        }
        return refreshed ? Response.json({ data: snapshot(url) }) : Response.json({}, { status: 401 })
    })
    client(fetcher)
    if (success) await expect(getProjectSummary(1, query)).resolves.toMatchObject({ projectId: 1 })
    else await expect(getProjectSummary(1, query)).rejects.toBeDefined()
    expect(fetcher).toHaveBeenCalledTimes(success ? 3 : 2)
})

afterEach(() => { vi.useRealTimers() })

async function settleSummary() {
    await vi.advanceTimersByTimeAsync(200)
    await flushPromises()
}

function mountOverview(count: number) {
    if (!vi.isFakeTimers()) vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const store = reactive({ setNeedReload: vi.fn(), cashboxes: Array.from({ length: count }, (_, i) =>
        ({ id: i + 1, title: 'Box ' + i, balance: '42' })) })
    vi.stubGlobal('useCashboxStore', () => store)
    const locale = ref('en')
    vi.stubGlobal('useI18n', () => ({ t: (key: string) => key, locale }))
    vi.stubGlobal('useToast', () => ({ add: vi.fn() }))
    const wrapper = mount(Summary, { props: { projectId: 1 }, global: {
        stubs: {
            UButton: { template: '<button><slot /></button>' },
            UCheckbox: { name: 'UCheckbox', props: ['modelValue'], template: '<div />' },
            UCheckboxGroup: { name: 'UCheckboxGroup', props: ['modelValue', 'items'], template: '<div />' }
        }
    } })
    return { wrapper, store, locale }
}

test('locale updates formatting without losing the account filter or reading again', async () => {
    const fetcher = vi.fn(async (url: string) => Response.json({ data: snapshot(url) }))
    client(fetcher)
    const { wrapper, locale } = mountOverview(2)
    await settleSummary()
    await wrapper.getComponent({ name: 'UCheckbox' }).setValue(false)
    const accounts = wrapper.getComponent({ name: 'UCheckboxGroup' })
    expect(accounts.props('items')[0]).toEqual({ value: '1', label: 'Box 0' })
    await accounts.setValue(['1'])
    await wrapper.get('form').trigger('submit')
    await settleSummary()
    locale.value = 'ru'
    await settleSummary()
    expect(wrapper.get('.balance-heading').text()).not.toMatch(/\d+:\d+:\d+/)
    expect(wrapper.get('.period').text()).toContain(Intl.DateTimeFormat().resolvedOptions().timeZone)
    expect(wrapper.get('.period').text()).not.toMatch(/\d+:\d+/)
    expect(accounts.props('modelValue')).toEqual(['1'])
    expect(wrapper.get('.balance').text()).toContain('₽')
    expect(fetcher).toHaveBeenCalledTimes(2)
    wrapper.unmount()
})

test.each([1, 30])('one read for %i accounts, fresh read on return, no balance mutation', async count => {
    const fetcher = vi.fn(async (url: string) => Response.json({ data: snapshot(url) }))
    client(fetcher)
    const { wrapper, store } = mountOverview(count)
    await settleSummary()
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('summary.empty')
    expect(wrapper.text()).toContain('9,007,199,254,740,993.01')
    expect(store.cashboxes[0]?.balance).toBe('42')
    expect(store.setNeedReload).toHaveBeenCalledWith(true)
    wrapper.unmount()
    const next = mountOverview(count)
    await settleSummary()
    expect(fetcher).toHaveBeenCalledTimes(2)
    next.wrapper.unmount()
})

test('historical turnover survives closure, signed reversals and untagged amounts stay distinct', async () => {
    client(vi.fn(async (url: string) => Response.json({ data: { ...snapshot(url),
        expense: '-12.345', net: '12.345', operationCount: 2,
        expensesByTag: [{ tagId: 1, title: 'Food', amount: '-14.345' },
            { tagId: null, title: null, amount: '2' }] } })))
    const { wrapper } = mountOverview(1)
    await settleSummary()
    expect(wrapper.text()).toContain('summary.none')
    expect(wrapper.text()).toContain('-12.345 RUB')
    expect(wrapper.text()).toContain('summary.untagged')
    expect(wrapper.text()).toContain('Food')
    expect(wrapper.findAll('.negative')).toHaveLength(1)
    wrapper.unmount()
})

test.each([403, 404, 422, 500, 0])('failure %i never becomes an empty overview', async status => {
    const fetcher = vi.fn(async (url: string) => {
        if (!status) throw new Error('offline')
        return Response.json({ code: 'DENIED' }, { status })
    })
    client(fetcher)
    const { wrapper } = mountOverview(1)
    await settleSummary()
    expect(wrapper.get('[role=alert]').text()).toMatch(/errors|invalid/)
    expect(wrapper.text()).not.toContain('summary.empty')
    if (!status || status === 422 || status === 500) {
        fetcher.mockImplementation(async url => Response.json({ data: snapshot(url) }))
        const retry = wrapper.get('[role=alert] button')
        await Promise.all([retry.trigger('click'), retry.trigger('click')])
        await settleSummary()
        expect(fetcher).toHaveBeenCalledTimes(2)
        expect(wrapper.text()).toContain('summary.empty')
    }
    wrapper.unmount()
})

test('latest filters win and removing a selected account clears the snapshot', async () => {
    let finish = () => {}
    const fetcher = vi.fn(async (url: string) => {
        if (!url.includes('cashboxIds')) await new Promise<void>(resolve => { finish = resolve })
        return Response.json({ data: { ...snapshot(url), balance: url.includes('cashboxIds') ? '123' : '999' } })
    })
    client(fetcher)
    const { wrapper, store } = mountOverview(2)
    await settleSummary()
    await wrapper.getComponent({ name: 'UCheckbox' }).setValue(false)
    await wrapper.getComponent({ name: 'UCheckboxGroup' }).setValue(['1'])
    await wrapper.get('form').trigger('submit')
    await wrapper.get('form').trigger('submit')
    await settleSummary()
    finish()
    await flushPromises()
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('123.00')
    expect(wrapper.text()).not.toContain('999.00')
    store.cashboxes.shift()
    await flushPromises()
    expect(wrapper.text()).not.toContain('123.00')
    expect(fetcher).toHaveBeenCalledTimes(2)
    wrapper.unmount()
})

test('a clock 35 ms ahead keeps the exact current balance boundary in one request', async () => {
    const fetcher = vi.fn(async (url: string) => {
        const data = snapshot(url)
        if (Date.parse(data.end!) > Date.now() - 35) return Response.json({}, { status: 422 })
        return Response.json({ data })
    })
    client(fetcher)
    const { wrapper } = mountOverview(1)
    const opened = new Date().toISOString()
    await settleSummary()
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(snapshot(fetcher.mock.calls[0]![0]).end).toBe(opened)
    expect(wrapper.find('.balance').exists()).toBe(true)
    wrapper.unmount()
})

test('leaving during the clock skew window cancels the queued read', async () => {
    const fetcher = vi.fn()
    client(fetcher)
    const { wrapper } = mountOverview(1)
    wrapper.unmount()
    await settleSummary()
    expect(fetcher).not.toHaveBeenCalled()
})

test('summary and history render the same instant for Eden dates and ISO offsets', () => {
    const text = '2026-12-21T12:30:00.123+05:00'
    const expected = Date.UTC(2026, 11, 21, 7, 30, 0, 123)
    expect(instant(text)).toBe(expected)
    expect(instant(new Date(text))).toBe(expected)
})
