import { ApiFailure, useApi } from '~/composables/api'
import type { SourceKind } from './planning'

export type AlertTarget = { pid: number, kind: SourceKind | 'schedule', id: number }
export type Subscription = { enabled: boolean, version: number, thresholds?: number[] }

const project = (pid: number) => useApi().project({ pid })
const timeout = () => ({ signal: AbortSignal.timeout(15000) })

export async function alertBudgets(pid: number, kind: SourceKind, afterId?: number) {
    const { data, error } = await project(pid)['budget-notifications']({ kind }).get({
        query: afterId ? { afterId } : {}, fetch: timeout()
    })
    if (error) throw new ApiFailure(error.status)
    return data
}

export async function readAlerts({ pid, kind, id }: AlertTarget): Promise<Subscription> {
    if (kind === 'schedule') {
        const { data, error } = await project(pid)['recurring-budgets']({ id }).get({ fetch: timeout() })
        if (error) throw new ApiFailure(error.status)
        if (data.data.id !== id) throw new ApiFailure(500)
        return data.data.notifications
    }
    const { data, error } = await project(pid)['budget-notifications']({ kind })({ budgetId: id }).get({ fetch: timeout() })
    if (error) throw new ApiFailure(error.status)
    return data.data
}

export async function saveAlerts({ pid, kind, id }: AlertTarget, version: number, enabled: boolean, thresholds?: number[]): Promise<Subscription> {
    if (kind === 'schedule') {
        const { data, error } = await project(pid)['recurring-budgets']({ id })['my-notifications'].put(
            { enabled, version }, { fetch: timeout() })
        if (error) throw new ApiFailure(error.status)
        return data.data
    }
    const endpoint = project(pid)['budget-notifications']({ kind })({ budgetId: id })
    if (enabled && !thresholds?.length) throw new ApiFailure(422)
    const { data, error } = enabled
        ? await endpoint.put({ version, thresholds }, { fetch: timeout() })
        : await endpoint.delete(undefined, { query: { version }, fetch: timeout() })
    if (error) throw new ApiFailure(error.status)
    return data.data
}
