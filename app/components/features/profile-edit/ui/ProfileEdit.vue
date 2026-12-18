<script setup lang="ts">
import { useProfile } from '../model/profile'

const user = useUserStore()
const { t } = useI18n()
const router = useRouter()
const localePath = useLocalePath()
const toast = useToast()
const { fields, busy, changed, saved, nameError, passwordError, needsCheck, saveName, savePassword } =
    useProfile(confirmed => {
        toast.add({
            title: t(confirmed ? 'recovery.done' : 'profile.signIn'),
            color: confirmed ? 'success' : 'warning'
        })
        void router.replace(localePath('/login'))
    })
const passwords = ['password', 'repeat'] as const
// Keep the pending credential change in scope until session cleanup starts.
onBeforeRouteLeave(() => busy.value !== 'password' || !user.authorized)
</script>

<template>
    <section class="mx-auto max-w-xl space-y-5">
        <h1 class="text-2xl font-bold">{{ t('profile.title') }}</h1>
        <UCard>
            <UForm :state="fields" class="space-y-4" @submit="saveName">
                <UFormField label="Email" name="email">
                    <UInput class="w-full" :model-value="user.user?.email" readonly type="email" autocomplete="email" />
                </UFormField>
                <UFormField :label="t('profile.name')" name="name">
                    <UInput v-model="fields.name" class="w-full" autocomplete="name" :disabled="!!busy || needsCheck" />
                </UFormField>
                <div v-if="nameError" role="alert" class="text-sm text-error">{{ t(nameError) }}</div>
                <div class="flex flex-wrap items-center gap-3">
                    <UButton type="submit" :disabled="!!busy || (!changed && !needsCheck)" :loading="busy === 'name'"
                        :label="t(needsCheck ? 'profile.retry' : 'profile.save')" />
                    <span v-if="saved" role="status" class="text-sm">{{ t('profile.saved') }}</span>
                </div>
            </UForm>
            <USeparator class="my-6" />
            <UForm :state="fields" class="space-y-4" @submit="savePassword">
                <h2 class="text-lg font-semibold">{{ t('profile.security') }}</h2>
                <UFormField v-for="name in passwords" :key="name" :name="name" :label="t('recovery.' + name)">
                    <UInput v-model="fields[name]" class="w-full" type="password" autocomplete="new-password" :disabled="!!busy" />
                </UFormField>
                <p class="text-sm text-muted">{{ t('profile.warning') }}</p>
                <div v-if="passwordError" role="alert" class="text-sm text-error">{{ t(passwordError) }}</div>
                <UButton type="submit" :loading="busy === 'password'" :disabled="!!busy" :label="t('profile.change')" />
            </UForm>
        </UCard>
    </section>
</template>
