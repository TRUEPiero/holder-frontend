<template>
    <UCard
        class="RegisterModal"
        :ui="{header: 'RegisterModal__header'}"
    > 
        <template #header>
            <h2 class="text-center">{{ t('register.form.header') }}</h2>
            <p>{{ t('look.step3') }}</p>
        </template>

        <RegisterByEmail />
        <template #footer>
            <UButton :to="localePath('/login')" variant="link" icon="i-lucide-arrow-left"
                class="w-full justify-center">{{ t('look.backToLogin') }}</UButton>
        </template>
    </UCard>
</template>

<script setup lang="ts">
import { RegisterByEmail } from '~/components/features/register'

const localePath = useLocalePath()
const { t } = useI18n();
</script>
