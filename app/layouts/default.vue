<template>
    <UMain v-if="user.user" :key="user.user.id" class="DefaultLayout">
        <Sidebar />
        <div class="ProjectContainer rounded-xl ring ring-default bg-default">
            <slot />
        </div>
    </UMain>
</template>

<script setup lang="ts">
import { Sidebar } from '~/components/widgets/sidebar'
const user = useUserStore()
</script>

<style src="~/assets/css/layouts/default.scss"></style>
