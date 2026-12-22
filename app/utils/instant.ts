// Eden can return either an ISO string or an already parsed Date.
export function instant(value: Date | string): number {
    return typeof value === 'string' ? Date.parse(value) : value.getTime()
}
