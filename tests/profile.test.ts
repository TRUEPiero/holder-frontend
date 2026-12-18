import { createPinia, setActivePinia } from 'pinia'
import { effectScope } from 'vue'
import { useProfile } from '../app/components/features/profile-edit/model/profile'
import { authorize } from '../app/components/entities/user'
import { ApiFailure } from '../app/composables/api'
import { beforeEach, expect, test, vi } from 'vitest'
import { createClient } from '../app/composables/api'
import { useUserStore } from '../app/stores/user'
import { useProjectStore } from '../app/stores/project'
import { updateName, changePassword } from '../app/components/entities/user'

const account = { id: 8, name: 'Old', email: 'profile@example.invalid', status: 'active' }
const response = (name: string) => Response.json({ data: { ...account, name } })
beforeEach(() => {
    setActivePinia(createPinia())
    useUserStore().authorize(account)
    const holder = createClient('3000', vi.fn())
    vi.stubGlobal('useNuxtApp', () => ({ $holder: { ...holder, signup: { clear: vi.fn() } } }))
    vi.stubGlobal('useUserStore', useUserStore)
    vi.stubGlobal('ApiFailure', ApiFailure)
    vi.stubGlobal('useApi', () => holder.api)
})

test('Eden sends one attribute per PATCH and preserves the project', async () => {
    const keys: string[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        expect(new URL(url).pathname).toMatch(/^\/user\/?$/)
        expect(init.method).toBe('PATCH')
        keys.push(Object.keys(JSON.parse(String(init.body))).join())
        return response('New Name')
    })
    useProjectStore().enter(9)
    await updateName('New Name')
    expect(useProjectStore().id).toBe(9)
    expect(useUserStore().initials()).toBe('NN')
    await changePassword(crypto.randomUUID())
    expect(keys).toEqual(['name', 'password'])
})

test('invalid name leaves confirmed name intact', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ code: 'INVALID', description: '' }, { status: 422 }))
    await expect(updateName('Bad')).rejects.toMatchObject({ status: 422 })
    expect(useUserStore().user?.name).toBe('Old')
})

function setup() {
    const exit = vi.fn()
    const scope = effectScope()
    const form = scope.run(() => useProfile(exit))
    if (!form) throw Error('missing form')
    return { form, exit, scope }
}

test('a late GET cannot overwrite a confirmed name', async () => {
    let finish = () => {}
    vi.stubGlobal('fetch', vi.fn().mockImplementationOnce(() => new Promise(resolve => {
        finish = () => resolve(response('Old'))
    })).mockResolvedValueOnce(response('Fresh')))
    const pending = authorize()
    await updateName('Fresh')
    finish()
    await pending
    expect(useUserStore().user?.name).toBe('Fresh')
})

test('empty, unchanged, double submit and uncertain name', async () => {
    const { form } = setup()
    const fetch = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValueOnce(response('Fresh'))
    vi.stubGlobal('fetch', fetch)
    await form.saveName()
    form.fields.name = ' '
    await form.saveName()
    expect(fetch).not.toHaveBeenCalled()
    form.fields.name = 'Fresh'
    await Promise.all([form.saveName(), form.saveName(), form.savePassword()])
    expect(fetch.mock.calls.map(call => call[1].method)).toEqual(['PATCH', 'GET'])
    expect(form.saved.value).toBe(true)
})

test.each([true, false])('password change clears session even when logout fails, confirmed=%s', async confirmed => {
    const { form, exit } = setup()
    const fetch = vi.fn().mockRejectedValue(new Error())
    if (confirmed) fetch.mockResolvedValueOnce(response('Old'))
    vi.stubGlobal('fetch', fetch)
    useProjectStore().enter(3)
    await form.savePassword()
    form.fields.password = crypto.randomUUID()
    await form.savePassword()
    expect(fetch).not.toHaveBeenCalled()
    form.fields.repeat = form.fields.password
    await Promise.all([form.savePassword(), form.savePassword()])
    expect(exit).toHaveBeenCalledWith(confirmed)
    expect(useUserStore().user).toBeNull()
    expect(useProjectStore().id).toBeNull()
    expect(form.fields.password).toBe('')
    expect(fetch).toHaveBeenCalledTimes(2)
})

test('a stale response cannot change another account', async () => {
    const { form, exit } = setup()
    vi.stubGlobal('fetch', async () => response('Fresh'))
    form.fields.name = 'Fresh'
    form.fields.password = crypto.randomUUID()
    const pending = form.saveName()
    useUserStore().authorize({ ...account, id: 9 })
    await pending
    expect(useUserStore().user?.id).toBe(9)
    expect(form.fields.password).toBe('')
    expect(exit).not.toHaveBeenCalled()
})

test('null me clears profile and project', async () => {
    useProjectStore().enter(4)
    vi.stubGlobal('fetch', async () => Response.json({ data: null }))
    expect(await authorize()).toBe(false)
    expect(useProjectStore().id).toBeNull()
    expect(useUserStore().user).toBeNull()
})

test('failed reconciliation blocks another PATCH until a fresh GET', async () => {
    const { form } = setup()
    const fetch = vi.fn().mockRejectedValueOnce(new Error()).mockRejectedValueOnce(new Error())
        .mockResolvedValueOnce(response('Old'))
    vi.stubGlobal('fetch', fetch)
    form.fields.name = 'Edited'
    await form.saveName()
    expect(form.needsCheck.value).toBe(true)
    await form.saveName()
    expect(form.needsCheck.value).toBe(false)
    expect(fetch.mock.calls.map(call => call[1].method)).toEqual(['PATCH', 'GET', 'GET'])
})

test('rejected password stays out of logs, browser storage and Pinia and is cleared on leave', async () => {
    const { form, scope, exit } = setup()
    const secret = crypto.randomUUID()
    let leaked = false
    const scan = (...args: unknown[]) => { leaked ||= args.some(arg => String(arg).includes(secret)) }
    const spies = (['log', 'info', 'debug', 'warn', 'error'] as const).map(key => vi.spyOn(console, key).mockImplementation(scan))
    try {
        vi.stubGlobal('fetch', async () => Response.json({ code: 'DENIED', description: '' }, { status: 403 }))
        form.fields.password = form.fields.repeat = secret
        await form.savePassword()
        expect(form.passwordError.value).toBe('errors.forbidden')
        expect(exit).not.toHaveBeenCalled()
        scan(location.href, document.cookie, JSON.stringify(localStorage), JSON.stringify(sessionStorage),
            JSON.stringify(useUserStore().$state), JSON.stringify(useProjectStore().$state))
        expect(leaked).toBe(false)
        scope.stop()
        expect(form.fields.password === '' && form.fields.repeat === '').toBe(true)
    } finally {
        spies.forEach(spy => spy.mockRestore())
    }
})
