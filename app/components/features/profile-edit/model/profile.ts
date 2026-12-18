import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import { authorize, changePassword, endProfileSession, updateName } from '~/components/entities/user'
import { ApiFailure } from '~/composables/api'
import { failureKey } from '~/composables/request'

export function useProfile(onExit: (confirmed: boolean) => void) {
    const store = useUserStore()
    const fields = reactive({ name: store.user?.name ?? '', password: '', repeat: '' })
    const busy = ref<'name' | 'password' | null>(null)
    const nameError = ref('')
    const passwordError = ref('')
    const saved = ref(false)
    const needsCheck = ref(false)
    const changed = computed(() => fields.name.trim() !== store.user?.name)
    let active = true

    function dispose() {
        active = false
        fields.name = fields.password = fields.repeat = ''
    }
    watch(() => store.user?.id, dispose, { flush: 'sync' })
    onScopeDispose(dispose)
    watch(() => fields.name, () => {
        saved.value = false
        nameError.value = ''
    }, { flush: 'sync' })
    watch(() => [fields.password, fields.repeat], () => {
        passwordError.value = ''
    }, { flush: 'sync' })

    async function reconcile() {
        needsCheck.value = true
        try {
            if (await authorize() && active) {
                needsCheck.value = false
                saved.value = !changed.value
                nameError.value = saved.value ? '' : 'profile.notSaved'
            } else if (!store.authorized) onExit(false)
        } catch {
            if (active) nameError.value = 'profile.check'
        }
    }

    async function saveName() {
        if (!active || busy.value) return
        const name = fields.name.trim()
        if (!needsCheck.value && !name) {
            nameError.value = 'profile.required'
            return
        }
        if (!needsCheck.value && !changed.value) return
        busy.value = 'name'
        nameError.value = ''
        try {
            if (needsCheck.value) return await reconcile()
            await updateName(name)
            if (!active) return
            fields.name = name
            saved.value = true
        } catch (error) {
            if (!active) return
            if (error instanceof ApiFailure && error.status >= 400 && error.status < 500) {
                nameError.value = failureKey(error)
            } else await reconcile()
        } finally {
            busy.value = null
        }
    }

    async function savePassword() {
        if (!active || busy.value) return
        passwordError.value = ''
        if (fields.password.length < 8 || fields.password.length > 256) passwordError.value = 'recovery.invalidPassword'
        else if (fields.password !== fields.repeat) passwordError.value = 'recovery.mismatch'
        if (passwordError.value) return
        busy.value = 'password'
        let confirmed = false
        try {
            await changePassword(fields.password)
            confirmed = true
        } catch (error) {
            if (error instanceof ApiFailure && error.status >= 400 && error.status < 500) {
                if (active) passwordError.value = failureKey(error)
                busy.value = null
                return
            }
        }
        if (!active) return
        await endProfileSession()
        if (!store.authorized) onExit(confirmed)
    }

    return { fields, busy, changed, saved, nameError, passwordError, needsCheck, saveName, savePassword }
}
