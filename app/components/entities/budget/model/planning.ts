import { onScopeDispose, ref, shallowRef } from 'vue'
import { ApiFailure } from '~/composables/api'
import { failureKey } from '~/composables/request'

type Page<T> = { data: T[], nextAfterId: number | null }

export function useBudgetPages<T>(read: (after?: number) => Promise<Page<T>>) {
    const rows = shallowRef<T[]>([])
    const loading = ref(false)
    const error = ref('')
    const cursor = ref<number | null>(null)
    let revision = 0

    function reset() {
        revision++
        rows.value = []
        cursor.value = null
        error.value = ''
        loading.value = false
    }

    async function load(more = false) {
        if (more && (loading.value || !cursor.value)) return
        if (!more) reset()
        const request = ++revision
        const after = cursor.value ?? undefined
        loading.value = true
        error.value = ''
        try {
            const result = await read(after)
            if (request !== revision) return
            const next = result.nextAfterId
            if (next !== null && (!Number.isInteger(next) || next <= (after ?? 0))) throw new ApiFailure(500)
            rows.value = [...rows.value, ...result.data]
            cursor.value = next
        } catch (reason) {
            if (request !== revision) return
            if (reason instanceof ApiFailure && [401, 403, 404].includes(reason.status)) reset()
            error.value = failureKey(reason)
        } finally {
            if (request === revision) loading.value = false
        }
    }

    onScopeDispose(reset)
    return { rows, loading, error, cursor, load, reset }
}
