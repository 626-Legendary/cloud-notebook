"use client";

import { useRef, useState } from "react";
import { OperationProgress } from "@/components/ui/dialog";
import { notify } from "@/lib/notifications";
import { requestLogout } from "@/lib/logout-client";

export function useLogout(beforeLogout?: () => Promise<void>) {
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  async function logout() {
    if (running.current) return;
    running.current = true;
    setPending(true);
    try {
      await beforeLogout?.();
      await requestLogout();
      // Discard the authenticated App Router cache after cookie/session removal.
      window.location.replace("/login");
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "退出登录失败，请重试");
      running.current = false;
      setPending(false);
    }
  }
  return { logout, pending };
}

export function LogoutProgress({ pending }: { pending: boolean }) {
  return <OperationProgress pending={pending} title="退出登录" message="正在退出登录，请稍候…" />;
}
