import { logout } from "../api/logout";

export async function unauthorize() {
    const { $holder } = useNuxtApp()
    const res = await logout();
    if(!res) return false;

    const userStore = useUserStore();
    $holder.reset()
    userStore.unauthorize();

    return true;
}
