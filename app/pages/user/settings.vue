<template>
    <ProfileEdit />
    <TelegramSettings />
    <AssistantProfile v-if="user.user" :key="user.user.id" />
</template>

<script setup lang="ts">
import { AssistantProfile } from '~/components/features/assistant'
import { ProfileEdit } from '~/components/features/profile-edit'
import { TelegramSettings } from '~/components/features/telegram'
const user = useUserStore()
</script>
