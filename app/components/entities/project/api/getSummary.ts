import { ApiFailure, useApi } from '~/composables/api'

export type ProjectSummaryQuery = { start: string, end: string, cashboxIds?: string, includeClassification?: 'true' }

export async function getProjectSummary(projectId: number, query: ProjectSummaryQuery) {
    const { data, error } = await useApi().project({ pid: projectId }).summary.get({ query })
    if (error) throw new ApiFailure(error.status)
    const snapshot = data.data
    // Eden may revive ISO timestamps as Date objects. Date.parse would lose milliseconds.
    const end = Date.parse(query.end)
    if (snapshot.projectId !== projectId || new Date(snapshot.start).getTime() !== Date.parse(query.start)
        || new Date(snapshot.end).getTime() !== end || new Date(snapshot.balanceAsOf).getTime() !== end) {
        throw new ApiFailure(500)
    }
    const selected = query.cashboxIds?.split(',')
    const amounts = [snapshot.balance, snapshot.income, snapshot.expense, snapshot.net,
        ...(snapshot.expensesByCategory ?? []).map(group => group.amount),
        ...snapshot.cashboxes.map(box => box.balance), ...snapshot.expensesByTag.map(group => group.amount)]
    if (amounts.some(amount => typeof amount !== 'string' || !/^-?\d+(\.\d+)?$/.test(amount))
        || (selected && snapshot.cashboxes.some(box => !selected.includes(String(box.id))))
        || !Number.isInteger(snapshot.operationCount) || snapshot.operationCount < 0) {
        throw new ApiFailure(500)
    }
    return snapshot
}

export type ProjectSummaryData = Awaited<ReturnType<typeof getProjectSummary>>
