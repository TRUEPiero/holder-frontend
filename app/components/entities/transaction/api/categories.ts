import { ApiFailure, useApi } from '~/composables/api'

export type Category = {
    id: number
    title: string
    parentId: number | null
    archived: boolean
}

export type CategoryChange =
    | { title: string, parentId: number | null }
    | { id: number, title: string }
    | { id: number, archived: true }

export async function listCategories(pid: number, current: () => boolean) {
    const categories = useApi().project({ pid }).categories
    const rows: Category[] = []
    let afterId: number | undefined
    while (current()) {
        const { data, error } = await categories.get({ query: { limit: 200, ...(afterId ? { afterId } : {}) } })
        if (error) throw new ApiFailure(error.status)
        rows.push(...data.data)
        if (data.nextAfterId === null) return rows
        if (!Number.isInteger(data.nextAfterId) || data.nextAfterId <= (afterId ?? 0)) {
            throw new ApiFailure(500)
        }
        afterId = data.nextAfterId
    }
    throw new ApiFailure(0, 'STALE')
}

export async function changeCategory(pid: number, change: CategoryChange) {
    const categories = useApi().project({ pid }).categories
    const options = { fetch: { signal: AbortSignal.timeout(30000) } }
    if ('id' in change) {
        const item = categories({ id: change.id })
        const patch = 'archived' in change ? { archived: change.archived } : { title: change.title }
        const { error } = await item.patch(patch, options)
        if (error) throw new ApiFailure(error.status)
        return
    }

    const { error } = await categories.post(change, options)
    if (error) throw new ApiFailure(error.status)
}
