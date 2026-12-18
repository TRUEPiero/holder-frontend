import { authorize } from '~/components/entities/user'
import { ApiFailure } from '~/composables/api'
import { guestDestination } from '~/composables/signup'

export default defineNuxtRouteMiddleware(async (to) => {
    if (import.meta.server) return
    const localePath = useLocalePath()
    const page = String(useRouteBaseName()(to) ?? '')
    const { signup } = useNuxtApp().$holder
    const user = useUserStore()
    const { t } = useNuxtApp().$i18n
    const toast = useToast()
    if (page !== 'register') signup.clear()
    let authorized = false
    try {
        authorized = await authorize()
    } catch (error) {
        if (error instanceof ApiFailure && error.code === 'STALE') return abortNavigation()
        if (!(error instanceof ApiFailure && error.status === 401)) {
            onNuxtReady(() => toast.add({ title: t(failureKey(error)), color: 'error' }))
            if (user.authorized) return abortNavigation()
        }
    }

    const target = authorized
        ? (['index', 'user-settings', 'login', 'register', 'register-verify'].includes(page) ? '/project/list' : undefined)
        : guestDestination(page, !!signup.current)
    if (target) return navigateTo(localePath(target), { replace: true })
})
