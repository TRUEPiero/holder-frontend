export type InterfaceLocale = 'ru' | 'en'

export function legacyTarget(path: string) {
    if (path === '/en' || path === '/en/') return '/'
    const match = /^\/en(\/(?:login|password\/reset|register(?:\/verify)?|project\/(?:list|(?:(?:settings|assistant)\/)?\d+)|user\/settings))\/?$/.exec(path)
    return match?.[1]
}

export function initialLocale(cookie: unknown, path: string, languages: string): InterfaceLocale {
    if (cookie === 'ru' || cookie === 'en') return cookie
    if (legacyTarget(path)) return 'en'

    let best = 0
    let selected: InterfaceLocale = 'ru'
    for (const item of languages.toLowerCase().split(',')) {
        const [tag, weight] = item.trim().split(/\s*;\s*q\s*=\s*/)
        const language = tag?.split('-')[0]
        const quality = weight === undefined ? 1 : Number(weight)
        if ((language === 'ru' || language === 'en') && quality > best && quality <= 1) {
            selected = language
            best = quality
        }
    }
    return selected
}
