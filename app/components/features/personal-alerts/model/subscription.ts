import { onScopeDispose, ref, shallowRef } from 'vue'
import { readAlerts, saveAlerts, type AlertTarget, type Subscription } from '~/components/entities/budget'
import { telegramStatus } from '~/components/entities/user'
import { ApiFailure } from '~/composables/api'
import { failureKey } from '~/composables/request'

export function parseThresholds(text: string) {
    const parts = text.trim().split(/\s*,\s*/)
    if (parts.length > 10 || parts.some(part => !/^(?:100|[1-9]\d?)$/.test(part))) return
    const values = parts.map(Number)
    if (values.every((value, i) => value > (values[i - 1] ?? 0))) return values
}

// One instance per keyed project, user and target. Never restore drafts across sessions.
export function useSubscription(target: AlertTarget) {
    const current = shallowRef<Subscription>()
    const linked = ref(false)
    const draft = ref('')
    const busy = ref(false)
    const error = ref('')
    const saved = ref(false)
    let disposed = false
    onScopeDispose(() => {
        disposed = true
        current.value = undefined
        linked.value = false
        draft.value = ''
        error.value = ''
        saved.value = false
    })

    async function run(request: () => Promise<Subscription>, writing: boolean) {
        if (busy.value || disposed) return
        busy.value = true
        saved.value = false
        error.value = ''
        try {
            const result = await request()
            if (disposed) return
            current.value = result
            draft.value = result.thresholds?.join(', ') ?? ''
            saved.value = writing
        } catch (reason) {
            if (disposed) return
            current.value = undefined
            const status = reason instanceof ApiFailure ? reason.status : 0
            error.value = status === 409 ? 'alerts.conflict'
                : writing && (!status || status >= 500) ? 'alerts.unknown' : failureKey(reason)
        } finally {
            busy.value = false
        }
    }

    function load() {
        return run(async () => {
            const [settings, telegram] = await Promise.all([readAlerts(target), telegramStatus()])
            if (!disposed) linked.value = telegram.linked
            return settings
        }, false)
    }

    function save(enabled: boolean) {
        const state = current.value
        if (!state || (enabled ? !linked.value : !state.enabled)) return
        const levels = parseThresholds(draft.value)
        if (enabled && target.kind !== 'schedule' && !levels) return
        return run(() => saveAlerts(target, state.version, enabled, levels), true)
    }

    return { current, draft, busy, error, linked, saved, load, save }
}
