import type { UpdateData } from "../model/types";

export async function updateCashbox(
    projectId: number,
    cashboxId: number,
    updateData: UpdateData
) {
    const {data, error} = await useApi().project({ pid: projectId }).cashbox({ cid: cashboxId }).patch({
        ...updateData
    })

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
