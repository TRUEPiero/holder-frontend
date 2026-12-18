<template>
    <UMain v-if="user.user" :key="user.user.id" class="DefaultLayout">
        <Sidebar />
        <div class="ProjectContainer rounded-xl ring ring-default bg-default">
            <LanguageSwitch class="self-end lg:hidden" />
            <slot />
        </div>
    </UMain>
</template>

<script setup lang="ts">
import { Sidebar } from '~/components/widgets/sidebar'
import { LanguageSwitch } from '~/components/features/language-switch'
const user = useUserStore()
</script>

<style src="~/assets/css/layouts/default.scss"></style>
