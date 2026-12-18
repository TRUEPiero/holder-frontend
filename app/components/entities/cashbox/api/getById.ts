export async function getById(
    projectId: number,
    cashboxId: number
) {
    const {data, error} = await useApi().project({ pid: projectId }).cashbox({ cid: cashboxId }).get();

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
