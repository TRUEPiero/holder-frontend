<template>
    <UCard v-if="!user.authorized" class="AuthModal">
        <h1 class="text-2xl font-bold">{{ t('recovery.title') }}</h1>
        <UForm :state="fields" class="mt-4 space-y-3" :loading-auto="false" novalidate @submit="run(false)">
            <template v-if="!sent">
                <UFormField label="Email" name="email" :error="message('invalidEmail')">
                    <UInput v-model="fields.email" class="w-full" type="email" autocomplete="email" :disabled="busy" />
                </UFormField>
            </template>
            <template v-else>
                <div role="status" class="text-sm">
                    {{ notice ? t('recovery.' + notice, { email: fields.email }) : fields.email }}
                </div>
                <UButton type="button" variant="link" class="px-0" :label="t('recovery.change')" :disabled="busy" @click="edit" />
                <UFormField name="code" :label="t('recovery.code')" :error="message('invalidCode')">
                    <UInput v-model="fields.code" class="w-full" autocomplete="one-time-code" inputmode="numeric" :disabled="busy" />
                </UFormField>
                <UFormField v-for="name in passwords" :key="name" :name="name" :label="t('recovery.' + name)"
                    :error="message(name === 'password' ? 'invalidPassword' : 'mismatch')">
                    <UInput v-model="fields[name]" class="w-full" type="password" autocomplete="new-password" :disabled="busy" />
                </UFormField>
                <UAlert color="warning" variant="soft" :description="t('recovery.warning')" />
            </template>
            <div role="alert" :class="invalidField ? 'sr-only' : 'text-sm text-error'">
                {{ error ? t('recovery.' + error) : '' }}
            </div>
            <div>
                <UButton type="submit" :loading="busy" :label="t(sent ? 'recovery.save' : 'recovery.send')" />
                <UButton v-if="sent" type="button" block variant="link" :disabled="busy" :label="t('recovery.resend')" @click="run(true)" />
                <UButton block variant="link" color="neutral" :to="localePath('/login')" :label="t('recovery.back')" />
            </div>
        </UForm>
    </UCard>
</template>

<script setup lang="ts">
import { useRecovery } from '../model/recovery'

const { t } = useI18n()
const localePath = useLocalePath()
const user = useUserStore()
const toast = useToast()
const router = useRouter()
const { fields, sent, busy, error, notice, clear, submit } = useRecovery()
const passwords = ['password', 'repeat'] as const
const inputs: Record<string, string> = { invalidEmail: 'email', invalidCode: 'code', invalidPassword: 'password', mismatch: 'repeat' }
const invalidField = computed(() => inputs[error.value])
const message = (key: string) => error.value === key ? t('recovery.' + key) : undefined

function focus(name: string) {
    nextTick(() => document.querySelector<HTMLInputElement>(`.AuthModal input[name="${name}"]`)?.focus())
}

function edit() {
    clear()
    focus('email')
}

async function run(resend: boolean) {
    if (await submit(resend)) {
        toast.add({ title: t('recovery.done'), color: 'success' })
        await router.replace(localePath('/login'))
    } else if (invalidField.value) focus(invalidField.value)
    else if (notice.value) focus('code')
}

watch(() => user.authorized, clear, { flush: 'sync' })
onBeforeUnmount(clear)
</script>
