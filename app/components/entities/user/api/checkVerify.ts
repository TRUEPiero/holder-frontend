export async function checkVerify(email: string, verify_code: string) {
    const {data, error} = await useApi().register.check.post({
        email,
        verify_code
    });

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
