export async function AuthByEmail(
    email: string,
    password: string,
) {
    const { data, error } = await useApi().auth.login.post({ email, password }, {
        fetch: { signal: AbortSignal.timeout(15000) }
    })
    if (error) {
        const code = error.value.code
        if (error.status === 404 && (code === 'USER_NOT_FOUND' || code === 'PASSWORD_NOT_VALID')) {
            throw new ApiFailure(error.status, 'INVALID_CREDENTIALS')
        }
        throw new ApiFailure(error.status, code)
    }

    return data;
}
