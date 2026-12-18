<template>
    <UHeader>
        <template #right><LanguageSwitch /></template>
    </UHeader>
    <UMain class="AuthLayout">
        <slot/>
    </UMain>
</template>

<script setup lang="ts">
import { LanguageSwitch } from '~/components/features/language-switch'
</script>

<style src="~/assets/css/layouts/authorisation.scss"></style>
