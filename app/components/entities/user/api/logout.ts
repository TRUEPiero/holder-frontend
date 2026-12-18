export async function logout() {
    const {data, error} = await useApi().auth.logout.post()

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
