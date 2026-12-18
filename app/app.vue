<template>
  <UApp>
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
const { locale } = useI18n()
useHead(() => ({ htmlAttrs: { lang: locale.value } }))
</script>
