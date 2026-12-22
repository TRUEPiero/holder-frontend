import { ApiFailure, useApi } from '~/composables/api'
import { z } from 'zod'
import { personal, settings, run, overview, card, answer, week, fact,
    type Feedback, type Question, type Simulation, type Settings, type Personal, type Filters } from './contracts'

type Result = { data: unknown, error: unknown, status: number, response: Response }
export class AssistantError extends ApiFailure {
    constructor(status: number, code?: string, readonly retryAfter?: string | null) {
        super(status, code)
    }
}
export async function decode<T>(request: PromiseLike<Result>, schema: z.ZodType<T>): Promise<T> {
    const response = await request
    if (response.error) {
        const error = z.object({ value: z.object({ code: z.string() }) }).safeParse(response.error)
        throw new AssistantError(response.status, error.data?.value.code, response.response.headers.get('retry-after'))
    }
    const result = schema.safeParse(response.data)
    if (!result.success) throw new ApiFailure(500, 'INVALID_RESPONSE')
    return result.data
}
export async function read<T>(request: PromiseLike<Result>, schema: z.ZodType<T>) {
    return (await decode(request, z.object({ data: schema }))).data
}
export const options = () => ({ fetch: { cache: 'no-store' as const, signal: AbortSignal.timeout(30000) } })
export const command = (key: string) => ({ ...options(), headers: { 'idempotency-key': key } })
export const projectApi = (pid: number) => useApi().project({ pid }).assistant
const profile = () => useApi().user.assistant
type Patch<T> = Partial<T> & { revision: number }
export const getPersonal = () => read(profile().preferences.get(options()), personal)
export const savePersonal = (body: Patch<Personal>, key: string) =>
    read(profile().preferences.patch(body, command(key)), personal)
export const erase = (revision: number, projectId: number | undefined, key: string) =>
    read(profile().data.delete({ revision, confirm: true, ...(projectId ? { projectId } : { scope: 'all' as const }) },
        command(key)), z.object({ erasureId: z.string() }))
export const getSettings = (pid: number) => read(projectApi(pid).preferences.get(options()), settings)
export const saveSettings = (pid: number, body: Patch<Omit<Settings,'effectiveSettings'|'capabilities'>>, key: string) =>
    read(projectApi(pid).preferences.patch(body, command(key)), settings)
export const getOverview = (pid: number) => read(projectApi(pid).overview.get(options()), overview)
export const refresh = (pid: number, key: string) => read(projectApi(pid).analyses.post(undefined, command(key)), run)
export const getRun = (pid: number, id: string) => read(projectApi(pid).analyses({ id }).get(options()), run)
export const ask = (pid: number, body: Question) => read(projectApi(pid).questions.post(body, options()), answer)
export const simulate = (pid: number, body: Simulation) => read(projectApi(pid).simulations.post(body, options()), fact)
export const weekly = (pid: number, weekStart: string) =>
    read(projectApi(pid).reports.weekly.get({ ...options(), query: { weekStart } }), week)
export type Feed = 'insights' | 'recommendations'
export function listCards(pid: number, feed: Feed, filters: Filters, cursor?: string) {
    const query = { ...filters, limit: 20, cursor }
    return decode(projectApi(pid)[feed].get({ query, ...options() }),
        z.object({ data: z.array(card), nextCursor: z.string().nullable() }))
}
export const getCard = (pid: number, feed: Feed, id: string) =>
    read(projectApi(pid)[feed]({ id }).get(options()), card)
export const feedback = (pid: number, id: string, body: Feedback, key: string) =>
    read(projectApi(pid).recommendations({ id }).feedback.post(body, command(key)), card)
export const outcome = (pid: number, id: string) =>
    read(projectApi(pid).recommendations({ id }).outcome.get(options()), fact.nullable())
