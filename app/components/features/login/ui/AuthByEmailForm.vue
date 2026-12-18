<template>
    <UForm
        class="AuthForm"
        :state="state"
        :schema="schema"
        @submit="submit"
    >
        <UFormField class="AuthForm__field" :label="t('auth.form.login')" name="login">
            <template #error="{ error }"><span v-if="typeof error === 'string'">{{ t(error) }}</span></template>
            <Input v-model="state.login" type="text" :placeholder="t('auth.form.enter_login')"/>
        </UFormField>
        <UFormField class="AuthForm__field" :label="t('auth.form.password')" name="password">
            <template #error="{ error }"><span v-if="typeof error === 'string'">{{ t(error) }}</span></template>
            <InputPassword v-model="state.password" :placeholder="t('auth.form.enter_pass')"/>
        </UFormField>
        <div class="AuthForm__footer">
            <Button :label="t('auth.form.submit')" :disabled="loading" type="submit"/>
            <UButton block variant="link" :to="localePath('/password/reset')" :label="t('recovery.forgot')" />
            <Button :label="t('auth.form.to_register')" variant="link" @click="toRegister"/>
        </div>
    </UForm>
</template>

<script lang="ts" setup>
    import Button from '~/components/shared/ui/button/index.vue'
    import Input from '~/components/shared/ui/input/index.vue'
    import InputPassword from '~/components/shared/ui/input/password/index.vue'

    import { AuthByEmail, authorize } from '~/components/entities/user'
    import { useForm } from '../lib/form';

    const localePath = useLocalePath()
    const router = useRouter();
    const { t } = useI18n();

    const { schema, state } = useForm();

    const { loading, run } = useRequest()

    const toRegister = () => {
        router.push(localePath('/register/verify'))
    }

    const submit = async () => {
        if (loading.value) return
        const res = await run(() => AuthByEmail(state.login, state.password))
        if (res && await run(authorize)) await router.push(localePath('/project/list'))
    }
</script>

<style src="~/assets/css/components/feature/login/auth.scss"></style>

