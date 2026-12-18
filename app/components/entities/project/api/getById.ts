export async function getById(id: number) {
    const {data, error} = await useApi().project({ pid: id }).get();

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
