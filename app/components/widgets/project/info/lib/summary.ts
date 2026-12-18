export type Filters = { from: string, to: string, all: boolean, ids: number[] }

export function calendarDate(date: Date) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map(part => String(part).padStart(2, '0')).join('-')
}

export function initialFilters(now: Date): Filters {
    const to = calendarDate(now)
    return { from: to.slice(0, 8) + '01', to, all: true, ids: [] }
}

export function summaryQuery(filters: Filters, available: number[], now: Date) {
    const start = new Date(filters.from + 'T00:00:00')
    const last = new Date(filters.to + 'T00:00:00')
    if (calendarDate(start) !== filters.from || calendarDate(last) !== filters.to
        || start > last || last > now) return
    const ids = filters.all ? [] : [...new Set(filters.ids)].sort((a, b) => a - b)
    if (!filters.all && (!ids.length || ids.some(id => !Number.isInteger(id)
        || id < 1 || id > 2147483647 || !available.includes(id)))) return
    // Calendar midnight can be 23 or 25 hours away.
    const tomorrow = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1)
    return {
        start: start.toISOString(),
        end: new Date(Math.min(now.getTime(), tomorrow.getTime() - 1)).toISOString(),
        ...(ids.length ? { cashboxIds: ids.join(',') } : {})
    }
}

export function widths(amounts: string[]) {
    const scale = amounts.reduce((max, value) => Math.max(max, value.split('.')[1]?.length ?? 0), 0)
    const units = amounts.map(value => {
        const [whole, fraction = ''] = value.replace(/^-/, '').split('.')
        return BigInt(whole + fraction.padEnd(scale, '0'))
    })
    const max = units.reduce((a, b) => a > b ? a : b, BigInt(0))
    return units.map(value => max ? Number(value * BigInt(10000) / max) / 100 : 0)
}
