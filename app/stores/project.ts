import { listCategories, type Category } from '~/components/entities/transaction'
import { ApiFailure } from '~/composables/api'
import { defineStore } from 'pinia'
import { useCashboxStore } from './cashbox'
import { type Project } from '~/components/entities/project'
import type { ProjectRole } from '~/components/entities/membership'

export const useProjectStore = defineStore('project', {
    state: () => ({
        id: null as number | null,
        current: null as Project | null,
        title: null as string | null,
        role: null as ProjectRole | null,
        categories: [] as Category[],
        categoryLoading: false,
        categoryError: null as number | null,
        categoryRevision: 0,
        focusRevision: 0,
        generation: 0
    }),
    getters: {
        categoryTree(state) {
            const children = new Map<number, Category[]>()
            const roots: Category[] = []
            for (const row of state.categories) {
                if (row.archived) continue
                if (row.parentId === null) roots.push(row)
                else {
                    const group = children.get(row.parentId) ?? []
                    group.push(row)
                    children.set(row.parentId, group)
                }
            }
            return roots.map(root => ({ ...root, children: children.get(root.id) ?? [] }))
        },
        canEdit: state => state.role === 'owner' || state.role === 'editor',
        isOwner: state => state.role === 'owner'
    },
    actions: {
        async loadCategories() {
            const pid = this.id
            if (!pid) return
            const revision = ++this.categoryRevision
            const current = () => revision === this.categoryRevision && this.id === pid
            this.categoryLoading = true
            this.categoryError = null
            try {
                const rows = await listCategories(pid, current)
                if (current()) this.categories = rows
            } catch (error) {
                if (!current()) return
                this.categories = []
                this.categoryError = error instanceof ApiFailure ? error.status : 500
            } finally {
                if (current()) this.categoryLoading = false
            }
        },
        enter(id: number | null) {
            this.generation++
            this.categoryRevision++
            this.categories = []
            this.categoryLoading = false
            this.categoryError = null
            this.id = id
            this.current = null
            this.title = null
            this.role = null
            useCashboxStore().$reset()
            return this.generation
        },
        leave(generation: number) {
            // Nuxt can mount the next page for the same project before this one unmounts.
            if (this.generation === generation) this.enter(null)
        },
        setProject(data: Project, generation: number, role: ProjectRole | null = null) {
            if (generation !== this.generation || data.id !== this.id) return
            this.current = data
            this.title = data.title
            this.role = role
        }
    }
})
