import { createClient } from '~/composables/api'

export default defineNuxtPlugin(() => {
    const user = useUserStore()
    const project = useProjectStore()
    const router = useRouter()
    const localePath = useLocalePath()
    const holder = createClient(useRuntimeConfig().public.backendHost, () => {
        const wasAuthorized = user.authorized
        user.unauthorize()
        if (wasAuthorized) void router.replace(localePath('/login'))
    }, () => project.generation)
    // Never serialize the confirmation in SSR payloads or browser storage.
    return { provide: { holder: { ...holder, signup: createSignup() } } }
})
