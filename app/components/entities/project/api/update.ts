import type { updateData } from "../model/types";

export async function updateProject(projectId: number, params: updateData) {
    const {data, error} = await useApi().project({ pid: projectId }).patch({
        ...params
    })

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
