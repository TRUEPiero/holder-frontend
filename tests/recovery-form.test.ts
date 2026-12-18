import { expect, test, vi } from 'vitest'
import { useRecovery } from '../app/components/features/password-recovery/model/recovery'
import { ApiFailure } from '../app/composables/api'
import { guestDestination } from '../app/composables/signup'
import { legacyTarget } from '../app/utils/interfaceLocale'
import { requestReset, confirmReset } from '~/components/entities/user'

vi.mock('~/components/entities/user', () => ({ requestReset: vi.fn(), confirmReset: vi.fn() }))

test('direct and legacy recovery URLs work independently of signup', () => {
    expect(legacyTarget('/en/password/reset')).toBe('/password/reset')
    for (const confirmed of [false, true]) expect(guestDestination('password-reset', confirmed)).toBeUndefined()
})

test('guest recovery validates, serializes and clears the draft', async () => {
    const form = useRecovery()
    await form.submit()
    expect(requestReset).not.toHaveBeenCalled()
    form.fields.email = 'guest@example.invalid'
    await Promise.all([form.submit(), form.submit()])
    expect(requestReset).toHaveBeenCalledTimes(1)
    expect(form.sent.value).toBe(true)
    await form.submit()
    expect(form.error.value).toBe('invalidCode')
    form.fields.code = '000000'
    await form.submit(true)
    expect(form.fields.code).toBe('')
    form.fields.code = '000000'
    form.fields.password = crypto.randomUUID()
    await form.submit()
    expect(form.error.value).toBe('mismatch')
    form.fields.repeat = form.fields.password
    vi.mocked(confirmReset).mockRejectedValueOnce(new ApiFailure(422)).mockRejectedValueOnce(new Error())
    await form.submit()
    expect(form.error.value).toBe('invalidCode')
    await form.submit()
    expect(form.error.value).toBe('unknown')
    expect(await form.submit()).toBe(true)
    expect(confirmReset).toHaveBeenCalledTimes(3)
    expect(Object.values(form.fields).every(value => !value)).toBe(true)
})

test('changing account or leaving invalidates pending requests', async () => {
    const form = useRecovery()
    form.fields.email = 'guest@example.invalid'
    vi.mocked(requestReset).mockRejectedValueOnce(new ApiFailure(429))
    await form.submit()
    expect(form.error.value).toBe('limit')
    const pending = form.submit()
    form.clear()
    await pending
    expect(form.sent.value).toBe(false)
    expect(form.fields.email).toBe('')
})

test('uncertain confirmation stays private and cannot replay on late completion', async () => {
    const form = useRecovery()
    form.fields.email = 'guest@example.invalid'
    await form.submit()
    const secret = crypto.randomUUID()
    Object.assign(form.fields, { code: '000000', password: secret, repeat: secret })
    let leaked = false
    const inspect = (...args: unknown[]) => { leaked ||= args.some(arg => String(arg).includes(secret)) }
    const spies = (['log', 'error', 'warn', 'debug', 'info'] as const).map(key => vi.spyOn(console, key).mockImplementation(inspect))
    try {
        vi.mocked(confirmReset).mockRejectedValueOnce(new ApiFailure(0, 'NETWORK'))
        await form.submit()
        expect(form.error.value).toBe('unknown')
        const late = form.submit()
        form.clear()
        expect(await late).toBeUndefined()
        inspect(location.href, document.cookie, JSON.stringify(localStorage), JSON.stringify(sessionStorage))
        expect(leaked).toBe(false)
    } finally {
        spies.forEach(spy => spy.mockRestore())
    }
})
