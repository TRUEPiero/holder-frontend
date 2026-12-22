import { expect, test } from 'vitest'
import { initialLocale, legacyTarget } from '../app/utils/interfaceLocale'

test.each([
    ['ru', '/en/login', 'en', 'ru'],
    ['en', '/', 'ru', 'en'],
    [undefined, '/en/', 'ru', 'en'],
    ['invalid', '/en/project/4', 'ru', 'en'],
    [null, '/login', 'en-GB', 'en'],
    [null, '/', 'ru-RU,en', 'ru'],
    [null, '/', 'fr, ru;q=0.2, EN-us;q=0.8', 'en'],
    ['en_US', '/', 'de, en;q=0', 'ru'],
    [null, '/', 'fr,es', 'ru']
] as const)('locale for %s %s %s', (cookie, path, languages, expected) => {
    expect(initialLocale(cookie, path, languages)).toBe(expected)
})

test('only known English paths have a canonical destination', () => {
    for (const path of ['/', '/login', '/register', '/register/verify', '/project/42',
        '/project/list', '/project/settings/3', '/project/assistant/117', '/user/settings']) {
        expect(legacyTarget('/en' + path)).toBe(path)
        expect(legacyTarget(path)).toBeUndefined()
    }
    expect(legacyTarget('/en/project/4/')).toBe('/project/4')
    expect(legacyTarget('/en')).toBe('/')
    for (const path of ['/en//host', '/english', '/en/api', '/en/unknown', '/en/project/%2F', '/en/../login']) {
        expect(legacyTarget(path)).toBeUndefined()
    }
})
