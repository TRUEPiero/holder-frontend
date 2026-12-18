function isDecimal(value: string): value is `${number}` {
    return /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value)
}

export function formatCurrency(value: string | number, locale = 'ru') {
    if (typeof value === 'string' && !isDecimal(value)) return '—'
    return new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'ru-RU', {
        style: 'currency',
        currency: 'RUB'
    }).format(value)
}
