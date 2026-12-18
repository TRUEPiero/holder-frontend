export async function deleteProjectById(projectId: number) {
    const {data, error} = await useApi().project({ pid: projectId }).delete();

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
