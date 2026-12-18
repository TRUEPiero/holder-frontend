<template>
    <div class="GuestLayout">
        <header class="GuestHeader">
            <Brand />
            <InterfaceSettings />
        </header>
        <UMain class="AuthLayout"><slot /></UMain>
    </div>
</template>

<script setup lang="ts">
import Brand from '~/components/shared/ui/Brand.vue'
import { InterfaceSettings } from '~/components/widgets/interface-settings'
</script>

<style src="~/assets/css/layouts/authorisation.scss"></style>
