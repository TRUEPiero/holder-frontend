export function budgetProgress(percent: string, locale: string) {
    const [whole = '0', fraction] = percent.replace(/^-/, '').split('.')
    const integer = new Intl.NumberFormat(locale).format(BigInt(whole))
    const decimals = fraction ? (locale === 'ru' ? ',' : '.') + fraction : ''
    const sign = percent.startsWith('-') ? '−' : ''
    return {
        label: sign + integer + decimals + (locale === 'ru' ? '\u00a0%' : '%'),
        value: sign ? 0 : BigInt(whole) >= 100n ? 100 : Number(percent)
    }
}

export function budgetDayUnit(days: number, locale: string) {
    return new Intl.PluralRules(locale).select(days)
}
