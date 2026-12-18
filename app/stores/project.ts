import { defineStore } from 'pinia'
import { useCashboxStore } from './cashbox'
import { type Project } from '~/components/entities/project'

export const useProjectStore = defineStore('project', {
    state: () => ({
        id: null as number | null,
        title: null as string | null,
        generation: 0
    }),
    actions: {
        enter(id: number | null) {
            this.generation++
            this.id = id
            this.title = null
            useCashboxStore().$reset()
        },
        setProject(data: Project, generation: number) {
            if (generation === this.generation && data.id === this.id) this.title = data.title
        }
    }
})
