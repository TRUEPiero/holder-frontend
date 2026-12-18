export async function getMe() {
    const {data, error} = await useApi().user.me.get();

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
