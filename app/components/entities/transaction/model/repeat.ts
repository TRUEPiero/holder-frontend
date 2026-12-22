import type { getByCashbox } from '../api/getByCashbox'
import type { TransferIntent } from './types'

export type HistoryEntry = Awaited<ReturnType<typeof getByCashbox>>['data'][number]

export function repeatable(row: HistoryEntry, accounts: readonly { id: number }[]) {
    if (!row.canRepeat || row.cancellationStatus !== 'active' || !row.classification ||
        !/^\d{1,35}(\.\d{1,2})?$/.test(row.amountExact) || !/[1-9]/.test(row.amountExact)) return false
    const { sourceCashboxId: from, destinationCashboxId: to, operationKind: kind } = row
    if (from === to || (row.type === 'income' ? to : from) !== row.cashboxId) return false
    if (![from, to].every(id => id === null || accounts.some(box => box.id === id))) return false
    const { category, tags } = row.classification
    if (category?.archived || (row.tag && row.tag.id !== tags[0]?.id)) return false
    if (kind === 'transfer') return !!from && !!to && !category && !tags.length
    if (kind === 'income') return from === null && !!to
    return kind === 'expense' && !!from && to === null
}

export function repeatDraft(pid: number, row: HistoryEntry, accounts: readonly { id: number }[],
    availableTags: readonly { value: number }[]): TransferIntent | undefined {
    if (!repeatable(row, accounts)) return
    const { category, tags } = row.classification
    if (tags.some(tag => !availableTags.some(option => option.value === tag.id))) return
    return Object.freeze({
        projectId: pid, from: row.sourceCashboxId ?? 0, to: row.destinationCashboxId ?? 0,
        amount: row.amountExact, description: row.description ?? '',
        categoryId: category?.id, categoryTitle: category?.title,
        repeatOf: row.id, tagIds: tags.map(tag => tag.id), tag: tags.map(tag => tag.title).join(', '),
        key: crypto.randomUUID(), started: Date.now()
    })
}
