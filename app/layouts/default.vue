<template>
    <UMain v-if="user.user" :key="user.user.id" class="DefaultLayout">
        <AppHeader />
        <div class="ProjectContainer WorkspaceWidth">
            <slot />
        </div>
    </UMain>
</template>

<script setup lang="ts">
import { AppHeader } from '~/components/widgets/app-header'
const user = useUserStore()
</script>

<style src="~/assets/css/layouts/default.scss"></style>
