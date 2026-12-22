import { ApiFailure, useApi } from '~/composables/api'
import type { ProjectSummaryQuery } from './getSummary'

export type ExpenseGroup = {
    pid: number
    period: Omit<ProjectSummaryQuery, 'includeClassification'>
    tagId: number | null
    amount: string
    title: string
}

function units(value: string, scale: number) {
    if (!/^-?\d+(\.\d+)?$/.test(value)) throw new ApiFailure(500)
    const [whole, fraction = ''] = value.split('.')
    return BigInt(whole + fraction.padEnd(scale, '0'))
}

function matches(values: string[], total: string) {
    const scale = [...values, total].reduce((n, value) => Math.max(n, value.split('.')[1]?.length ?? 0), 0)
    return values.reduce((sum, value) => sum + units(value, scale), 0n) === units(total, scale)
}

async function page(group: ExpenseGroup, cursor?: string) {
    const { data, error } = await useApi().project({ pid: group.pid }).summary.expenses.get({
        query: { ...group.period, tag: String(group.tagId ?? 'none'), limit: 50, cursor }
    })
    if (error) throw new ApiFailure(error.status)
    return data
}

type Page = Awaited<ReturnType<typeof page>>

export async function expenses(group: ExpenseGroup, previous?: Page): Promise<Page> {
    const result = await page(group, previous?.nextCursor ?? undefined)
    const data = [...(previous?.data ?? []), ...result.data]
    const ids = new Set(data.map(row => row.id))
    const selection = group.period.cashboxIds?.split(',')
    const invalid = data.some(row => {
        const time = new Date(row.createdAt).getTime()
        return !Number.isFinite(time) || time < Date.parse(group.period.start) || time > Date.parse(group.period.end)
            || (selection && !selection.includes(String(row.cashboxId)))
            || !['expense', 'compensation'].includes(row.operationKind)
    })
    if (invalid || ids.size !== data.length || result.tagId !== group.tagId ||
        !matches([result.total], group.amount) || (previous && previous.count !== result.count) ||
        (result.nextCursor ? !result.data.length || result.nextCursor === previous?.nextCursor || data.length >= result.count
            : data.length !== result.count || !matches(data.map(row => row.signedExpense), result.total))) {
        throw new ApiFailure(409)
    }
    return { ...result, data }
}
