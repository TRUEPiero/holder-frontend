import { useAccountPreferences } from './accountPreferences'
import { defineStore } from 'pinia'
import { useProjectStore } from './project'
import { type UserState, type User } from '~/components/entities/user'

export const useUserStore = defineStore('user', {
    state: (): UserState => ({
        user: null,
        authorized: false,

    }),

    actions: {
        authorize(data: User) {
            if (this.user?.id !== data.id) {
                useAccountPreferences().$reset()
                useProjectStore().enter(null)
            }
            const { id, name, email, status, avatar } = data
            this.user = { id, name, email, status, avatar }
            this.authorized = true
        },

        unauthorize() {
            useAccountPreferences().$reset()
            useProjectStore().enter(null)
            this.$reset()
        },

        initials() {
            const parts = this.user?.name.split(' ') || [];
            if(!parts.length) return ``;

            return `${parts[0]?.[0] || ''}${parts[1]?.[0] || ''}`.toUpperCase()
        }
    }

})
