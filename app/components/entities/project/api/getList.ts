export async function getProjects(page?: number, limit?: number) {
    const {data, error} = await useApi().project.get({
        query: {page, limit}
    });

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
