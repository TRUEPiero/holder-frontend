import { defineStore } from 'pinia'
import { useCashboxStore } from './cashbox'
import { type Project } from '~/components/entities/project'
import type { ProjectRole } from '~/components/entities/membership'

export const useProjectStore = defineStore('project', {
    state: () => ({
        id: null as number | null,
        title: null as string | null,
        role: null as ProjectRole | null,
        generation: 0
    }),
    getters: {
        canEdit: state => state.role === 'owner' || state.role === 'editor',
        isOwner: state => state.role === 'owner'
    },
    actions: {
        enter(id: number | null) {
            this.generation++
            this.id = id
            this.title = null
            this.role = null
            useCashboxStore().$reset()
        },
        setProject(data: Project, generation: number, role: ProjectRole | null = null) {
            if (generation !== this.generation || data.id !== this.id) return
            this.title = data.title
            this.role = role
        }
    }
})
