import type { createData } from "../model/types";

export async function createProject(params: createData) {
    const { data, error } = await useApi().project.post({
        ...params
    })

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
