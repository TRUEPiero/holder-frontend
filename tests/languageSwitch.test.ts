import { flushPromises, mount } from '@vue/test-utils'
import { reactive, ref, type Ref } from 'vue'
import { expect, test, vi } from 'vitest'
import { LanguageSwitch } from '../app/components/features/language-switch'
import Verify from '../app/components/features/register-verify/ui/SendVerify.vue'
import { createSignup } from '../app/composables/signup'
import { useRequest } from '../app/composables/request'
import type { InterfaceLocale } from '../app/utils/interfaceLocale'

type Language = {
    select: (code: InterfaceLocale) => Promise<void>
    busy: Ref<boolean>
    failed: Ref<boolean>
}

const send = vi.hoisted(() => vi.fn())
vi.mock('~/components/entities/user/api/sendVerify', () => ({ sendVerify: send }))

test('switch serializes attempts and keeps current language on a missing dictionary', async () => {
    let setup: () => Promise<{ provide: { language: Language } }>
    vi.stubGlobal('defineNuxtPlugin', (plugin: { setup: typeof setup }) => {
        setup = plugin.setup
        return plugin
    })
    await import('../app/plugins/language')
    const locale = ref('ru')
    const setLocale = vi.fn(async (value: string) => { locale.value = value })
    const messages = new Set(['ru'])
    const loadLocaleMessages = vi.fn(async () => {})
    const i18n = { locale, setLocale, loadLocaleMessages, te: (_: string, value: string) => messages.has(value) }
    vi.stubGlobal('useNuxtApp', () => ({ $i18n: i18n }))
    vi.stubGlobal('useRequestURL', () => new URL('http://localhost/login'))
    vi.stubGlobal('useCookie', () => ref('ru'))
    vi.stubGlobal('useState', () => ref('ru'))
    vi.stubGlobal('ref', ref)
    const { language } = (await setup()).provide
    vi.stubGlobal('useNuxtApp', () => ({ $language: language }))
    vi.stubGlobal('useI18n', () => ({ locale, t: (key: string) => key }))
    const wrapper = mount(LanguageSwitch)
    const en = wrapper.get('[lang=en]')
    await Promise.all([en.trigger('click'), en.trigger('click')])
    await flushPromises()
    expect(loadLocaleMessages).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[role=alert]').text()).toBe('language.error')
    expect(locale.value).toBe('ru')
    messages.add('en')
    await en.trigger('click')
    await flushPromises()
    expect(setLocale).toHaveBeenCalledTimes(1)
    expect(en.attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[role=alert]').exists()).toBe(false)
    wrapper.unmount()
})

test('changing language preserves the verification step without another send', async () => {
    const locale = ref('ru')
    const signup = createSignup()
    const globals = {
        ref, reactive, useRequest, useLocalePath: () => (path: string) => path,
        useRouter: () => ({ push: vi.fn() }), useToast: () => ({ add: vi.fn() }),
        useNuxtApp: () => ({ $holder: { signup } }),
        useI18n: () => ({ t: (key: string) => locale.value + key })
    }
    for (const [name, value] of Object.entries(globals)) vi.stubGlobal(name, value)
    send.mockResolvedValueOnce(true)
    const wrapper = mount(Verify, { global: { stubs: {
        UForm: { template: '<form><slot /></form>' },
        UFormField: { props: ['label'], template: '<label>{{ label }}<slot /></label>' },
        Input: { props: ['modelValue'], template: `<input :value="modelValue" @input="$emit('update:modelValue', $event.target.value)">` },
        Button: true
    } } })
    await wrapper.get('input').setValue('test@example.invalid')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    const code = wrapper.findAll('input')[1]
    if (!code) throw new Error('Verification field missing')
    await code.setValue('0123')
    locale.value = 'en'
    await flushPromises()
    expect(wrapper.text()).toContain('enregister.verify.form.verify_code')
    expect(wrapper.findAll('input')[1]?.element.value).toBe('0123')
    expect(send).toHaveBeenCalledTimes(1)
    wrapper.unmount()
})

test('both locales render the project summary before any asynchronous locale load', async () => {
    vi.stubGlobal('defineI18nConfig', (factory: unknown) => factory)
    const { default: config } = await import('../i18n/i18n.config')
    const { createI18n } = await import('vue-i18n')
    const options = await config()
    const { global } = createI18n({ ...options, legacy: false, fallbackLocale: false })
    for (const locale of ['ru', 'en'] as const) {
        global.locale.value = locale
        for (const key of ['summary.title', 'look.filters', 'summary.balance', 'summary.all']) {
            expect(global.te(key, locale)).toBe(true)
            expect(global.t(key)).not.toBe(key)
        }
    }
})
