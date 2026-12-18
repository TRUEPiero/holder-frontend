<template>
    <RegisterForm />
</template>

<script lang="ts" setup>
    import { VerifyForm as RegisterForm } from '~/components/widgets/register'
    
    definePageMeta({
        layout: 'autorisation'
    })
</script>
