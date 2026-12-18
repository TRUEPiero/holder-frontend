export const palettes = ['cobalt', 'indigo', 'terracotta'] as const
export const modes = ['system', 'light', 'dark'] as const

export function paletteName(value: unknown) {
    return palettes.find(name => name === value) ?? 'cobalt'
}

export function modeName(value: unknown) {
    return modes.find(name => name === value) ?? 'system'
}

export function useAppearance() {
    const color = useColorMode()
    const saved = useCookie<string>('holder_palette', {
        path: '/', sameSite: 'lax', maxAge: 365 * 86400,
        secure: useRequestURL().protocol === 'https:'
    })
    // Keep the active choice per app even when the browser blocks storage.
    const current = useState('holder-palette', () => paletteName(saved.value))
    if (import.meta.client && !color.unknown && color.preference !== modeName(color.preference)) {
        color.preference = 'system'
    }
    const palette = computed({
        get: () => current.value,
        set(value: typeof palettes[number]) {
            current.value = saved.value = paletteName(value)
        }
    })
    const mode = computed({
        get: () => modeName(color.preference),
        set(value: typeof modes[number]) { color.preference = modeName(value) }
    })
    return { mode, palette }
}
