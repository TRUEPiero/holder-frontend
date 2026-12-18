export async function getTags(
    projectId: number,
) {
    const {data, error} = await useApi().project({ pid: projectId }).tags.get();

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
