"use client";

import { usePendingAction } from "@/components/ui/use-pending-action";
import { OperationProgress } from "@/components/ui/operation-progress";
import { notify } from "@/lib/notifications";
import { requestLogout } from "@/lib/logout-client";

export function useLogout(beforeLogout?: () => Promise<void>) {
  const { pending, run } = usePendingAction();
  async function logout() {
    try {
      await run(async () => {
        await beforeLogout?.();
        await requestLogout();
        window.location.replace("/login");
      }, { retainOnSuccess: true });
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "退出登录失败，请重试");
    }
  }
  return { logout, pending };
}

export function LogoutProgress({ pending }: { pending: boolean }) {
  return <OperationProgress pending={pending} title="退出登录" message="正在退出登录，请稍候…" />;
}
