import { effectScope } from 'vue'
import { beforeEach, expect, test, vi } from 'vitest'
import { createClient } from '../app/composables/api'
import { parseThresholds, useSubscription } from '../app/components/features/personal-alerts/model/subscription'
import { saveAlerts, type AlertTarget } from '../app/components/entities/budget'

const target: AlertTarget = { pid: 7, kind: 'cashbox', id: 8 }
const initial = { enabled: false, thresholds: [50, 80, 100], version: 0 }
const response = (data: unknown) => Response.json({ data })

beforeEach(() => {
    const { api } = createClient('3000', vi.fn())
    vi.stubGlobal('useNuxtApp', () => ({ $holder: { api } }))
})

function form() {
    const scope = effectScope()
    const subscription = scope.run(() => useSubscription(target))
    if (!subscription) throw new Error('Missing subscription scope')
    return { ...subscription, stop: () => scope.stop() }
}

test('allow 1–10 strictly increasing integer percentages', () => {
    expect(parseThresholds('1, 100')).toEqual([1, 100])
    expect(parseThresholds('1,2,3,4,5,6,7,8,9,10')).toHaveLength(10)
    for (const invalid of ['', '0', '101', '1.5', '80,80', '80,50', '80,', '1,2,3,4,5,6,7,8,9,10,11']) {
        expect(parseThresholds(invalid)).toBeUndefined()
    }
})

test('old project cannot populate a new session after disposal', async () => {
    let finish = () => {}
    const pending = new Promise<void>(resolve => { finish = resolve })
    vi.stubGlobal('fetch', vi.fn().mockImplementationOnce(async () => {
        await pending
        return response(initial)
    }).mockResolvedValueOnce(response({ linked: true }))
        .mockResolvedValueOnce(response({ ...initial, thresholds: [20] }))
        .mockResolvedValueOnce(response({ linked: false })))
    const old = form()
    const read = old.load()
    old.stop()
    const next = form()
    await next.load()
    finish()
    await read
    expect(old.current.value).toBeUndefined()
    expect(old.draft.value).toBe('')
    expect(next.draft.value).toBe('20')
    expect(next.linked.value).toBe(false)
    next.stop()
})

test.each([403, 404, 409, 500])('failure %i requires fresh data and never repeats a write', async status => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(initial)).mockResolvedValueOnce(response({ linked: true }))
        .mockResolvedValueOnce(Response.json({}, { status }))
        .mockResolvedValueOnce(response({ ...initial, version: 2 })).mockResolvedValueOnce(response({ linked: false }))
    vi.stubGlobal('fetch', fetcher)
    const panel = form()
    await panel.load()
    panel.draft.value = '80,100'
    await Promise.all([panel.save(true), panel.save(true)])
    expect(panel.current.value).toBeUndefined()
    expect(panel.error.value).toBe(({403:'errors.forbidden',404:'errors.missing',409:'alerts.conflict',500:'alerts.unknown'} as Record<number,string>)[status])
    await panel.load()
    await panel.save(true)
    expect(panel.current.value?.version).toBe(2)
    expect(panel.error.value).toBe('')
    expect(fetcher).toHaveBeenCalledTimes(5)
    expect(JSON.parse(fetcher.mock.calls[2]?.[1].body)).toEqual({ thresholds: [80,100], version: 0 })
    panel.stop()
})

test('category deletion and personal schedule consent address different resources', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(initial))
        .mockResolvedValueOnce(response({ enabled: true, version: 2 }))
    vi.stubGlobal('fetch', fetcher)
    await saveAlerts({ ...target, kind: 'category' }, 3, false)
    await saveAlerts({ ...target, kind: 'schedule' }, 1, true)
    expect(String(fetcher.mock.calls[0]?.[0])).toContain('/project/7/budget-notifications/category/8?version=3')
    expect(fetcher.mock.calls[0]?.[1].method).toBe('DELETE')
    expect(String(fetcher.mock.calls[1]?.[0])).toContain('/project/7/recurring-budgets/8/my-notifications')
    expect(JSON.parse(fetcher.mock.calls[1]?.[1].body)).toEqual({ version: 1, enabled: true })
})
