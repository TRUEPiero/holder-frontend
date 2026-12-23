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
export const payload = z.object({
    overrides: dictionary(dictionary(z.union([z.number(), z.boolean(), z.array(z.number())]))),
    customRules: z.array(custom)
})
export type Payload = z.infer<typeof payload>
const profileId = z.union([z.literal('system'), z.uuid()])
const version = z.object({ profileId: profileId.optional(), name: z.string().optional(), activeRevision: z.number().optional(),
    engineVersion: z.number().optional(), outcome: z.enum(['created','reused','activated','unchanged']).optional(), version: z.number(), payload, reason: z.string().optional(), restoredFrom: z.number().nullish() })
const draft = z.object({ name: z.string().optional(), profileId: profileId.optional(),
    activeRevision: z.number().optional(), profileRevision: z.number().optional(), editorId: z.number().optional(), id: z.uuid(), revision: z.number(), baseVersion: z.number(), payload })
const preview = z.object({ previewId: z.uuid(), expiresAt: timestamp, noData: z.boolean(),
    added: z.number(), removed: z.number(), skipped: z.number(), counts: fact,
    examples: z.array(z.string()).max(20), reasons: z.array(z.string()) })
export type Draft = z.infer<typeof draft>
export type Preview = z.infer<typeof preview>
export type RuleVersion = z.infer<typeof version>
const profile = z.object({ id: profileId, name: z.string(), revision: z.number(), version: z.number(),
    updatedAt: timestamp, archived: z.boolean(), blockedReason: z.string().nullish() })
const draftItem = draft.omit({ payload: true }).extend({ profileName: z.string(), stale: z.boolean(),
    archived: z.boolean(), updatedAt: timestamp, expiresAt: timestamp, previewId: z.uuid().nullable(),
    proofStatus: z.enum(['missing','ready','no_data']) })
const event = z.object({ id: z.uuid(), profileId, authorId: z.number(), action: z.string(), reason: z.string(),
    version: z.number(), fromVersion: z.number(), createdAt: timestamp,
    profile: profile.pick({ name: true, archived: true, revision: true, version: true }) })
const comparison = z.object({ base: payload, mine: payload, current: payload, conflicts: z.array(z.string()),
    revision: z.number(), profileRevision: z.number(), activeRevision: z.number() })
const nextCursor = z.string().nullable()
export type RuleProfile = z.infer<typeof profile>
export type DraftItem = z.infer<typeof draftItem>
export type RuleEvent = z.infer<typeof event>
export type Comparison = z.infer<typeof comparison>
type Confirmation = { revision: number, expectedActiveRevision: number, confirmed: true }
type Publication = { profileRevision?: number, expectedActiveRevision?: number, revision: number, previewId: string, expectedActiveVersion: number, reason: string, acknowledgeNoData: boolean }

export function ruleApi(pid: number) {
    const api = projectApi(pid).rulesets
    const drafts = api.drafts
    return {
        profiles: (archived = false, cursor?: string) =>
            decode(api.profiles.get({ ...options(), query: { archived, cursor } }),
                z.object({ data: z.array(profile), nextCursor, active: version, ruleCatalog: catalog.optional() })),
        profile: (profileId: string) => read(api.profiles({ profileId }).get(options()),
            profile.extend({ payload, active: version })),
        copy: (name: string, sourceVersion: number, key: string) =>
            read(api.profiles.post({ name, sourceVersion }, command(key)), profile),
        rename: (profileId: string, name: string, revision: number, key: string) =>
            read(api.profiles({ profileId }).patch({ name, revision }, command(key)), profile),
        archive: (profileId: string, action: 'archive' | 'restore', body: Confirmation, key: string) =>
            read(api.profiles({ profileId })[action].post(body,command(key)), profile),
        apply: (profileId: string, action: 'activate' | 'revert', body: Confirmation & { version: number, reason: string }, key: string) =>
            read(api.profiles({ profileId })[action].post(body,command(key)), version),
        history: (profileId?: string, cursor?: string) =>
            decode(api.history.get({ ...options(), query: { profileId, cursor } }), z.object({ data: z.array(event), nextCursor })),
        drafts: (cursor?: string) => decode(drafts.get({ ...options(), query: { cursor } }),
            z.object({ data: z.array(draftItem), nextCursor, active: version })),
        start: (profileId: string, name: string, key: string) =>
            read(drafts.post({ profileId, name },command(key)), draft),
        compare: (id: string) => read(drafts({ id }).merge.get(options()), comparison),
        rebase: (id: string, body: { revision: number, profileRevision: number, expectedActiveRevision: number,
            resolutions: Record<string,'mine' | 'current'> }, key: string) =>
            read(drafts({ id }).rebase.post(body,command(key)), draft),
        catalog: () => read(api.catalog.get(options()), catalog),
        active: () => read(api.active.get(options()), version),
        versions: (cursor?: string) => decode(api.versions.get({ ...options(), query: { cursor } }),
            z.object({ data: z.array(version), nextCursor: z.string().nullable() })),
        version: (number: number) => read(api.versions({ version: number }).get(options()), version),
        restore: (number: number, key: string) => read(api.versions({ version: number }).rollback.post(undefined, command(key)), draft),
        create: (key: string) => read(drafts.post(null, command(key)), draft),
        load: (id: string) => read(drafts({ id }).get(options()), draft),
        save: (id: string, body: Payload & { revision: number, name?: string }, key: string) =>
            read(drafts({ id }).patch(body, command(key)), draft),
        remove: (id: string, revision: number, key: string) =>
            read(drafts({ id }).delete({ revision }, command(key)), z.object({ deleted: z.literal(true) })),
        preview: (id: string, body: { revision: number, from: string, to: string, zone: string }, key: string) =>
            read(drafts({ id }).preview.post(body, command(key)), preview),
        publish: (id: string, body: Publication, key: string) =>
            read(drafts({ id }).publish.post(body, command(key)), version)
    }
}
