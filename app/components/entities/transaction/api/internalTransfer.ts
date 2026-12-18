import type { InternalParams } from "../model/types";

export async function internalTransfer(
    projectId: number,
    cashboxId: number,
    params: InternalParams,
    key: string
) {
    const {data, error} = await useApi().project({ pid: projectId }).cashbox({ cid: cashboxId }).transaction.transfer.post(params, {
        headers: { 'Idempotency-Key': key },
        fetch: { signal: AbortSignal.timeout(30000) }
    })

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
