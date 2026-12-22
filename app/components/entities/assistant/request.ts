import { onScopeDispose, ref } from 'vue'
import { ApiFailure } from '~/composables/api'
import { failureKey } from '~/composables/request'
import { AssistantError } from './client'

export function useAssistantRequest() {
    const busy = ref(false)
    const error = ref('')
    const retryAfter = ref('')
    const status = ref(0)
    let serial = 0
    let disposed = false
    let pending: { signature: string, key: string } | undefined
    onScopeDispose(() => { disposed = true; serial++ })

    async function run<T>(request: () => Promise<T>) {
        if (disposed) return
        const current = ++serial
        busy.value = true
        status.value = 0
        error.value = retryAfter.value = ''
        try {
            const result = await request()
            if (current === serial) return result
        } catch (reason) {
            if (current !== serial) return
            const code = reason instanceof ApiFailure ? reason.status : 500
            status.value = code
            if (reason instanceof AssistantError) retryAfter.value = reason.retryAfter ?? ''
            error.value = code === 409 ? 'ai.conflict' : code === 429 ? 'ai.wait'
                : code === 404 ? 'ai.missing' : failureKey(reason)
        } finally {
            if (current === serial) busy.value = false
        }
    }

    // Only an explicit retry of the same command may reuse its idempotency key.
    async function write<T>(body: unknown, request: (key: string) => Promise<T>) {
        if (busy.value || disposed) return
        const signature = JSON.stringify(body)
        if (pending && signature !== pending.signature) {
            error.value = 'ai.unknown'
            return
        }
        const key = pending?.key ?? crypto.randomUUID()
        pending = { signature, key }
        const result = await run(() => request(key))
        if (disposed) return
        if (result !== undefined || status.value >= 400 && status.value < 500) pending = undefined
        else error.value = 'ai.unknown'
        return result
    }
    return { run, write, busy, error, status, retryAfter }
}
