export const periods = ['anytime', 'today', 'week', 'month', 'custom'] as const
export type Period = typeof periods[number]

export function localDay(date: Date) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map(n => String(n).padStart(2, '0')).join('-')
}

export function dateBounds(period: Period, from: string, to: string, now: Date) {
    if (period === 'anytime') return {}
    if (period === 'custom') {
        if (from > to) return null
        return { start: new Date(from + 'T00:00:00'), end: new Date(to + 'T23:59:59.999') }
    }
    const day = period === 'month' ? 1 : now.getDate() - (period === 'week' ? 6 : 0)
    return {
        start: new Date(now.getFullYear(), now.getMonth(), day),
        end: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
    }
}
