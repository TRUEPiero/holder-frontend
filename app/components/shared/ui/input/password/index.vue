<template>
    <UInput
        class="Input"
        :ui="{base: 'Input__base'}"
        :type="!hidden ? 'text' : 'password'"
    >
        <template #trailing>
            <button type="button" :aria-label="$t('auth.form.visibility')" :aria-pressed="!hidden"
                @click="hidden = !hidden">
                <UIcon :name="hidden ? 'i-lucide-eye' : 'i-lucide-eye-off'" />
            </button>
        </template>
    </UInput>
</template>

<script lang="ts" setup>
const hidden = ref(true)
</script>

<style src="~/assets/css/components/shared/input/index.scss"></style>
