<template>
    <UCard 
        class="RegisterModal"
        :ui="{header: 'RegisterModal__header'}"    
    >
        <template #header>
            <h2 class="text-center">{{ t('register.verify.form.header') }}</h2>
        </template>
        <SendVerify />
        <template #footer>
            <UButton :to="localePath('/login')" variant="link" icon="i-lucide-arrow-left"
                class="w-full justify-center">{{ t('look.backToLogin') }}</UButton>
        </template>
    </UCard>
</template>

<script setup lang="ts">
import { SendVerify } from '~/components/features/register-verify'

const localePath = useLocalePath()
const { t } = useI18n();
</script>
