import { effectScope } from 'vue'
import { expect, test, vi } from 'vitest'
import { ApiFailure } from '../app/composables/api'
import { useRequest } from '../app/composables/request'
import { createSignup, guestDestination } from '../app/composables/signup'

test('T06 failure categories, preserved empty result and stale completion', async () => {
    const add = vi.fn()
    vi.stubGlobal('useToast', () => ({ add }))
    vi.stubGlobal('useI18n', () => ({ t: (key: string) => key }))
    const scope = effectScope()
    const request = scope.run(useRequest)
    if (!request) throw new Error('Missing request scope')
    for (const [status, kind] of [[403, 'forbidden'], [422, 'input'], [500, 'service'], [0, 'network']] as const) {
        await request.run(async () => { throw new ApiFailure(status) })
        expect(request.loading.value).toBe(false)
        expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'errors.' + kind }))
    }
    let finish = () => {}
    const first = request.run(async () => 'stale')
    const second = request.run(() => new Promise<void>(resolve => { finish = resolve }))
    expect(await first).toBeUndefined()
    expect(request.loading.value).toBe(true)
    finish()
    await second
    expect(request.loading.value).toBe(false)
    expect(await request.run(async () => [])).toEqual([])
    scope.stop()
})

test('T04/T05 guest navigation depends on the active registration attempt', () => {
    const attempt = createSignup()
    expect(guestDestination('register-verify', false)).toBeUndefined()
    expect(guestDestination('register', false)).toBe('/register/verify')
    attempt.confirm('user@example.invalid', crypto.randomUUID())
    expect(guestDestination('register', !!attempt.current)).toBeUndefined()
    expect(guestDestination('project-list', true)).toBe('/login')
    expect(createSignup().current).toBeUndefined()
    attempt.clear()
    expect(attempt.current).toBeUndefined()
})
