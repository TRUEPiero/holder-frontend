import { expect, test } from 'vitest'
import { changedFields } from '../app/components/entities/setting/api/project'
import { formatCurrency } from '../app/utils/formatCurrency'
import ru from '../i18n/locales/ru.json'
import en from '../i18n/locales/en.json'

test('T11 preserve zero and false and omit disabled settings', () => {
    const base = { groupId: 1, title: '', code: '', values: null, description: '', isRequired: false, isDisabled: false }
    const fields = [
        { ...base, id: 1, type: 'number', value: 1 },
        { ...base, id: 2, type: 'boolean', value: true },
        { ...base, id: 3, type: 'number', value: 5, isDisabled: true }
    ]
    const draft = fields.map(field => ({ ...field, value: field.type === 'number' ? 0 : false }))
    expect(changedFields(fields, draft)).toEqual([{ id: 1, value: 0 }, { id: 2, value: false }])
    expect(changedFields(fields, fields)).toEqual([])
})

test('T16 both locales cover the same labels and preserve exact rubles', () => {
    function keys(value: object): string[] {
        return Object.entries(value).flatMap(([key, child]) => typeof child === 'string'
            ? [key] : keys(child).map(name => key + '.' + name)).sort()
    }
    expect(keys(ru)).toEqual(keys(en))
    for (const locale of ['ru', 'en']) {
        expect(formatCurrency('9007199254740993.01', locale).replace(/\D/g, '')).toBe('900719925474099301')
    }
})
