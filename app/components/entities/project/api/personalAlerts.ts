import { ApiFailure, useApi } from '~/composables/api'

export type Channel = 'daily' | 'posted'
export type AlertSettings = {
    enabled: boolean
    telegramLinked: boolean
    version: number
    localTime: string
    zone: string
}

export function validMorning(localTime: string, zone: string) {
    if (!/^(0\d|1[01]):[0-5]\d$/.test(localTime) || !zone || zone.length > 80 || /^[+-]/.test(zone)) return false
    try {
        new Intl.DateTimeFormat('en', { timeZone: zone })
        return true
    } catch {
        return false
    }
}

export async function personalAlerts(pid: number, channel: Channel, change?: AlertSettings): Promise<AlertSettings> {
    const project = useApi().project({ pid })
    if (channel === 'daily') {
        const route = project['daily-summary']
        if (change?.enabled && !validMorning(change.localTime, change.zone)) throw new ApiFailure(422)
        const { data, error } = change ? await route.put(change.enabled
            ? { version: change.version, enabled: true, localTime: change.localTime, zone: change.zone }
            : { version: change.version, enabled: false }) : await route.get()
        if (error) throw new ApiFailure(error.status, error.value.code)
        return data.data
    }
    const route = project['operation-notifications']
    const { data, error } = change ? await route.put({
        version: change.version,
        subscriptions: change.enabled ? [{ channel: 'telegram', event: 'posted' }] : []
    }) : await route.get()
    if (error) throw new ApiFailure(error.status, error.value.code)
    const result = data.data
    if (!result.channels.includes('telegram') || !result.supportedEvents.includes('posted')) throw new ApiFailure(404)
    return {
        version: result.version, telegramLinked: result.telegramLinked,
        enabled: result.subscriptions.some(item => item.event === 'posted' && item.channel === 'telegram'),
        localTime: '', zone: ''
    }
}
