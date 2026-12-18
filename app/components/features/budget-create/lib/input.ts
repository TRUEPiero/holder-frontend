export function budgetAmount(input: string) {
    if (input.length > 100 || !/^\d+([.,]\d{1,2})?$/.test(input)) return
    const amount = input.replace(',', '.').replace(/^0+(?=\d)/, '')
    if (/[1-9]/.test(amount) && !/^\d{36}/.test(amount)) return amount
}

export function budgetDays(from: string, to: string) {
    const startDate = new Date(from + 'T00:00:00')
    const endDate = new Date(to + 'T00:00:00')
    if (!(startDate <= endDate) || localDay(startDate) !== from || localDay(endDate) !== to) return
    // Calendar arithmetic keeps the final local day inclusive across DST.
    endDate.setDate(endDate.getDate() + 1)
    endDate.setHours(0, 0, 0, -1)
    return { startDate, endDate }
}

export function localDay(date: Date) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map(n => String(n).padStart(2, '0')).join('-')
}
