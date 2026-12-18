export async function getByCashbox(
    cashboxId: number,
    projectId: number
) {
    const {data, error} = await useApi().project({ pid: projectId }).cashbox({ cid: cashboxId }).transaction.get({ query: { paged: true, limit: 5 } });

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
