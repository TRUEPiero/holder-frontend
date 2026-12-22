import { ApiFailure, useApi } from '~/composables/api'

export async function telegramStatus() {
    const { data, error } = await useApi().user.telegram.get({ fetch: { signal: AbortSignal.timeout(15000) } })
    if (error) throw new ApiFailure(error.status)
    return data.data
}

export async function telegramLink(confirmReplacement: boolean) {
    const { data, error } = await useApi().user.telegram.link.post({ confirmReplacement })
    if (error) throw new ApiFailure(error.status)
    if (!/^[1-9]\d{0,9}_[a-zA-Z0-9_-]{43}$/.test(data.data.token)) throw new ApiFailure(500)
    return data.data.token
}

export async function unlinkTelegram() {
    const { data, error } = await useApi().user.telegram.delete({ confirm: true })
    if (error || data?.data.linked !== false) throw new ApiFailure(error?.status ?? 500)
}
