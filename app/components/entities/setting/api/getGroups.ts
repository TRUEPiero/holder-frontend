import type { Entities } from "../model/type";

export async function getGroups(entity: Entities, entityId: number) {
    const {data, error} = await useApi()({ entity }).settings({ eid: entityId }).groups.get();

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
