import { ApiFailure, useApi } from '~/composables/api'

function accepted(result: { status: number, data: unknown, error: { value: { code: string } } | null }) {
    if (result.status !== 200 || result.data !== true) {
        throw new ApiFailure(result.status, result.error?.value?.code)
    }
}

export async function requestReset(email: string) {
    accepted(await useApi().user.password.reset.send.post({ email }))
}

export async function confirmReset(input: { email: string, verify_code: string, password: string }) {
    accepted(await useApi().user.password.reset.check.post(input))
}
