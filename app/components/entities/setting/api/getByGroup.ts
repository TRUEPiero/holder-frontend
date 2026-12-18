import type { Entities } from "../model/type";

export async function getByGroup(entity: Entities, entityId: number, groupId: number) {
    const {data, error} = await useApi()({ entity }).settings({ eid: entityId }).group({ gid: groupId }).get();

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
