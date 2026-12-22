import { parseProjectId } from './projectId'

export const workSections = ['overview', 'operations', 'budgets', 'assistant'] as const
export type WorkSection = typeof workSections[number]

export function workSection(value: unknown): WorkSection {
    return workSections.find(item => item === value) ?? 'overview'
}

export function projectPath(pid: number, section: WorkSection, account?: unknown) {
    const id = parseProjectId(account)
    const suffix = section === 'overview' ? '' : '/' + section
    const query = id && (section === 'operations' || section === 'budgets') ? '?cashboxId=' + id : ''
    return '/project/' + pid + suffix + query
}

export function settingsReturn(pid: number, query: Record<string, unknown>) {
    if (query.from === 'list') return '/project/list?page=' + (parseProjectId(query.page) ?? 1) + '&focus=' + pid
    if (query.from === 'schedules') return '/project/' + pid + '/settings/schedules'
    return projectPath(pid, workSection(query.from), query.cashboxId)
}
