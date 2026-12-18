import { ApiFailure, useApi } from '~/composables/api'
import { logout } from './logout'

async function patchProfile(body: { name: string } | { password: string }) {
    const store = useUserStore()
    const id = store.user?.id
    if (!id) throw new ApiFailure(401)
    const { data, error } = await useApi().user.patch(body)
    if (store.user?.id !== id) throw new ApiFailure(0, 'STALE')
    if (error) throw new ApiFailure(error.status, error.value?.code)
    const profile = data?.data
    if (!profile || profile.id !== id || typeof profile.email !== 'string'
        || typeof profile.name !== 'string' || typeof profile.status !== 'string') {
        throw new ApiFailure(0, 'INVALID_PROFILE')
    }
    return profile
}

export async function updateName(name: string) {
    const store = useUserStore()
    const profile = await patchProfile({ name })
    if (store.user?.id !== profile.id) throw new ApiFailure(0, 'STALE')
    if (profile.name !== name) throw new ApiFailure(0, 'INVALID_PROFILE')
    store.authorize(profile)
}

export async function changePassword(password: string) {
    await patchProfile({ password })
}

export async function endProfileSession() {
    const { $holder } = useNuxtApp()
    const store = useUserStore()
    $holder.reset()
    $holder.signup.clear()
    store.unauthorize()
    // The password update may already have revoked the cookie.
    try {
        await logout()
    } catch {
        return false
    }
    return true
}
