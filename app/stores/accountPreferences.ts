import { defineStore } from 'pinia'

export type AccountOrder = 'nameAsc' | 'nameDesc' | 'balanceDesc' | 'balanceAsc'

type Preferences = {
    order: AccountOrder
    favorites: number[]
}

export const useAccountPreferences = defineStore('accountPreferences', {
    state: () => ({
        projects: {} as Record<string, Preferences>
    }),
    actions: {
        forProject(userId: number, projectId: number) {
            const key = userId + ':' + projectId
            this.projects[key] ??= { order: 'nameAsc', favorites: [] }
            return this.projects[key]
        },
        toggle(userId: number, projectId: number, id: number) {
            const prefs = this.forProject(userId, projectId)
            const index = prefs.favorites.indexOf(id)
            if (index < 0) prefs.favorites.push(id)
            else prefs.favorites.splice(index, 1)
        },
        reconcile(userId: number, projectId: number, completeIds: number[]) {
            const prefs = this.forProject(userId, projectId)
            const available = new Set(completeIds)
            prefs.favorites = prefs.favorites.filter(id => available.has(id))
        }
    }
})
