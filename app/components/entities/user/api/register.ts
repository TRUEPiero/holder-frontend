import type { RegisterData } from "../model/types";

export async function register(params: RegisterData) {
    const { data, error } = await useApi().register.post({
        ...params
    })

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
