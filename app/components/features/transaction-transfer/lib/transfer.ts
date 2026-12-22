import { ApiFailure } from '~/composables/api'
import type { useCashboxStore } from '~/stores/cashbox'
import { validPair } from './cashboxes'
import { applyFavorite, externalTransfer, internalTransfer, type TransferIntent } from '~/components/entities/transaction'

export function normalizeAmount(input: string) {
    if (input.length > 100 || !/^\d+([.,]\d{1,2})?$/.test(input)) return
    const amount = input.replace(',', '.').replace(/^0+(?=\d)/, '')
    if (!/[1-9]/.test(amount) || /^\d{36}/.test(amount)) return
    return amount
}

export function canReplay(intent: TransferIntent, days: number, now = Date.now()) {
    const elapsed = now - intent.started
    return Number.isInteger(days) && days > 0 && days <= 3650 &&
        elapsed >= 0 && elapsed < days * 86400000 - 60000
}

export function sendIntent(intent: TransferIntent) {
    const { projectId, from, to, amount, description, tag, key } = intent
    if (intent.favorite) {
        return applyFavorite(projectId, intent.favorite.id, intent.favorite.version, amount, key)
    }
    const body = { amount, description, ...(tag && !intent.repeatOf ? { tag: { title: tag } } : {}) }
    if (from && to) return internalTransfer(projectId, from, { ...body, to }, key)
    return externalTransfer(projectId, from || to, {
        ...body,
        ...(intent.tagIds ? { tagIds: intent.tagIds } : {}),
        type: from ? 'expense' : 'income',
        ...(intent.categoryId ? { categoryId: intent.categoryId } : {})
    }, key)
}

export async function executeIntent(store: ReturnType<typeof useCashboxStore>, intent: TransferIntent, replayDays = 0) {
    if (store.outcome === 'sending') return false
    if (store.pending) {
        if (store.outcome !== 'unknown' || store.pending.key !== intent.key ||
            !canReplay(store.pending, replayDays)) return false
        intent = store.pending
    }
    const { projectId, from, to, key } = intent
    if (!validPair(store.cashboxes, from, to)) throw new ApiFailure(422)
    store.pending = Object.freeze(intent)
    store.outcome = 'sending'
    try {
        await sendIntent(intent)
    } catch (error) {
        if (store.pending?.key !== key) return false
        // A rejected classification has no posting. A replay may still have an unknown original outcome.
        if (error instanceof ApiFailure && !replayDays &&
            (error.code === 'CLASSIFICATION_CONFLICT' || error.code === 'FAVORITE_CONFLICT')) {
            store.outcome = 'idle'
            store.pending = null
        } else if (error instanceof ApiFailure && error.status === 409) {
            store.outcome = 'conflict'
        } else if (error instanceof ApiFailure && [400, 401, 403, 404, 422].includes(error.status) && !replayDays) {
            store.outcome = 'idle'
            store.pending = null
        } else {
            store.outcome = 'unknown'
        }
        throw error
    }
    if (store.pending?.key !== key) return false
    store.pending = null
    store.outcome = 'idle'
    await store.refresh(projectId, [from, to])
    return true
}
