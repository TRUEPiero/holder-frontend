import { ApiFailure, useApi } from '~/composables/api'

export type BudgetInput = {
    title?: string
    description?: string
    startDate: Date
    endDate: Date
    amount: string
}

function endpoint(pid: number, cid: number) {
    if (![pid, cid].every(id => Number.isSafeInteger(id) && id > 0)) throw new ApiFailure(422)
    return useApi().project({ pid }).cashbox({ cid }).budget
}

function invalid(): never {
    throw new ApiFailure(500, 'INVALID_BUDGET_RESPONSE')
}

function record(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) invalid()
    return Object.fromEntries(Object.entries(value))
}

function date(value: unknown) {
    const parsed = value instanceof Date ? value
        : typeof value === 'string' && /T.*(Z|[+-]\d\d:\d\d)$/.test(value) ? new Date(value) : invalid()
    if (!Number.isFinite(parsed.getTime())) invalid()
    return parsed
}

function decimal(value: unknown) {
    if (typeof value !== 'string' || !/^-?\d+(?:\.\d+)?(?:e[+-]?\d{1,3})?$/i.test(value)) invalid()
    return value
}

function period(input: unknown, cid: number) {
    const row = record(input)
    const { title, description, isActive, cashboxId } = row
    const startDate = date(row.startDate)
    const endDate = date(row.endDate)
    const amount = decimal(row.amount)
    if (cashboxId !== cid || typeof title !== 'string' || typeof description !== 'string'
        || typeof isActive !== 'boolean' || startDate >= endDate || !/^[0-9.]*[1-9]/.test(amount)) invalid()
    return { title, description, isActive, cashboxId, amount, startDate, endDate }
}

// The server serializes both rounded values with Decimal.toFixed().
function readInsights({ usedPercent, remainingDays, dailyRecommendation }: Record<string, unknown>) {
    if (typeof usedPercent !== 'string' || !/^-?\d+(?:\.\d{1,2})?$/.test(usedPercent)
        || typeof remainingDays !== 'number' || !Number.isSafeInteger(remainingDays) || remainingDays < 0
        || (dailyRecommendation !== null && (typeof dailyRecommendation !== 'string'
            || !/^\d+(?:\.\d{1,2})?$/.test(dailyRecommendation)))) return null
    return { usedPercent, remainingDays, dailyRecommendation }
}

function snapshot(input: unknown, cid: number) {
    const row = record(input)
    return { ...period(row, cid), spent: decimal(row.spent), remaining: decimal(row.remaining), insights: readInsights(row) }
}

export type BudgetPeriod = ReturnType<typeof period>
export type BudgetSnapshot = ReturnType<typeof snapshot>

export async function getActiveBudget(pid: number, cid: number) {
    const { data, error } = await endpoint(pid, cid).get()
    if (error) throw new ApiFailure(error.status, error.value.code)
    const value = record(data).data
    return value === null ? null : snapshot(value, cid)
}

export async function getBudgetHistory(pid: number, cid: number) {
    const { data, error } = await endpoint(pid, cid).history.get()
    if (error) throw new ApiFailure(error.status, recordCode(error.value))
    // Eden infers Prisma Decimal for history. Only accept the exact JSON string.
    const rows = record(data).data
    if (!Array.isArray(rows)) invalid()
    return rows.map(row => period(row, cid))
}

function recordCode(value: unknown) {
    return value && typeof value === 'object' && 'code' in value && typeof value.code === 'string'
        ? value.code : undefined
}

export async function createBudget(pid: number, cid: number, body: BudgetInput) {
    const { data, error } = await endpoint(pid, cid).post(body, { fetch: { signal: AbortSignal.timeout(30000) } })
    if (error) throw new ApiFailure(error.status, error.value.code)
    const result = snapshot(record(data).data, cid)
    if (result.startDate.getTime() !== body.startDate.getTime() || result.endDate.getTime() !== body.endDate.getTime()) invalid()
    return result
}
