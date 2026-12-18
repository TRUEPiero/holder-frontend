import { initialLocale, type InterfaceLocale } from '~/utils/interfaceLocale'

export default defineNuxtPlugin({
    name: 'holder-language',
    dependsOn: ['i18n:plugin'],
    async setup() {
        const i18n = useNuxtApp().$i18n
        const url = useRequestURL()
        const preference = useCookie<string | null>('i18n_redirected', {
            path: '/', sameSite: 'lax', secure: url.protocol === 'https:',
            maxAge: 365 * 86400
        })
        const initial = useState('holder-language', () => initialLocale(
            preference.value, url.pathname,
            import.meta.server ? useRequestHeader('accept-language') ?? '' : navigator.languages.join(',')
        ))
        const busy = ref(false)
        const failed = ref(false)

        async function select(language: InterfaceLocale) {
            if (busy.value) return
            busy.value = true
            failed.value = false
            try {
                // Nuxt i18n can log a failed load without rejecting the promise.
                if (!i18n.te('language.label', language)) await i18n.loadLocaleMessages(language)
                if (!i18n.te('language.label', language)) throw new Error('Missing locale')
                if (i18n.locale.value !== language) await i18n.setLocale(language)
                if (import.meta.client) preference.value = language
            } catch {
                failed.value = true
            } finally {
                busy.value = false
            }
        }

        await select(initial.value)
        return { provide: { language: { select, busy, failed } } }
    }
})
