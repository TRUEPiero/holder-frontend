<template>
    <UCard 
        class="AuthModal"
        :ui="{header: 'AuthModal__header'}"    
    >
        <template #header>
            <h2 class="text-center">{{ t('look.login') }}</h2>
            <p>{{ t('look.welcome') }}</p>
        </template>
        <AuthByEmailForm />
    </UCard>
</template>

<script lang="ts" setup>
    import { AuthByEmailForm } from '~/components/features/login'

    const { t } = useI18n();
</script>
