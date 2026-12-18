export async function getByProject(
    projectId: number
) {
    const {data, error} = await useApi().project({ pid: projectId }).cashbox.get();

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
