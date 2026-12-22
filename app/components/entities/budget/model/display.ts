import { formatCurrency } from '~/utils/formatCurrency'
import { instant } from '~/utils/instant'

export function budgetMoney(value: string, locale: string) {
    return /[eE]|\.\d{3}/.test(value) ? value + ' RUB' : formatCurrency(value, locale)
}

export function budgetDate(value: string | Date, locale: string) {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(instant(value))
}
