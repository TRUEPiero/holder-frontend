export async function AuthByEmail(
    email: string,
    password: string,
) {
    const {data, error} = await useApi().auth.login.post({
        email,
        password,

    })

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
