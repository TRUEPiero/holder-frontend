<template>
    <UForm
        class="RegisterForm"
        :state=state
        :schema="sended ? schema_step2 : schema_step1"
        @submit="submit"
    >
        <p role="status">{{ sended ? t('look.step2', { email: state.email }) : t('look.step1') }}</p>
        <UFormField class="RegisterForm__field" :label="t('register.verify.form.email')" name="email">
            <template #error="{ error }"><span v-if="typeof error === 'string'">{{ t(error) }}</span></template>
            <Input v-model="state.email" :disabled="sended || loading" type="text" :placeholder="t('register.verify.form.enter_email')"/>
        </UFormField>

        <UFormField v-if="sended" class="RegisterForm__field" :label="t('register.verify.form.verify_code')" name="verify_code">
            <template #error="{ error }"><span v-if="typeof error === 'string'">{{ t(error) }}</span></template>
            <Input v-model="state.verify_code" type="text" :placeholder="t('register.verify.form.enter_code')"/>
        </UFormField>

        <div class="RegisterForm__footer">
            <Button :label="t(sended ? 'look.check' : 'look.send')" :disabled="loading" type="submit"/>
        </div>
    </UForm>
</template>

<script setup lang="ts">
import Input from '~/components/shared/ui/input/index.vue'
import Button from '~/components/shared/ui/button/index.vue'
import { sendVerify, checkVerify } from '~/components/entities/user'

import { useForm } from '../lib/form';

const { t } = useI18n();
const router = useRouter();

const { loading, run, failure } = useRequest()
const { signup } = useNuxtApp().$holder
const localePath = useLocalePath()
const sended = ref(false)
const { state, schema_step1, schema_step2 } = useForm()

const submit = async () => {
    if (loading.value) return
    const email = state.email
    if (!sended.value) {
        signup.clear()
        const sent = await run(() => sendVerify(email))
        if (sent) sended.value = true
        return
    }
    const result = await run(() => checkVerify(email, state.verify_code))
    if (!result) {
        if (failure.value?.code === 'INVALID_CONFIRMATION') {
            sended.value = false
            state.verify_code = ''
        }
        return
    }
    signup.confirm(result.data.email, result.data.verifyToken)
    await router.push(localePath('/register'))
}
</script>

<style src="~/assets/css/components/feature/register/register.scss"> </style>
