import { defineStore } from 'pinia'
import { type Cashbox, getById } from '~/components/entities/cashbox'

import { type TransferIntent } from '~/components/entities/transaction'

export const useCashboxStore = defineStore('cashbox', {
    state: () => ({
        activeId: null as number | null,
        cashboxes: [] as Cashbox[],
        needReload: false,
        revisions: {} as Record<number, number>,
        stale: [] as number[],
        pending: null as TransferIntent | null,
        outcome: 'idle' as 'idle' | 'sending' | 'unknown' | 'conflict'
    }),
    getters: {
        active: state => state.cashboxes.find(box => box.id === state.activeId) ?? null
    },
    actions: {
        setActive(data?: Cashbox) {
            this.activeId = data?.id ?? null
        },
        reconcileList(rows: Cashbox[], before: Record<number, number>) {
            const current = new Map(this.cashboxes.map(box => [box.id, box]))
            // Keep newer transfer results and stable references for unchanged history filters.
            const merged = rows.map(row => {
                const previous = current.get(row.id)
                if (!previous) return row
                if (before[row.id] !== this.revisions[row.id]) return previous
                return previous.title === row.title && previous.balance === row.balance &&
                    previous.description === row.description ? previous : row
            })
            this.stale = this.stale.filter(id => before[id] !== this.revisions[id] && current.has(id))
            this.setCashboxes(merged)
        },
        setCashboxes(data: Cashbox[]) {
            this.cashboxes = data
            if (!this.active) this.activeId = null
        },
    
        async refresh(projectId: number, ids: number[]) {
            // $reset replaces the map, so a previous session cannot update this one.
            const revisions = this.revisions
            await Promise.all([...new Set(ids.filter(id => id > 0))].map(async id => {
                const version = revisions[id] = (revisions[id] ?? 0) + 1
                const current = () => revisions === this.revisions && revisions[id] === version
                try {
                    const { data } = await getById(projectId, id)
                    if (!current()) return
                    if (data.id !== id) throw new Error('Unexpected cashbox')
                    // Also invalidate a list started while this request was pending.
                    revisions[id] = version + 1
                    this.cashboxes = this.cashboxes.map(box => box.id === id ? data : box)
                    this.stale = this.stale.filter(value => value !== id)
                } catch {
                    if (current() && !this.stale.includes(id)) this.stale.push(id)
                }
            }))
        },
        setNeedReload(value: boolean) {
            this.needReload = value;
        }
    }
})
