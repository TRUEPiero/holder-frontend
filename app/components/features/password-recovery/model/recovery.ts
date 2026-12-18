import { reactive, ref } from 'vue'
import { ApiFailure } from '~/composables/api'
import { requestReset, confirmReset } from '~/components/entities/user'

const empty = () => ({ email: '', code: '', password: '', repeat: '' })

export function useRecovery() {
    const fields = reactive(empty())
    const sent = ref(false)
    const busy = ref(false)
    const error = ref('')
    const notice = ref('')
    let generation = 0

    function clear() {
        generation++
        Object.assign(fields, empty())
        sent.value = busy.value = false
        error.value = notice.value = ''
    }

    async function submit(resend = false) {
        if (busy.value) return
        const checking = sent.value && !resend
        const email = fields.email.trim()
        error.value = notice.value = ''
        if (!checking && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
            error.value = 'invalidEmail'
            return
        }
        if (checking) {
            if (!fields.code.trim() || fields.code.length > 64) error.value = 'invalidCode'
            else if (fields.password.length < 8 || fields.password.length > 256) error.value = 'invalidPassword'
            else if (fields.password !== fields.repeat) error.value = 'mismatch'
            if (error.value) return
        }
        const current = generation
        busy.value = true
        try {
            if (checking) {
                await confirmReset({ email, verify_code: fields.code.trim(), password: fields.password })
                if (current !== generation) return
                clear()
                return true
            }
            await requestReset(email)
            if (current !== generation) return
            fields.email = email
            fields.code = ''
            sent.value = true
            notice.value = resend ? 'resent' : 'sent'
        } catch (reason) {
            if (current !== generation) return
            const status = reason instanceof ApiFailure ? reason.status : 0
            if (status === 429) error.value = 'limit'
            else if (checking && [400, 404, 422].includes(status)) error.value = 'invalidCode'
            else error.value = checking ? 'unknown' : 'failed'
        } finally {
            if (current === generation) busy.value = false
        }
    }

    return { fields, sent, busy, error, notice, clear, submit }
}
