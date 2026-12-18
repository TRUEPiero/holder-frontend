export async function deleteCashbox(
    projectId: number,
    cashboxId: number
) {
    const {data, error} = await useApi().project({ pid: projectId }).cashbox({ cid: cashboxId }).delete()

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
