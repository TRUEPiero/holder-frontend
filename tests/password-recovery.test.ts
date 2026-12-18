import { afterEach, expect, test, vi } from 'vitest'
import { createClient } from '../app/composables/api'

afterEach(() => vi.unstubAllGlobals())

test('reset endpoints accept the local Eden contract and never refresh on 401', async () => {
    const fetch = vi.fn(async () => Response.json(true))
    vi.stubGlobal('fetch', fetch)
    const { api } = createClient('3000', vi.fn())
    const reset = api.user.password.reset
    const email = 'guest@example.invalid'
    const input = { email, verify_code: '000000', password: crypto.randomUUID() }
    expect((await reset.send.post({ email })).data).toBe(true)
    expect((await reset.check.post(input)).data).toBe(true)
    fetch.mockImplementation(async () => Response.json({ code: 'DENIED', description: '' }, { status: 401 }))
    expect((await reset.send.post({ email })).status).toBe(401)
    expect((await reset.check.post(input)).status).toBe(401)
    expect(fetch).toHaveBeenCalledTimes(4)
})
