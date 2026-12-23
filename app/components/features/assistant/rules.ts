import type { Condition, Payload, Catalog } from '~/components/entities/assistant'

export const comparisonSymbols: Record<string, string> = { gt: '>', gte: '≥', eq: '=', lt: '<', lte: '≤' }

export function countLeaves(node: Condition): number {
    if ('metric' in node) return 1
    return ('any' in node ? node.any : node.all).reduce((sum, item) => sum + countLeaves(item), 0)
}
export function validRule(rule: Payload['customRules'][number], catalog: Catalog) {
    const metrics = catalog.metrics[rule.scope]
    function valid(node: Condition, depth = 0): boolean {
        if ('metric' in node) {
            const type = metrics?.[node.metric]
            if (!type || !catalog.operators.includes(node.op)) return false
            if (type === 'integer') return typeof node.value === 'number' && Number.isInteger(node.value) &&
                node.value >= 0 && node.value <= 2147483647
            return typeof node.value === 'string' && /^-?\d{1,35}(\.\d{1,30})?$/.test(node.value)
        }
        const items = 'all' in node ? node.all : node.any
        return depth < 2 && items.length > 0 && items.every(item => valid(item, depth + 1))
    }
    return /^[a-z][a-z0-9-]{0,47}$/.test(rule.key) && catalog.templates[rule.template] === rule.scope
        && Number.isInteger(rule.priority) && rule.priority >= 0 && rule.priority <= 100
        && Number.isInteger(rule.cooldownDays) && rule.cooldownDays >= 1 && rule.cooldownDays <= 90
        && countLeaves(rule.condition) <= 10 && valid(rule.condition)
}

export function validRange(value: unknown, limit: { min: number, max: number, step: number }) {
    if (typeof value !== 'number' || value < limit.min || value > limit.max) return false
    const scale = String(limit.step).split('.')[1]?.length ?? 0
    return Number.isFinite(value) && Number(value.toFixed(scale)) === value &&
        Math.round(value * 10 ** scale) % Math.round(limit.step * 10 ** scale) === 0
}
