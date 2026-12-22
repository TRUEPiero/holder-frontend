import { effectScope } from 'vue'
import { beforeEach, expect, test, vi } from 'vitest'
import { ApiFailure, createClient } from '../app/composables/api'
import {
    budgetDays, budgetMoney, createSchedule, listLimits, readLimit,
    updateLimit, useBudgetPages, type ScheduleInput
} from '../app/components/entities/budget'

beforeEach(() => {
    const { api } = createClient('3000', vi.fn())
    vi.stubGlobal('useNuxtApp', () => ({ $holder: { api } }))
})

test('switch project, ignore previous page, discard state on logout', async () => {
    const scope = effectScope()
    let release = () => {}
    const delayed = new Promise<void>(resolve => { release = resolve })
    const read = vi.fn().mockImplementationOnce(async () => {
        await delayed
        return { data: [1], nextAfterId: 1 }
    }).mockResolvedValue({ data: [2], nextAfterId: 2 })
    const pages = scope.run(() => useBudgetPages<number>(read))
    if (!pages) throw new Error('Missing scope')
    const old = pages.load()
    await pages.load()
    release()
    await old
    expect(pages.rows.value).toEqual([2])
    const pending = pages.load(true)
    scope.stop()
    await pending
    expect(pages.rows.value).toEqual([])
    expect(pages.cursor.value).toBeNull()
})

test('revoked permissions clear cached pages and retry only reads', async () => {
    const scope = effectScope()
    const read = vi.fn().mockResolvedValueOnce({ data: [1], nextAfterId: 1 })
        .mockRejectedValueOnce(new ApiFailure(403)).mockResolvedValue({ data: [], nextAfterId: null })
    const pages = scope.run(() => useBudgetPages<number>(read))
    if (!pages) throw new Error('Missing scope')
    await pages.load()
    await pages.load(true)
    expect(pages.rows.value).toEqual([])
    expect(pages.error.value).toBe('errors.forbidden')
    await pages.load()
    expect(pages.error.value).toBe('')
    expect(pages.rows.value).toEqual([])
    scope.stop()
})

test.each(['active','planned','finished'] as const)('filter %s and preserve signed decimal, null and version', async status => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ data: [], nextAfterId: null }))
        .mockResolvedValueOnce(Response.json({ data: {
            id: 8, projectId: 4, version: 3, remaining: '-9007199254740993.99', dailyRecommendation: null
        } }))
        .mockResolvedValueOnce(Response.json({}, { status: 409 }))
    vi.stubGlobal('fetch', fetcher)
    await listLimits(4, status, 5)
    expect(String(fetcher.mock.calls[0]?.[0])).toContain('status=' + status)
    const limit = await readLimit(4, 8)
    expect(budgetMoney(limit.remaining, 'en')).toContain('-RUB')
    expect(budgetMoney(limit.remaining, 'en')).toContain('9,007,199,254,740,993.99')
    expect(limit.dailyRecommendation).toBeNull()
    await expect(updateLimit(4, limit, { amount: '15' })).rejects.toMatchObject({ status: 409 })
    expect(JSON.parse(fetcher.mock.calls[2]?.[1].body)).toEqual({ version: 3, amount: '15' })
    expect(fetcher).toHaveBeenCalledTimes(3)
})

test('leap month ends at the final local millisecond', () => {
    expect(budgetDays('2028-02-01', '2028-02-29')?.endDate).toEqual(new Date(2028, 1, 29, 23, 59, 59, 999))
    expect(budgetDays('2028-02-01', '2028-02-30')).toBeUndefined()
})

test('explicit replay preserves key and source kind', async () => {
    const input: ScheduleInput = { kind: 'cashbox', sourceBudgetId: 8, frequency: 'month',
        mode: 'calendar', carryEnabled: true, carryCap: '123.45' }
    const key = crypto.randomUUID()
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce(Response.json({ data: { id: 1 } }, { status: 201 }))
    vi.stubGlobal('fetch', fetcher)
    await expect(createSchedule(4, input, key)).rejects.toThrow()
    expect(fetcher).toHaveBeenCalledTimes(1)
    await createSchedule(4, input, key)
    for (const [, request] of fetcher.mock.calls) {
        expect(new Headers(request.headers).get('idempotency-key')).toBe(key)
        expect(JSON.parse(request.body)).toEqual(input)
    }
})
