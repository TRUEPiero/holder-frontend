import { ApiFailure, useApi } from '~/composables/api'

function membership(pid: number) {
    return useApi().project({ pid }).membership
}

function roleName(role: unknown) {
    if (typeof role === 'string') return role
    return role && typeof role === 'object' && 'name' in role && typeof role.name === 'string' ? role.name : ''
}

// Project responses expose ownerId, while /membership exposes the assigned role name.
// Unknown roles stay read-only. The server still authorizes each operation.
export type ProjectRole = 'owner' | 'editor' | 'viewer'

export async function projectRole(pid: number, ownerId: number | undefined, userId: number | undefined): Promise<ProjectRole> {
    if (!userId) return 'viewer'
    if (ownerId === userId) return 'owner'
    const members = await listMembers(pid)
    return members.find(member => member.userId === userId)?.role === 'editor' ? 'editor' : 'viewer'
}

export async function listMembers(pid: number) {
    const { data, error } = await membership(pid).get()
    if (error) throw new ApiFailure(error.status)
    return data.data.map(member => {
        if (member.projectId !== pid) throw new ApiFailure(500)
        return { id: member.id, userId: member.userId, name: member.user?.name, role: roleName(member.role) }
    })
}

export async function listRoles(pid: number) {
    const { data, error } = await membership(pid).roles.get()
    if (error?.status === 403) return []
    if (error) throw new ApiFailure(error.status)
    return data.data.filter(role => role.name.toLowerCase() !== 'owner')
}

export async function inviteMember(pid: number, email: string) {
    const { data, error } = await membership(pid).invite.send.post({ email })
    if (error || data !== true) throw new ApiFailure(error?.status ?? 500)
}

export async function acceptInvite(pid: number, code: string) {
    const { data, error } = await membership(pid).invite.accept.post({ code })
    if (error || data?.data.projectId !== pid) throw new ApiFailure(error?.status ?? 500)
}

export async function editMember(pid: number, mid: number, roleId: number | null) {
    const target = membership(pid)({ mid })
    const { data, error } = roleId === null ? await target.delete() : await target.role.patch({ roleId })
    if (error || data?.data.projectId !== pid || data.data.id !== mid) throw new ApiFailure(error?.status ?? 500)
}
