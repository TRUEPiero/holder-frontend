import { z } from 'zod'
import { command, decode, options, projectApi, read } from './client'
import { fact, timestamp } from './contracts'

const dictionary = <T extends z.ZodType>(item: T) => z.record(z.string(), item)
const range = z.object({ min: z.number(), max: z.number(), step: z.number(), initial: z.number() })
const catalog = z.object({ catalog: dictionary(dictionary(range)), templates: dictionary(z.string()),
    operators: z.array(z.string()), metrics: dictionary(dictionary(z.string())) })
export type Catalog = z.infer<typeof catalog>
export type Leaf = { metric: string, op: string, value: string | number }
export type Condition = Leaf | { any: Condition[] } | { all: Condition[] }
const condition: z.ZodType<Condition> = z.lazy(() => z.union([
    z.object({ metric: z.string(), op: z.string(), value: z.union([z.number(), z.string()]) }),
    z.object({ all: z.array(condition) }), z.object({ any: z.array(condition) })
]))
const custom = z.object({
    key: z.string(), enabled: z.boolean(), scope: z.string(), template: z.string(), period: z.string(),
    categoryIds: z.array(z.number()).default([]), condition, priority: z.number(), cooldownDays: z.number()
})
const payload = z.object({
    overrides: dictionary(dictionary(z.union([z.number(), z.boolean(), z.array(z.number())]))),
    customRules: z.array(custom)
})
export type Payload = z.infer<typeof payload>
const version = z.object({ version: z.number(), payload, reason: z.string().optional(), restoredFrom: z.number().nullish() })
const draft = z.object({ id: z.uuid(), revision: z.number(), baseVersion: z.number(), payload })
const preview = z.object({ previewId: z.uuid(), expiresAt: timestamp, noData: z.boolean(),
    added: z.number(), removed: z.number(), skipped: z.number(), counts: fact,
    examples: z.array(z.string()).max(20), reasons: z.array(z.string()) })
export type Draft = z.infer<typeof draft>
export type Preview = z.infer<typeof preview>
export type RuleVersion = z.infer<typeof version>
type Publication = { revision: number, previewId: string, expectedActiveVersion: number, reason: string, acknowledgeNoData: boolean }

export function ruleApi(pid: number) {
    const api = projectApi(pid).rulesets
    const drafts = api.drafts
    return {
        catalog: () => read(api.catalog.get(options()), catalog),
        active: () => read(api.active.get(options()), version),
        versions: (cursor?: string) => decode(api.versions.get({ ...options(), query: { cursor } }),
            z.object({ data: z.array(version), nextCursor: z.string().nullable() })),
        version: (number: number) => read(api.versions({ version: number }).get(options()), version),
        restore: (number: number, key: string) => read(api.versions({ version: number }).rollback.post(undefined, command(key)), draft),
        create: (key: string) => read(drafts.post(undefined, command(key)), draft),
        load: (id: string) => read(drafts({ id }).get(options()), draft),
        save: (id: string, body: Payload & { revision: number }, key: string) =>
            read(drafts({ id }).patch(body, command(key)), draft),
        remove: (id: string, revision: number, key: string) =>
            read(drafts({ id }).delete({ revision }, command(key)), z.object({ deleted: z.literal(true) })),
        preview: (id: string, body: { revision: number, from: string, to: string, zone: string }, key: string) =>
            read(drafts({ id }).preview.post(body, command(key)), preview),
        publish: (id: string, body: Publication, key: string) =>
            read(drafts({ id }).publish.post(body, command(key)), version)
    }
}
