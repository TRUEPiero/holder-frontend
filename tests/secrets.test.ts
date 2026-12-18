import { mount, flushPromises } from '@vue/test-utils'
import { computed, reactive, ref } from 'vue'
import { useRequest } from '../app/composables/request'
import { createSignup } from '../app/composables/signup'
import { expect, test, vi } from 'vitest'
import Login from '../app/components/features/login/ui/AuthByEmailForm.vue'
import Register from '../app/components/features/register/ui/RegisterByEmail.vue'
import Verify from '../app/components/features/register-verify/ui/SendVerify.vue'

const request = vi.hoisted(() => vi.fn())
vi.mock('~/components/entities/user/api/Login', () => ({ AuthByEmail: request }))
vi.mock('~/components/entities/user/api/register', () => ({ register: request }))
vi.mock('~/components/entities/user/api/sendVerify', () => ({ sendVerify: request }))
vi.mock('~/components/entities/user/api/checkVerify', () => ({ checkVerify: request }))
vi.mock('~/components/entities/user/lib/authorize', () => ({ authorize: async () => true }))

const field = {
    props: ['modelValue'],
    template: '<input @input="$emit(\'update:modelValue\', $event.target.value)">'
}

test.each([true, false])('T19 forms keep secrets out of console, success=%s', async success => {
    const secret = crypto.randomUUID()
    const email = 'synthetic@example.invalid'
    const push = vi.fn()
    const signup = createSignup()
    const globals = {
        ref, computed, reactive, useUserStore: () => ({}), useRouter: () => ({ push }),
        useRequest, useLocalePath: () => (path: string) => path,
        useToast: () => ({ add: vi.fn() }), useNuxtApp: () => ({ $holder: { signup } }),
        useI18n: () => ({ t: (key: string) => key })
    }
    for (const [name, value] of Object.entries(globals)) vi.stubGlobal(name, value)
    // Count disclosures without a mock console retaining the arguments.
    let disclosures = 0
    const intercept = (...args: unknown[]) => {
        if (args.some(value => String(value).includes(secret))) disclosures++
    }
    vi.stubGlobal('console', Object.assign(Object.create(console), {
        log: intercept, debug: intercept, info: intercept, warn: intercept, error: intercept
    }))
    const slot = { template: '<div><slot /></div>' }
    for (const form of [Login, Register, Verify]) {
        if (form === Register) signup.confirm(email, secret)
        request.mockReset().mockResolvedValue(success ? { data: { email, verifyToken: secret } } : false)
        push.mockClear()
        const wrapper = mount(form, { global: { stubs: {
            UForm: { template: '<form><slot /></form>' }, UFormField: slot, Button: true, UCheckbox: true,
            Input: field, InputPassword: field
        } } })
        const submit = async () => {
            await wrapper.get('form').trigger('submit')
            await flushPromises()
        }
        if (form === Verify) {
            request.mockResolvedValueOnce(true)
            await wrapper.get('input').setValue(email)
            await submit()
        }
        for (const input of wrapper.findAll('input')) await input.setValue(secret)
        await submit()
        expect(request).toHaveBeenCalledTimes(form === Verify ? 2 : 1)
        expect(push).toHaveBeenCalledTimes(success ? 1 : 0)
        if (success && form === Verify) expect(push).toHaveBeenCalledWith('/register')
        wrapper.unmount()
    }
    expect(disclosures).toBe(0)
})
