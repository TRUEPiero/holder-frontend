<template>
  <UApp :locale="locale === 'ru' ? ru : en">
    <!-- Cookie verification may select a different layout on initial navigation. -->
    <ClientOnly>
      <NuxtLayout>
        <NuxtPage/>
      </NuxtLayout>
      <template #fallback><UProgress /></template>
    </ClientOnly>
  </UApp>
</template>

<script setup lang="ts">
import { ru, en } from '@nuxt/ui/locale'
import { useAppearance } from '~/composables/appearance'

const { locale } = useI18n()
const { palette } = useAppearance()
useHead(() => ({ htmlAttrs: { lang: locale.value, 'data-palette': palette.value } }))
</script>
