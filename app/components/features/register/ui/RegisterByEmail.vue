<template>
    <UForm :schema="schema" :state="state" @submit="submit">
        <UFormField class="RegisterForm__field" :label="t('register.form.name')" name="name">
            <Input v-model="state.name" type="text" :placeholder="t('register.form.enter_name')"/>
        </UFormField>
        <UFormField class="RegisterForm__field" :label="t('register.form.email')" name="email">
            <template #error="{ error }"><span v-if="typeof error === 'string'">{{ t(error) }}</span></template>
            <Input v-model="state.email" type="text" :placeholder="t('register.form.enter_email')" disabled/>
        </UFormField>

        <UFormField class="RegisterForm__field" :label="t('register.form.password')" name="password">
            <template #error="{ error }"><span v-if="typeof error === 'string'">{{ t(error) }}</span></template>
            <InputPassword v-model="state.password" :placeholder="t('register.form.enter_password')"/>
        </UFormField>
        <UFormField class="RegisterForm__field" :label="t('register.form.password_verify')" name="password_verify">
            <InputPassword v-model="password_verify" :placeholder="t('register.form.enter_password_verify')"/>
        </UFormField>
        <div class="RegisterForm__footer">
            <Button :label="t('register.form.submit')" :disabled="!valid || loading" type="submit"/>
        </div>
    </UForm>
</template>

<script setup lang="ts">
import Input from '~/components/shared/ui/input/index.vue'
import Button from '~/components/shared/ui/button/index.vue'
import InputPassword from '~/components/shared/ui/input/password/index.vue'; 

import { register, authorize } from '~/components/entities/user'
import { useForm } from '../lib/form';

const { t } = useI18n();
const { signup } = useNuxtApp().$holder
const localePath = useLocalePath()
const router = useRouter();
const { schema, state } = useForm(signup.current ?? { email: '', verify_code: '' });

const { loading, run, failure } = useRequest()
const password_verify = ref('');

const valid = computed(() => password_verify.value === state.password);

const submit = async () => {
    if (!valid.value || !signup.current || loading.value) return
    const res = await run(() => register(state))
    if (!res) {
        if (failure.value?.code === 'INVALID_CONFIRMATION') {
            signup.clear()
            await router.push(localePath('/register/verify'))
        }
        return
    }
    signup.clear()
    if (await run(authorize)) await router.push(localePath('/project/list'))
}
</script>

<style src="~/assets/css/components/feature/register/register.scss"> </style>
