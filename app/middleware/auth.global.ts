import { authorize } from '~/components/entities/user'
import { ApiFailure } from '~/composables/api'
import { guestDestination } from '~/composables/signup'
import { legacyTarget } from '~/utils/interfaceLocale'

export default defineNuxtRouteMiddleware(async (to) => {
    if (to.path === '/en' || to.path.startsWith('/en/')) {
        const path = legacyTarget(to.path)
        if (!path) throw createError({ statusCode: 404 })
        if (import.meta.server) return
        return navigateTo({ path, query: to.query, hash: to.hash }, { replace: true })
    }
    if (import.meta.server) return
    const localePath = useLocalePath()
    const page = String(useRouteBaseName()(to) ?? '')
    const { signup } = useNuxtApp().$holder
    const user = useUserStore()
    const { t } = useNuxtApp().$i18n
    const toast = useToast()
    const profileUnavailable = useState('profileUnavailable', () => false)
    profileUnavailable.value = false
    if (page !== 'register') signup.clear()
    let authorized = false
    try {
        authorized = await authorize()
    } catch (error) {
        if (error instanceof ApiFailure && error.code === 'STALE') return abortNavigation()
        if (!(error instanceof ApiFailure && error.status === 401)) {
            if (page === 'user-settings') {
                profileUnavailable.value = true
                return
            }
            onNuxtReady(() => toast.add({ title: t(failureKey(error)), color: 'error' }))
            if (user.authorized) return abortNavigation()
        }
    }

    const target = authorized
        ? (['index', 'login', 'password-reset', 'register', 'register-verify'].includes(page) ? '/project/list' : undefined)
        : guestDestination(page, !!signup.current)
    if (target) return navigateTo(localePath(target), { replace: true })
})
