import type { ExternalParams } from "../model/types";

export async function externalTransfer(
    projectId: number,
    cashboxId: number,
    params: ExternalParams,
    key: string
) {
    const {data, error} = await useApi().project({ pid: projectId }).cashbox({ cid: cashboxId }).transaction.external.post(params, {
        headers: { 'Idempotency-Key': key },
        fetch: { signal: AbortSignal.timeout(30000) }
    })

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
