import { z } from 'zod'

export const topics = ['A01','A02','A03','A04','A05','A06','A07','A08','A09','A10','D01']
export const strategies = ['observe','control','save','accumulate','debt','custom']
export const intents = ['spending','growth','savings','target','budget','unusual','habits','progress']
export const fact = z.record(z.string(), z.unknown())
// Eden revives timestamps in some clients. Preserve the millisecond value across realms.
export function isInstant(value: unknown): value is Date {
    return !!value && typeof value === 'object' && 'getTime' in value && typeof value.getTime === 'function'
}
export const timestamp = z.unknown().transform((value, ctx) => {
    const ms = typeof value === 'string' ? Date.parse(value)
        : isInstant(value) ? value.getTime() : NaN
    if (Number.isFinite(ms)) return new Date(ms)
    ctx.addIssue({ code: 'custom', message: 'Invalid timestamp' })
    return z.NEVER
})
const date = timestamp
const revision = z.number().int().nonnegative()
export const personal = z.object({
    revision, locale: z.enum(['ru','en']), zone: z.string(), quietEnabled: z.boolean(),
    quietStart: z.string(), quietEnd: z.string(), dailyLimit: revision.max(10), hideAmounts: z.boolean()
})
export const settings = z.object({
    revision, enabled: z.boolean(), strategy: z.string(), allowedTopics: z.array(z.string()),
    excludedCategoryIds: z.array(z.number()), weeklyEnabled: z.boolean(), weeklyDay: z.number(),
    weeklyTime: z.string(), urgentTypes: z.array(z.string()),
    effectiveSettings: personal, capabilities: z.object({ telegram: z.boolean() })
})
export type Personal = z.infer<typeof personal>
export type Settings = z.infer<typeof settings>
export const week = z.object({
    period: z.object({ from: date, to: date, zone: z.string() }),
    income: z.string(), expense: z.string(), complete: z.boolean()
})
export const run = z.object({ runId: z.uuid(), status: z.string() })
export const overview = run.partial({ runId: true }).extend({
    asOf: date.nullish(), dataThrough: date.nullish(), nextRefresh: date.nullish(),
    snapshot: z.object({ zone: z.string(), ruleVersion: revision, highlights: z.array(z.string()),
        reasons: z.array(z.unknown()), report: fact, weeks: z.array(week), months: z.array(week) }).nullish()
})
export type Overview = z.infer<typeof overview>
export const card = z.object({
    id: z.string(), code: z.string().optional(), topic: z.string().optional(),
    categoryId: z.number().nullish(), version: revision.optional(), status: z.string().optional(),
    insightId: z.string().nullish(), variants: z.array(z.unknown()).nullish(), actions: z.array(z.string()).optional(),
    score: z.union([z.number(), z.string()]).optional(), scoreParts: z.unknown().optional(), evidence: z.unknown().optional(), expiresAt: date.nullish(),
    snapshot: z.unknown().optional(), outcome: z.unknown().optional()
})
export type Card = z.infer<typeof card>
export type Feedback = { action: 'view' | 'accept' | 'hide' | 'snooze', version: number, days?: number, variant?: number }
const decimal = z.string().regex(/^-?\d+(?:\.\d+)?$/)
export const growthReport = z.object({
    truncated: z.boolean(),
    windows: z.array(z.object({ from: timestamp, to: timestamp, zone: z.string() })).length(4),
    top: z.array(z.looseObject({
        categoryId: z.number().nullable(), categoryTitle: z.string().optional(),
        expense: decimal, baseline: decimal, delta: decimal, growthPercent: decimal.nullable(),
        codes: z.array(z.string())
    })).min(1),
    other: decimal
})
export type GrowthReport = z.infer<typeof growthReport>

export const answer = z.object({
    template: z.string().optional(),
    status: z.enum(['answer','unsupported','clarify','insufficient_history']),
    choices: z.array(z.object({ id: z.number(), path: z.string() })).optional(),
    parameters: z.unknown().optional(), current: z.unknown().optional(), reason: z.string().optional(), examples: z.array(z.string()).optional()
})
export type Question = { text?: string, intent?: string, locale: 'ru' | 'en', categoryId?: number,
    category?: string, period?: string, months?: number, monthlyTarget?: string, from?: string, to?: string }
export type Simulation = { monthlyTarget: string, excludedCategoryIds: number[] } |
    { categoryId: number, targetCount: number, replacementCost?: string }
export type Filters = { categoryId?: number, code?: string, status?: string, topic?: string, from?: string, to?: string }
export type CategoryOption = { label: string, value: number }

export function changed<T extends { revision: number }>(before: T, after: T) {
    const patch: Partial<T> = {}
    for (const key of Object.keys(after) as (keyof T)[]) {
        if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) patch[key] = after[key]
    }
    return { ...patch, revision: before.revision }
}

export function localDate(zone: string, offset = 0, now = new Date()) {
    const label = new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(now)
    return shiftDate(label, offset)
}

export function shiftDate(label: string, days: number) {
    const date = new Date(label)
    date.setUTCDate(date.getUTCDate() + days)
    return date.toISOString().slice(0, 10)
}

export function lastMonday(zone: string) {
    const today = localDate(zone)
    return shiftDate(today, -7 - (new Date(today).getUTCDay() + 6) % 7)
}
