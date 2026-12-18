export async function sendVerify(email: string) {
    const {data, error} = await useApi().register.send.post({email});

    if (error) throw new ApiFailure(error.status, error.value.code)

    return data;
}
