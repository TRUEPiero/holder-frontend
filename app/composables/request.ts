import { ref, onScopeDispose } from 'vue'
import { ApiFailure } from './api'

export function failureKey(error: unknown) {
    if (!(error instanceof ApiFailure)) return 'errors.service'
    if (error.code === 'INVALID_CREDENTIALS') return 'errors.credentials'
    switch (error.status) {
        case 0: return 'errors.network'
        case 401: return 'errors.session'
        case 403: return 'errors.forbidden'
        case 404: return 'errors.missing'
        case 409: return 'errors.conflict'
        case 400:
        case 422: return 'errors.input'
        default: return 'errors.service'
    }
}

export function useRequest() {
    const { t } = useI18n()
    const toast = useToast()
    const loading = ref(false)
    const failure = ref<ApiFailure>()
    let current = 0
    onScopeDispose(() => { current++ })

    async function run<T>(operation: () => Promise<T>): Promise<T | undefined> {
        const version = ++current
        loading.value = true
        failure.value = undefined
        try {
            const result = await operation()
            if (version === current) return result
        } catch (error) {
            if (version !== current || (error instanceof ApiFailure && error.code === 'STALE')) return
            failure.value = error instanceof ApiFailure ? error : new ApiFailure(500)
            toast.add({ title: t(failureKey(error)), color: 'error' })
        } finally {
            if (version === current) loading.value = false
        }
    }
    return { loading, failure, run }
}
