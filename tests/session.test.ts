import { expect, test, vi } from 'vitest'
import { ApiFailure, createClient } from '../app/composables/api'
import { failureKey } from '../app/composables/request'
import { AuthByEmail } from '../app/components/entities/user/api/Login'

const origin = 'https://api.example.invalid'
const denied = () => Response.json({ code: 'UNAUTHORIZED' }, { status: 401 })

test.each(['USER_NOT_FOUND', 'PASSWORD_NOT_VALID', 'NOT_FOUND'])('login handles %s without disclosing accounts', async code => {
    const { api } = createClient(origin, vi.fn())
    vi.stubGlobal('useApi', () => api)
    vi.stubGlobal('ApiFailure', ApiFailure)
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
        expect(init.signal).toBeTruthy()
        return Response.json({ code }, { status: 404 })
    })
    try {
        const key = await AuthByEmail('test@example.invalid', 'synthetic').catch(failureKey)
        expect(key).toBe(code === 'NOT_FOUND' ? 'errors.missing' : 'errors.credentials')
    } finally {
        vi.unstubAllGlobals()
    }
})

test('T07 port-only local configuration uses localhost for both requests', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
        calls.push(url)
        return denied()
    })
    await createClient('3000', vi.fn()).api.user.me.get()
    expect(calls).toEqual(['http://localhost:3000/user/me', 'http://localhost:3000/auth/refresh'])
})

test('T07 two requests share refresh and preserve credentials', async () => {
    let updated = false
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
        expect(init.credentials).toBe('include')
        expect(url.startsWith(origin)).toBe(true)
        if (url.endsWith('/auth/refresh')) {
            updated = true
            return Response.json(true)
        }
        return updated ? Response.json({ data: {} }) : denied()
    })
    vi.stubGlobal('fetch', fetcher)
    const { api } = createClient(origin, vi.fn())
    const responses = await Promise.all([api.user.me.get(), api.user.me.get()])
    expect(responses.map(r => r.status)).toEqual([200, 200])
    expect(fetcher).toHaveBeenCalledTimes(5)
})

test('T07 login stays local, failed refresh expires once', async () => {
    const expire = vi.fn()
    const fetcher = vi.fn(denied)
    vi.stubGlobal('fetch', fetcher)
    const { api } = createClient(origin, expire)
    await api.auth.login.post({ email: 'test@example.invalid', password: 'synthetic' })
    expect(fetcher).toHaveBeenCalledTimes(1)
    await api.user.me.get()
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(expire).toHaveBeenCalledTimes(1)
})

test('T07 logout invalidates pending requests', async () => {
    const expire = vi.fn()
    const { api, reset } = createClient(origin, expire)
    const fetcher = vi.fn(async (url: string) => {
        if (url.endsWith('/auth/refresh')) reset()
        return denied()
    })
    vi.stubGlobal('fetch', fetcher)
    await expect(api.user.me.get()).rejects.toMatchObject({ code: 'STALE' })
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(expire).not.toHaveBeenCalled()
})

test('T07 transport failure does not invalidate the user', async () => {
    const expire = vi.fn()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(denied()).mockRejectedValue(new Error()))
    const { api } = createClient(origin, expire)
    await expect(api.user.me.get()).rejects.toMatchObject({ code: 'NETWORK' })
    expect(expire).not.toHaveBeenCalled()
})
