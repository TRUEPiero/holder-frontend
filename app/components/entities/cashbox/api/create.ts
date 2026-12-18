import type { CreateData } from "../model/types";

export async function createCashbox(
    projectId: number,
    createData: CreateData
) {
    const {data, error} = await useApi().project({ pid: projectId }).cashbox.post({
        ...createData
    })

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
