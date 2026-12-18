<template>
    <ClientOnly><PasswordRecoveryForm /></ClientOnly>
</template>

<script setup lang="ts">
import { PasswordRecoveryForm } from '~/components/features/password-recovery'

definePageMeta({ layout: 'autorisation' })
</script>
