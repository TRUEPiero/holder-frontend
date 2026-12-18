import ru from './locales/ru.json'
import en from './locales/en.json'

// Keep both dictionaries available during hydration and Nuxt i18n hot updates.
export default defineI18nConfig(() => ({
    fallbackLocale: 'ru',
    messages: { ru, en }
}))
