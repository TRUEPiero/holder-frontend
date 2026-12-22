export async function getTags(
    projectId: number,
) {
    const {data, error} = await useApi().project({ pid: projectId }).tags.get();

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}

export async function tagPage(pid: number, afterId?: number) {
    const { data, error } = await useApi().project({ pid }).tags.get({ query: { limit: 50, afterId } })
    if (error) throw new ApiFailure(error.status, error.value.code)
    return data
}

export async function createTag(pid: number, title: string) {
    const { data, error } = await useApi().project({ pid }).tags.post({ title })
    if (error) throw new ApiFailure(error.status, error.value.code)
    return data.data
}
