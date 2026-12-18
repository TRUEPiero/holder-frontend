<template>
    <USidebar 
        class="Sidebar"
        variant="inset"
        collapsible="icon"
        v-model:open="open"
        :ui="{header: 'Sidebar__header'}">

        <template #header>
            <Button 
                :label="open ? 'Holder' : 'H'" 
                variant="link" 
                @click="goToList"
            />
            <Button 
                class="action closeIcon"
                :aria-label="t('sidebar.toggle')"
                :icon="`i-lucide-chevron-${open ? 'left' : 'right'}`"
                size="xs"
                variant="soft"
                @click="toggleSidebar"
            />
        </template>

        <template #default>
            <LanguageSwitch class="self-center" />
        </template>

        <template #footer>
            <UDropdownMenu
                :items="footerDropdownItems"
                :content="{
                    side: 'top',
                    align: 'center'
                }"
                arrow
            >
                <Button
                    :label="user?.name"
                    :avatar="{
                        src: user?.avatar, 
                        text: userStore.initials(),
                        size: '2xl'
                    }"
                    variant="link"
                    class="UserBtn"
                    :ui="{}"
                />
            </UDropdownMenu>
        </template>
    </USidebar>
</template>

<script setup lang="ts">
import Button from '~/components/shared/ui/button/index.vue'
import { useToggle } from '../lib/toggle';
import type { DropdownMenuItem } from '@nuxt/ui';
import { unauthorize } from '~/components/entities/user'
import { LanguageSwitch } from '~/components/features/language-switch'

const { t } = useI18n();
const localePath = useLocalePath()
const router = useRouter();
const userStore = useUserStore();
const {open, toggleSidebar} = useToggle();

const { loading, run } = useRequest();
const footerDropdownItems = computed<DropdownMenuItem[][]>(() => [
    [
        {
            icon: 'i-lucide-log-out',
            label: t('sidebar.logout'),
            onSelect: () => logout()
        }
    ]
])

const user = computed(() => userStore.user)

const goToList = () => router.push(localePath('/project/list'));

const logout = async () => {
    if (loading.value) return

    // Clearing the user unmounts the sidebar, so run() discards its result.
    const login = localePath('/login')
    await run(async () => {
        if (await unauthorize()) await router.replace(login)
    })

}
</script>

<style src="~/assets/css/components/widgets/sidebar/index.scss"></style>
