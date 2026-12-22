import { ApiFailure, useApi } from '~/composables/api'

export type BudgetStatus = 'active' | 'planned' | 'finished'
export type SourceKind = 'cashbox' | 'category'
export type CategoryInput = { categoryId: number, amount: string, startDate: string, endDate: string }
export type ScheduleInput = {
    kind: SourceKind
    sourceBudgetId: number
    frequency: 'week' | 'month' | 'quarter' | 'year'
    mode: 'calendar' | 'anchor'
    carryEnabled: boolean
    carryCap: string | null
}

const limits = (pid: number) => useApi().project({ pid })['category-budgets']
const schedules = (pid: number) => useApi().project({ pid })['recurring-budgets']
const timeout = () => ({ signal: AbortSignal.timeout(30000) })
const page = (afterId?: number) => ({ limit: 50, ...(afterId ? { afterId } : {}) })

export async function listLimits(pid: number, status: BudgetStatus, afterId?: number) {
    const { data, error } = await limits(pid).get({ query: { status, ...page(afterId) }, fetch: timeout() })
    if (error) throw new ApiFailure(error.status)
    if (data.data.some(row => row.projectId !== pid)) throw new ApiFailure(500)
    return data
}

export async function readLimit(pid: number, id: number) {
    const { data, error } = await limits(pid)({ id }).get({ fetch: timeout() })
    if (error) throw new ApiFailure(error.status)
    if (data.data.id !== id || data.data.projectId !== pid) throw new ApiFailure(500)
    return data.data
}

export type CategoryLimit = Awaited<ReturnType<typeof readLimit>>

export async function createLimit(pid: number, input: CategoryInput) {
    const { data, error } = await limits(pid).post(input, { fetch: timeout() })
    if (error) throw new ApiFailure(error.status)
    return data.data
}

export async function updateLimit(pid: number, row: CategoryLimit, patch: { amount: string } | { finish: true }) {
    const { data, error } = await limits(pid)({ id: row.id }).patch(
        { version: row.version, ...patch }, { fetch: timeout() })
    if (error) throw new ApiFailure(error.status)
    return data.data
}

export async function listSchedules(pid: number, afterId?: number) {
    const { data, error } = await schedules(pid).get({ query: page(afterId), fetch: timeout() })
    if (error) throw new ApiFailure(error.status)
    return data
}

export type Schedule = Awaited<ReturnType<typeof listSchedules>>['data'][number]

export async function listSources(pid: number, kind: SourceKind, afterId?: number) {
    const { data, error } = await schedules(pid).sources.get({ query: { kind, ...page(afterId) }, fetch: timeout() })
    if (error) throw new ApiFailure(error.status)
    return data
}

export async function listRuns(pid: number, id: number, afterId?: number) {
    const { data, error } = await schedules(pid)({ id }).runs.get({ query: page(afterId), fetch: timeout() })
    if (error) throw new ApiFailure(error.status)
    if (data.data.some(row => row.scheduleId !== id)) throw new ApiFailure(500)
    return data
}

export async function previewSchedule(pid: number, input: ScheduleInput) {
    const { data, error } = await schedules(pid).preview.post(input, { fetch: timeout() })
    if (error) throw new ApiFailure(error.status)
    return data.data
}

export async function createSchedule(pid: number, input: ScheduleInput, key: string) {
    const { data, error } = await schedules(pid).post(input, {
        headers: { 'idempotency-key': key }, fetch: timeout()
    })
    if (error) throw new ApiFailure(error.status)
    return data.data
}

export async function toggleSchedule(pid: number, row: Schedule) {
    const { data, error } = await schedules(pid)({ id: row.id }).patch(
        { enabled: !row.enabled, version: row.version }, { fetch: timeout() })
    if (error) throw new ApiFailure(error.status)
    return data.data
}
