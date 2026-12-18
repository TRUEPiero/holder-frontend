import { budgetDayUnit, budgetProgress } from '../app/components/widgets/project/info/lib/insights'
import { budgetAmount, budgetDays } from '../app/components/features/budget-create/lib/input'
import { useBudget } from '../app/components/widgets/project/info/model/useBudget'
import { createApp, reactive, nextTick } from 'vue'
import { expect, test, vi, afterEach } from 'vitest'
import { createClient } from '../app/composables/api'
import { createBudget, getActiveBudget, getBudgetHistory } from '../app/components/entities/budget'

afterEach(() => vi.unstubAllGlobals())
const body = { amount: '9007199254740993.01', startDate: new Date(2026, 0, 1), endDate: new Date(2026, 0, 2) }
const row = { ...body, isActive: true, title: '', description: '', cashboxId: 2, spent: '-1', remaining: '9007199254740994.01' }
function client(response: unknown) {
    const fetcher = vi.fn(async (_url: string, _options: RequestInit) => Response.json(response))
    vi.stubGlobal('fetch', fetcher)
    const $holder = createClient('https://api.example.invalid', vi.fn())
    vi.stubGlobal('useNuxtApp', () => ({ $holder }))
    return fetcher
}

test('budget routes reject invalid scope and distinguish null from missing data', async () => {
    const fetcher = client({ data: null })
    await expect(getActiveBudget(0, 1)).rejects.toMatchObject({ status: 422 })
    await expect(getBudgetHistory(1, -3)).rejects.toThrow()
    expect(fetcher).not.toHaveBeenCalled()
    expect(await getActiveBudget(1, 2)).toBeNull()
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://api.example.invalid/project/1/cashbox/2/budget')
    client({})
    await expect(getActiveBudget(1, 2)).rejects.toThrow()
})

test('BF04 clamps only the bar and preserves decimal digits and plural forms', () => {
    expect(budgetProgress('3.13', 'ru')).toEqual({ value: 3.13, label: '3,13\u00a0%' })
    expect(budgetProgress('-10', 'en')).toEqual({ value: 0, label: '−10%' })
    expect(budgetProgress('120', 'en')).toEqual({ value: 100, label: '120%' })
    expect(budgetProgress('9007199254740993.01', 'en').label).toBe('9,007,199,254,740,993.01%')
    for (const locale of ['ru', 'en']) {
        expect([0, 1, 2, 5, 11, 21].map(n => budgetDayUnit(n, locale))).toEqual(locale === 'ru'
            ? ['many', 'one', 'few', 'many', 'many', 'one'] : ['other', 'one', 'other', 'other', 'other', 'other'])
    }
})

const indicators = { usedPercent: '25', remainingDays: 3, dailyRecommendation: '300' }
const current = { ...row, amount: '1200', spent: '300', remaining: '900', ...indicators }

test('BF04 reads all indicators in one scoped request and keeps history independent', async () => {
    const fetcher = client({ data: current })
    expect(await getActiveBudget(1, 2)).toMatchObject({ insights: indicators })
    expect(fetcher).toHaveBeenCalledOnce()
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://api.example.invalid/project/1/cashbox/2/budget')
    client({ data: [row] })
    expect((await getBudgetHistory(1, 2))[0]).not.toHaveProperty('insights')
    client({ data: null })
    expect(await getActiveBudget(1, 2)).toBeNull()
    client({}).mockImplementationOnce(async () => Response.json({ code: 'FORBIDDEN' }, { status: 403 }))
    await expect(getActiveBudget(1, 2)).rejects.toMatchObject({ status: 403 })
})

test('BF04 null and zero are distinct, invalid indicators only disable insights', async () => {
    for (const dailyRecommendation of [null, '0']) {
        client({ data: { ...current, dailyRecommendation } })
        expect((await getActiveBudget(1, 2))?.insights?.dailyRecommendation).toBe(dailyRecommendation)
    }
    for (const patch of [{ usedPercent: 25 }, { remainingDays: -1 }, { remainingDays: 1.5 },
        { dailyRecommendation: undefined }, { dailyRecommendation: '-1' }, { usedPercent: 'NaN' }]) {
        client({ data: { ...current, ...patch } })
        expect(await getActiveBudget(1, 2)).toMatchObject({ remaining: '900', insights: null })
    }
    client({ data: { ...current, cashboxId: 99 } })
    await expect(getActiveBudget(1, 2)).rejects.toThrow()
})

test('exact read and write, ordered history including duplicate and future rows', async () => {
    const fetcher = client({ data: row })
    expect(await getActiveBudget(1, 2)).toEqual({ ...row, insights: null })
    expect(await createBudget(1, 2, body)).toEqual({ ...row, insights: null })
    const post = fetcher.mock.calls[1]
    expect(post?.[0]).toBe('https://api.example.invalid/project/1/cashbox/2/budget')
    expect(post?.[1].method).toBe('POST')
    expect(new Headers(post?.[1].headers).has('Idempotency-Key')).toBe(false)
    expect(JSON.parse(String(post?.[1].body))).toEqual(JSON.parse(JSON.stringify(body)))
    const history = client({ data: [{ ...row, amount: '1e-9', startDate: '2099-01-01T00:00:00Z', endDate: '2099-02-01T00:00:00Z' }, row, row, { ...row, isActive: false }] })
    const rows = await getBudgetHistory(1, 2)
    expect(rows.map(item => item.amount)).toEqual(['1e-9', body.amount, body.amount, body.amount])
    expect(rows[3]?.isActive).toBe(false)
    expect(history.mock.calls[0]?.[0]).toBe('https://api.example.invalid/project/1/cashbox/2/budget/history')
})

test('invalid history rejects the entire list, including wrong cashbox and lossy decimals', async () => {
    for (const change of [{ cashboxId: 3 }, { amount: 12 }, { endDate: 'bad' }, { amount: '0' }]) {
        client({ data: [row, { ...row, ...change }] })
        await expect(getBudgetHistory(1, 2)).rejects.toThrow()
    }
    for (const remaining of ['0', '-0.001']) {
        client({ data: { ...row, remaining } })
        expect((await getActiveBudget(1, 2))?.remaining).toBe(remaining)
    }
})

test('positive exact input and inclusive local calendar days', () => {
    expect(budgetAmount('009007199254740993,01')).toBe('9007199254740993.01')
    for (const value of ['0', '-1', '1.001', '1e3', '9'.repeat(36)]) expect(budgetAmount(value)).toBeUndefined()
    expect(budgetDays('2026-02-31', '2026-03-10')).toBeUndefined()
    expect(budgetDays('2026-03-01', '2026-02-28')).toBeUndefined()
    for (const day of ['2026-03-08', '2026-03-31', '2026-11-01']) {
        const period = budgetDays(day, day)
        expect(period?.startDate).toEqual(new Date(day + 'T00:00:00'))
        expect(period?.endDate).toEqual(new Date(day + 'T23:59:59.999'))
    }
})

test.each([401, 403, 404, 409, 422])('POST failure %i never replays', async status => {
    const fetcher = client({})
    fetcher.mockImplementation(async url => url.endsWith('/auth/refresh') ? Response.json(true)
        : Response.json({ code: status === 404 ? 'DATE_NOT_VALID' : 'ERROR' }, { status }))
    await expect(createBudget(1, 2, body)).rejects.toMatchObject(status === 404 ? { status, code: 'DATE_NOT_VALID' } : { status })
    expect(fetcher.mock.calls.filter(([url]) => url.endsWith('/budget'))).toHaveLength(1)
})

test.each(['logout', 'switch', 'delete', 'generation', 'revision', 'retry', 'unmount'])('late active GET after %s', async action => {
    const boxes = reactive({ active: { id: 2 }, revisions: { 2: 1 }, stale: [] })
    const user = reactive({ user: { id: 7 } })
    const project = reactive({ id: 1, generation: 1 })
    vi.stubGlobal('useCashboxStore', () => boxes)
    vi.stubGlobal('useUserStore', () => user)
    vi.stubGlobal('useProjectStore', () => project)
    vi.stubGlobal('useI18n', () => ({ t: String }))
    vi.stubGlobal('useToast', () => ({ add: vi.fn() }))
    const fetcher = client({ data: null })
    let finish = () => {}
    fetcher.mockImplementationOnce(() => new Promise(resolve => {
        finish = () => resolve(Response.json({ data: current }))
    }))
    let state: ReturnType<typeof useBudget> | undefined
    const app = createApp({ setup() { state = useBudget(1, 2); return () => null } })
    app.mount(document.createElement('div'))
    if (!state) throw Error('not mounted')
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledOnce())
    if (action === 'logout') Object.assign(user, { user: null })
    if (action === 'switch') user.user.id++
    if (action === 'delete') Object.assign(boxes, { active: undefined })
    if (action === 'generation') { project.id = 2; project.generation++; project.id = 1 }
    if (action === 'revision') boxes.revisions[2]++
    if (action === 'retry') await state.refresh()
    if (action === 'unmount') app.unmount()
    finish()
    await nextTick()
    if (action !== 'unmount') await vi.waitFor(() => expect(state?.loading.value).toBe(false))
    expect(state.active.value).toBe(action === 'retry' ? null : undefined)
    expect(state.insights.value).toBeUndefined()
    if (action === 'retry') {
        fetcher.mockResolvedValueOnce(Response.json({ data: current }))
        await state.refresh()
        expect(state.insights.value).toEqual(indicators)
        Object.assign(boxes, { stale: [2] })
        expect(state.insights.value).toBeUndefined()
        expect(fetcher.mock.calls.every(([, options]) => options.method !== 'POST')).toBe(true)
    }
    if (action !== 'unmount') app.unmount()
})
