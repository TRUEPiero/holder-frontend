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
