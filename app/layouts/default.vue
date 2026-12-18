<template>
    <UMain v-if="profileUnavailable" class="DefaultLayout items-center justify-center gap-4">
        <p role="alert">{{ t('profile.unavailable') }}</p>
        <UButton :label="t('profile.retry')" @click="retry" />
    </UMain>
    <UMain v-else-if="user.user" :key="user.user.id" class="DefaultLayout">
        <AppHeader />
        <div class="ProjectContainer WorkspaceWidth">
            <slot />
        </div>
    </UMain>
</template>

<script setup lang="ts">
import { AppHeader } from '~/components/widgets/app-header'
const user = useUserStore()
const { t } = useI18n()
const profileUnavailable = useState('profileUnavailable', () => false)
const retry = () => window.location.reload()
</script>

<style src="~/assets/css/layouts/default.scss"></style>
