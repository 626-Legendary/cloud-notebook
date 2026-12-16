"use client";
import { usePendingAction } from "@/components/ui/use-pending-action";

import { useState } from "react";

export function AdminRegistrationSwitch({ initialEnabled }: { initialEnabled: boolean }) {
  const operation = usePendingAction();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleToggle() {
    return operation.run(async () => {
      const next = !enabled;
      setPending(true);
      setError("");
      try {
        const response = await fetch("/api/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ registrationEnabled: next })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "无法更新注册状态");
        setEnabled(Boolean(result.registrationEnabled ?? next));
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "无法更新注册状态");
      } finally {
        setPending(false);
      }
    });
  }

  return (
    <div className="registration-setting">
      <button
        type="button"
        className="registration-switch"
        role="switch"
        aria-checked={enabled}
        aria-label="允许新用户注册"
        disabled={pending}
        onClick={() => void handleToggle()}
      >
        <span aria-hidden="true" />
      </button>
      <span>{enabled ? "已开启" : "已关闭"}</span>
      {error && <span role="alert" className="form-error">{error}</span>}
    </div>
  );
}
