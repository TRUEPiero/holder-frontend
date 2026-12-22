import { ApiFailure, useApi } from '~/composables/api'

export type HistoryFilter = { start?: Date, end?: Date, tag?: number, cursor?: string }

export async function getByCashbox(
    cashboxId: number,
    projectId: number,
    filter?: HistoryFilter,
    signal?: AbortSignal
) {
    const {data, error} = await useApi().project({ pid: projectId }).cashbox({ cid: cashboxId }).transaction.get({
        fetch: { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000) },
        query: { paged: true, limit: filter ? 20 : 5, ...filter }
    })

    if (error) throw new ApiFailure(error.status, error.value.code)

    return { nextCursor: data.nextCursor, data: data.data.map(row => {
        const amount: unknown = row.amountExact ?? row.amount
        if (row.cashboxId !== cashboxId || typeof amount !== 'string' || !/^\d+(\.\d+)?$/.test(amount)
            || !Number.isFinite(new Date(row.createdAt).getTime())
            || !['active', 'cancelled', 'compensation'].includes(row.cancellationStatus)) throw new ApiFailure(500)
        return { ...row, amount }
    }) }
}

export async function cancelTransaction(pid: number, cid: number, tid: number, key: string) {
    const { data, error } = await useApi().project({ pid }).cashbox({ cid }).transaction({ tid }).cancel.post(undefined, {
        headers: { 'Idempotency-Key': key }, fetch: { signal: AbortSignal.timeout(30000) }
    })
    if (error) throw new ApiFailure(error.status, error.value.code)
    if (!data.data.some(row => row.cashboxId === cid)) throw new ApiFailure(500)
    return data.data.map(row => row.cashboxId)
}
