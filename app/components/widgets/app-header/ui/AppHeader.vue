<script setup lang="ts">
import Brand from '~/components/shared/ui/Brand.vue'
import { InterfaceSettings } from '~/components/widgets/interface-settings'
import { unauthorize } from '~/components/entities/user'
import type { DropdownMenuItem } from '@nuxt/ui'

const { t } = useI18n()
const localePath = useLocalePath()
const router = useRouter()
const userStore = useUserStore()
const { loading, run } = useRequest()
const preferencesOpen = ref(false)
const profile = ref<HTMLButtonElement>()
const items = computed<DropdownMenuItem[][]>(() => [
    [{
        icon: 'i-lucide-user',
        label: t('profile.title'),
        to: localePath('/user/settings')
    }, {
        icon: 'i-lucide-settings-2',
        label: t('look.preferences'),
        onSelect: () => { preferencesOpen.value = true }
    }],
    [{ icon: 'i-lucide-log-out', label: t('sidebar.logout'), onSelect: logout }]
])

async function logout() {
    if (loading.value) return
    const login = localePath('/login')
    await run(async () => {
        if (await unauthorize()) await router.replace(login)
    })
}
</script>

<template>
    <header class="AppHeader">
        <nav class="WorkspaceWidth">
            <NuxtLink class="BrandLink" :to="localePath('/project/list')" :title="t('look.projects')">
                <Brand />
            </NuxtLink>
            <UDropdownMenu
                :items="items"
                :content="{ align: 'end', sideOffset: 16 }"
                :ui="{
                    content: 'min-w-56 rounded-[var(--inner-radius)]',
                    group: 'p-1',
                    item: 'items-center gap-3 px-3 py-2 before:rounded-[var(--control-radius)]',
                    itemLeadingIcon: 'size-5'
                }"
            >
                <button ref="profile" type="button" class="UserBtn" :aria-label="t('look.menu')">
                    <UAvatar class="ProfileAvatar" :src="userStore.user?.avatar" :text="userStore.initials()"
                        :ui="{ fallback: 'text-inherit font-semibold' }" />
                    <span class="ProfileName">{{ userStore.user?.name }}</span>
                </button>
            </UDropdownMenu>
        </nav>
        <InterfaceSettings v-model:open="preferencesOpen" controlled @after:leave="profile?.focus()" />
    </header>
</template>

<style scoped>
.AppHeader { background: var(--panel); border-bottom: 1px solid var(--line); }
nav, .UserBtn, .BrandLink { display: flex; align-items: center; }
nav { min-height: 64px; gap: 24px; }
.UserBtn { gap: 8px; font-size: .875rem; font-weight: 600; border-radius: var(--control-radius); }
.BrandLink { border-radius: var(--control-radius); }
.UserBtn { margin-left: auto; padding: 4px 8px; max-width: 35%; }
.UserBtn:hover, .UserBtn[aria-expanded=true] { background: var(--tint); }
.ProfileAvatar { background: var(--accent); color: var(--accent-text); }
.ProfileName { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
@media (max-width: 600px) {
    nav { gap: 12px; }
    .ProfileName { display: none; }
    .UserBtn { padding: 4px; min-width: 44px; justify-content: center; }
}
</style>
