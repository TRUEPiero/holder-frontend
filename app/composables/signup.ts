export function createSignup() {
    let confirmation: { email: string, verify_code: string } | undefined
    return {
        get current() { return confirmation },
        confirm(email: string, token: string) {
            confirmation = { email, verify_code: token }
        },
        clear() { confirmation = undefined }
    }
}

export function guestDestination(page: string, confirmed: boolean) {
    if (page === 'login' || page === 'password-reset' || page === 'register-verify') return
    if (page === 'register') return confirmed ? undefined : '/register/verify'
    return '/login'
}
