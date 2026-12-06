"use client";

import { Eye, EyeOff } from "lucide-react";
import { ComponentPropsWithoutRef, forwardRef, useState } from "react";
import { Input } from "@/components/ui/input";

export const PasswordInput = forwardRef<HTMLInputElement, ComponentPropsWithoutRef<typeof Input>>(function PasswordInput(
  { className = "", ...props }, ref
) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="password-field">
      <Input
        {...props}
        ref={ref}
        type={showPassword ? "text" : "password"}
        className={className}
        aria-label={props["aria-label"] ?? "密码"}
      />
      <button
        type="button"
        className="password-visibility"
        aria-label={showPassword ? "隐藏密码" : "显示密码"}
        onClick={() => setShowPassword((current) => !current)}
        onMouseDown={(event) => event.preventDefault()}
      >
        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
});
