import { getMe } from "../api/getMe";

export async function authorize() {
    const userStore = useUserStore();

    const previous = userStore.user
    const res = await getMe();
    if (previous !== userStore.user) return userStore.authorized
    if (!res.data) {
        userStore.unauthorize()
        return false
    }

    userStore.authorize(res.data);

    return true;
}
