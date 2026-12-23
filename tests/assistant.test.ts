import { beforeEach, expect, test, vi } from 'vitest'
import { effectScope } from 'vue'
import { createClient, ApiFailure } from '../app/composables/api'
import { answer, ask, card, changed, feedback, getOverview, getSettings, lastMonday, listCards,
    localDate, outcome, personal, refresh, ruleApi, saveSettings, shiftDate, simulate, timestamp,
    useAssistantRequest, weekly, type Catalog, type Payload, type Condition } from '../app/components/entities/assistant'
import { validRange, validRule } from '../app/components/features/assistant/rules'
import { formatCurrency } from '../app/utils/formatCurrency'

const transport = vi.fn<typeof fetch>()
const profile = { locale: 'ru', zone: 'UTC', quietEnabled: true, quietStart: '22:00', quietEnd: '08:00',
    revision: 5, dailyLimit: 2, hideAmounts: false }
const settings = { revision: 8, enabled: true, strategy: 'control', weeklyDay: 1, weeklyTime: '09:00',
    weeklyEnabled: false, allowedTopics: [], excludedCategoryIds: [], urgentTypes: [],
    effectiveSettings: profile, capabilities: { telegram: false } }
const ok = (data: unknown) => Response.json({ data })
beforeEach(() => {
    transport.mockReset()
    vi.stubGlobal('fetch', transport)
    const client = createClient('https://api.example.invalid', vi.fn())
    vi.stubGlobal('useNuxtApp', () => ({ $holder: client }))
})

test('personal and project revisions stay separate and false and [] survive PATCH', async () => {
    transport.mockResolvedValueOnce(ok(settings)).mockResolvedValueOnce(ok(settings))
    const result = await getSettings(1)
    expect(result.effectiveSettings.revision).toBe(5)
    const patch = changed({ revision: 8, enabled: true, urgentTypes: ['A04'], weeklyDay: 1 },
        { revision: 8, enabled: false, urgentTypes: [], weeklyDay: 1 })
    await saveSettings(1, patch, 'new-command')
    const [url, options] = transport.mock.calls[1]!
    expect(String(url)).toMatch(/project\/1\/assistant\/preferences$/)
    expect(transport.mock.calls[0]?.[1]?.cache).toBe('no-store')
    expect(JSON.parse(String(options?.body))).toEqual({ revision: 8, enabled: false, urgentTypes: [] })
    expect(new Headers(options?.headers).get('idempotency-key')).toBe('new-command')
})

test.each([403,404,409,422,429,503])('error %i never becomes an empty overview', async status => {
    transport.mockResolvedValueOnce(Response.json({ code: 'CHECK' }, { status, headers: { 'Retry-After': '60' } }))
    await expect(getOverview(1)).rejects.toMatchObject({ status, retryAfter: '60' })
    expect(transport).toHaveBeenCalledTimes(1)
})

test('explicit identical retry reuses the key, late responses after unmount are ignored', async () => {
    const scope = effectScope()
    const request = scope.run(useAssistantRequest)!
    const keys: string[] = []
    const send = async (key: string) => {
        keys.push(key)
        if (keys.length === 1) throw new ApiFailure(0)
        return true
    }
    await Promise.all([request.write('first', send), request.write('first', send)])
    expect(keys).toHaveLength(1)
    await request.write('second', send)
    expect(keys).toHaveLength(1)
    await request.write('first', send)
    expect(keys[0]).toBe(keys[1])
    await request.write('second', send)
    expect(keys[2]).not.toBe(keys[1])
    const late = request.run(async () => 'private')
    scope.stop()
    expect(await late).toBeUndefined()
})

test('queued analysis, stale snapshot and Eden dates from another realm', async () => {
    const runId = crypto.randomUUID()
    transport.mockResolvedValueOnce(Response.json({ data: { runId, status: 'queued' } }, { status: 202 }))
        .mockResolvedValueOnce(ok({ runId, status: 'stale', snapshot: null }))
    expect((await refresh(7,'refresh')).runId).toBe(runId)
    expect((await getOverview(7)).snapshot).toBeNull()
    expect(timestamp.parse({ getTime: () => 123 }).getTime()).toBe(123)
    expect(timestamp.safeParse(null).success).toBe(false)
})

test('twenty plus one items preserve scope and do not send a view command on listing', async () => {
    const rows = Array.from({ length: 21 }, () => ({ id: crypto.randomUUID(), code: 'D01', evidence: { amount: '9876543210987654.19' } }))
    transport.mockResolvedValueOnce(Response.json({ data: rows.slice(0,20), nextCursor: 'opaque' }))
        .mockResolvedValueOnce(Response.json({ data: rows.slice(20), nextCursor: null }))
    const first = await listCards(1, 'insights', { code: 'D01' })
    const last = await listCards(1, 'insights', { code: 'D01' }, first.nextCursor ?? undefined)
    expect(new Set([...first.data,...last.data].map(item => item.id)).size).toBe(21)
    expect(last.nextCursor).toBeNull()
    expect(String(transport.mock.calls[1]?.[0])).toContain('cursor=opaque')
    expect(transport.mock.calls.every(([, options]) => options?.method === 'GET')).toBe(true)
})

test('Eden preserves precise net costs, negative savings and alternative scenarios', async () => {
    const payload = { count: 18, target: 15, upper: '2700.00', replacement: '2900', net: '-200.00' }
    transport.mockResolvedValueOnce(ok(payload)).mockResolvedValueOnce(ok({ goal: { gap: '2000', remaining: '800' }, options: [] }))
    expect(await simulate(2, { categoryId: 3, targetCount: 15, replacementCost: '2900' })).toEqual(payload)
    const goal = { monthlyTarget: '9007199254740993.01', excludedCategoryIds: [4] }
    expect((await simulate(2,goal)).goal).toEqual({ gap: '2000', remaining: '800' })
    expect(JSON.parse(String(transport.mock.calls[1]?.[1]?.body))).toEqual(goal)
    expect(formatCurrency(goal.monthlyTarget).replace(/\D/g,'')).toBe('900719925474099301')
})

test('question stays in the POST body, choices keep distinct IDs and paths', async () => {
    const choices = [{ id: 2, path: 'A / Cafe' }, { id: 3, path: 'B / Cafe' }]
    transport.mockResolvedValueOnce(ok({ status: 'clarify', choices })).mockResolvedValueOnce(ok({ status: 'unsupported' }))
    expect((await ask(1,{ text: 'a'.repeat(256), locale: 'en' })).choices).toEqual(choices)
    expect((await ask(1,{ text: '450 кофе', locale: 'ru' })).status).toBe('unsupported')
    expect(transport.mock.calls.every(([url]) => String(url).endsWith('/assistant/questions'))).toBe(true)
    expect(answer.parse({ status: 'insufficient_history', parameters: null }).status).toBe('insufficient_history')
})

test('view, accept and snooze use updated versions with distinct keys', async () => {
    const id = crypto.randomUUID()
    const actions = [{ action: 'view', version: 1 }, { action: 'snooze', version: 2, days: 7 },
        { action: 'accept', version: 3, variant: 0 }] as const
    for (const body of actions) {
        transport.mockResolvedValueOnce(ok({ id, status: body.action, version: body.version + 1 }))
        const result = await feedback(1, id, body, crypto.randomUUID())
        expect(result.version).toBe(body.version + 1)
    }
    expect(transport.mock.calls.map(([,options]) => JSON.parse(String(options?.body)))).toEqual(actions)
    expect(new Set(transport.mock.calls.map(([,options]) => new Headers(options?.headers).get('idempotency-key'))).size).toBe(3)
    expect(card.parse({ id, score: '0.40', topic: 'A05' }).score).toBe('0.40')
})

test.each(['tracking','not_applicable','inconclusive','evaluated'])('outcome %s keeps plan, group and project separate', async status => {
    const result = status === 'evaluated' ? { observed: '3600', otherExpensesChange: '1200', groupDelta: '2400',
        projectDelta: '-80', planned: { net: '1100' } } : { groupDelta: null, reason: 'insufficient_window' }
    transport.mockResolvedValueOnce(ok({ status, result }))
    expect(await outcome(7,crypto.randomUUID())).toEqual({ status, result })
})

test('weeks use calendar labels across 23 and 25 hour days', async () => {
    for (const date of ['2026-03-29','2026-10-25']) {
        const label = localDate('Europe/Berlin', 0, new Date(date + 'T12:00Z'))
        expect(shiftDate(label, -6)).toBe(date.slice(0,8) + (date.endsWith('29') ? '23' : '19'))
    }
    expect(new Date(lastMonday('UTC')).getUTCDay()).toBe(1)
    transport.mockResolvedValueOnce(ok({ period: { from: '2026-03-22T23:00Z', to: '2026-03-29T22:00Z', zone: 'Europe/Berlin' },
        income: '0', expense: '0', complete: true }))
    const row = await weekly(1,'2026-03-23')
    expect(+row.period.to - +row.period.from).toBe(167 * 3600000)
})

test.each([0,2,10])('personal limit %i and overnight hours survive decoding', dailyLimit => {
    expect(personal.parse({ ...profile, dailyLimit })).toEqual({ ...profile, dailyLimit })
})

test('rule depth, leaf count, incompatible metrics and decimal step', () => {
    const catalog: Catalog = { catalog: {}, templates: { example: 'category' }, metrics: { category: { expense: 'money' } }, operators: ['gt'] }
    const leaf = { metric: 'expense', op: 'gt', value: '9999999999999999.99' }
    const check = (condition: Condition) => {
        const rule: Payload['customRules'][number] = { key: 'demo', enabled: true, template: 'example',
            scope: 'category', period: 'month', priority: 1, cooldownDays: 2, categoryIds: [], condition }
        return validRule(rule, catalog)
    }
    expect(check({ all: [{ any: Array(10).fill(leaf) }] })).toBe(true)
    expect(check({ all: Array(11).fill(leaf) })).toBe(false)
    expect(check({ all: [{ all: [{ any: [leaf] }] }] })).toBe(false)
    expect(check({ ...leaf, metric: 'net' })).toBe(false)
    expect(check({ ...leaf, value: 12 })).toBe(false)
    expect(validRange(0.29,{ min: 0, max: 1, step: 0.01 })).toBe(true)
    expect(validRange(0.291,{ min: 0, max: 1, step: 0.01 })).toBe(false)
})

test('profiles keep the active snapshot separate and activation uses one confirmed command', async () => {
    const api = ruleApi(3)
    const id = crypto.randomUUID()
    const active = { version: 1, activeRevision: 7, profileId: 'system',
        payload: { overrides: { A01: { growthPercent: 33 } }, customRules: [] } }
    const candidate = { ...active, version: 2, profileId: id,
        payload: { overrides: { A01: { growthPercent: 40 } }, customRules: [] } }
    const profile = { id, version: 2, revision: 3, name: 'Test', archived: false, updatedAt: new Date().toISOString() }
    transport.mockResolvedValueOnce(Response.json({ data: [profile], nextCursor: null, active }))
        .mockResolvedValueOnce(ok(candidate)).mockResolvedValueOnce(ok({ ...candidate, outcome: 'activated' }))
    const page = await api.profiles()
    const snapshot = await api.version(2)
    expect(snapshot.payload.overrides.A01?.growthPercent).toBe(40)
    expect(page.active.payload.overrides.A01?.growthPercent).toBe(33)
    const result = await api.apply(id, 'activate', {
        revision: 3, expectedActiveRevision: 7, confirmed: true, reason: 'Switch', version: 2
    }, 'switch')
    expect(result.outcome).toBe('activated')
    expect(transport).toHaveBeenCalledTimes(3)
    expect(String(transport.mock.calls[2]?.[0])).toContain('/profiles/' + id + '/activate')
})

test('old server still supports reading current rules after missing profiles endpoint', async () => {
    const api = ruleApi(3)
    transport.mockResolvedValueOnce(Response.json({}, { status: 404 }))
        .mockResolvedValueOnce(ok({ version: 0, payload: { overrides: {}, customRules: [] } }))
    await expect(api.profiles()).rejects.toMatchObject({ status: 404 })
    expect((await api.active()).version).toBe(0)
})

test('version zero stays valid, draft mutations and previews are scoped', async () => {
    const api = ruleApi(3)
    const payload = { overrides: {}, customRules: [] }
    const id = crypto.randomUUID()
    transport.mockResolvedValueOnce(ok({ version: 0, payload })).mockResolvedValueOnce(ok({ id, baseVersion: 0, revision: 1, payload }))
    expect((await api.active()).version).toBe(0)
    expect((await api.restore(0, 'restore')).baseVersion).toBe(0)
    expect(String(transport.mock.calls[1]?.[0])).toContain('/versions/0/rollback')
})
