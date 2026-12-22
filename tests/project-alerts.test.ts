import { expect, test, vi } from 'vitest'
import { createClient } from '../app/composables/api'
import { personalAlerts, validMorning } from '../app/components/entities/project/api/personalAlerts'

const settings = { enabled: true, telegramLinked: true, version: 3, localTime: '08:30', zone: 'Europe/Berlin' }

test('morning uses local wall time and an IANA zone, without a fixed offset', () => {
    for (const time of ['00:00', '02:30', '11:59']) expect(validMorning(time, settings.zone)).toBe(true)
    for (const time of ['12:00', '11:60', '9:15']) expect(validMorning(time, settings.zone)).toBe(false)
    expect(validMorning('08:15', 'Mars/Base')).toBe(false)
})

test('personal settings are scoped by project and send only allowed fields', async () => {
    const calls: unknown[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        const path = new URL(url).pathname
        const body = JSON.parse(String(init.body))
        calls.push([path, body])
        return Response.json({ data: path.endsWith('daily-summary') ? { ...settings, ...body } : {
            ...body, telegramLinked: true, channels: ['telegram'], supportedEvents: ['posted']
        } })
    })
    vi.stubGlobal('useNuxtApp', () => ({ $holder: client }))
    const client = createClient('https://api.example.invalid', vi.fn())
    await personalAlerts(2, 'daily', settings)
    await personalAlerts(2, 'daily', { ...settings, enabled: false })
    expect((await personalAlerts(3, 'posted', settings)).enabled).toBe(true)
    expect((await personalAlerts(3, 'posted', { ...settings, enabled: false })).enabled).toBe(false)
    expect(calls).toEqual([
        ['/project/2/daily-summary', { version: 3, enabled: true, zone: settings.zone, localTime: '08:30' }],
        ['/project/2/daily-summary', { version: 3, enabled: false }],
        ['/project/3/operation-notifications', { version: 3, subscriptions: [{ channel: 'telegram', event: 'posted' }] }],
        ['/project/3/operation-notifications', { version: 3, subscriptions: [] }]
    ])
})

test('a stale version does not trigger a second write', async () => {
    const fetcher = vi.fn(async () => Response.json({ code: 'VERSION_CONFLICT' }, { status: 409 }))
    vi.stubGlobal('fetch', fetcher)
    const client = createClient('https://api.example.invalid', vi.fn())
    vi.stubGlobal('useNuxtApp', () => ({ $holder: client }))
    await expect(personalAlerts(2, 'posted', settings)).rejects.toMatchObject({ status: 409 })
    expect(fetcher).toHaveBeenCalledTimes(1)
})
