import { expect, test, vi } from 'vitest'
import { repeatDraft, type HistoryEntry } from '../app/components/entities/transaction/model/repeat'
import { sendIntent } from '../app/components/features/transaction-transfer/lib/transfer'

const external = vi.hoisted(() => vi.fn())
vi.mock('~/components/entities/transaction', () => ({ externalTransfer: external }))
const accounts = [{ id: 8 }, { id: 9 }]
const tags = [{ value: 2 }, { value: 3 }]
const entry: HistoryEntry = {
    id: 18, cashboxId: 8, type: 'expense', operationKind: 'expense', sourceCashboxId: 8, destinationCashboxId: null,
    description: 'QA', amountExact: '9007199254740993.01', amount: '9007199254740993.01', canRepeat: true,
    authorId: 4, cancellationStatus: 'active', compensationId: null, originalId: null, createdAt: new Date(),
    classification: { version: 1, category: null, tags: [{ id: 2, title: 'A' }, { id: 3, title: 'B' }] },
    tag: { id: 2, title: 'A' }
}

test('repeat waits for confirmation and preserves exact amount and ordered tag IDs', () => {
    const draft = repeatDraft(1, entry, accounts, tags)
    expect(draft?.key).not.toBe(repeatDraft(1, entry, accounts, tags)?.key)
    expect(external).not.toHaveBeenCalled()
    if (!draft) throw Error('missing draft')
    sendIntent(draft)
    expect(external).toHaveBeenCalledWith(1, 8, {
        type: 'expense', amount: entry.amountExact, description: 'QA', tagIds: [2, 3]
    }, draft.key)
})

test('incomplete or forbidden operations never produce a draft', () => {
    for (const patch of [{ canRepeat: false }, { operationKind: 'unknown' }, { cancellationStatus: 'cancelled' },
        { operationKind: 'compensation' }, { sourceCashboxId: 9 }] as const) {
        expect(repeatDraft(1, { ...entry, ...patch }, accounts, tags)).toBeUndefined()
    }
    expect(repeatDraft(1, entry, accounts, [])).toBeUndefined()
    const transfer = { ...entry, operationKind: 'transfer' as const, type: 'income' as const,
        sourceCashboxId: 9, destinationCashboxId: 8, tag: null, classification: { ...entry.classification, tags: [] } }
    expect(repeatDraft(1, transfer, accounts, [])).toMatchObject({ from: 9, to: 8 })
    expect(repeatDraft(1, transfer, [{ id: 8 }], [])).toBeUndefined()
})
