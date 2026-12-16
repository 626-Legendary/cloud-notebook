"use client";

import { usePendingAction } from "@/components/ui/use-pending-action";
import { FormEvent, useState } from "react";
import { Cloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/password-input";

export function ChangePasswordForm() {
  const operation = usePendingAction();
  const pending = operation.pending;
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      await operation.run(async () => {
        const response = await fetch("/api/auth/change-password", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password, confirmPassword })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "无法修改密码");
        window.location.replace("/login");
      }, { retainOnSuccess: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "网络连接失败");
    }
  }

  return <main className="auth-shell"><section className="auth-card">
    <div className="brand-mark"><Cloud size={19} /></div><div className="auth-brand">更新密码</div>
    <p className="auth-subtitle">首次登录或密码重置后，请设置一个新的安全密码</p>
    <form className="auth-form" onSubmit={submit}>
      <label className="field-label" htmlFor="new-password">新密码</label>
      <PasswordInput id="new-password" minLength={10} maxLength={128} autoComplete="new-password" disabled={pending} required value={password} onChange={(event) => setPassword(event.target.value)} />
      <label className="field-label" htmlFor="new-password-confirm">确认新密码</label>
      <PasswordInput id="new-password-confirm" maxLength={128} autoComplete="new-password" disabled={pending} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
      {error && <p className="form-error" role="alert">{error}</p>}
      <Button className="auth-submit" pending={pending} pendingLabel="正在更新密码…">更新密码</Button>
    </form>
  </section></main>;
}
