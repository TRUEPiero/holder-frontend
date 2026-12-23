export async function getMe() {
    const { data, error } = await useApi().user.me.get({ fetch: { signal: AbortSignal.timeout(15000) } })

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
