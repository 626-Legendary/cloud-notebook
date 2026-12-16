import { ButtonHTMLAttributes, forwardRef } from "react";
import { LoaderCircle, X } from "lucide-react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "outline" | "subtle" | "destructive";
  size?: "default" | "small";
  pending?: boolean;
  pendingLabel?: string;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "default", size = "default", className = "", pending = false, pendingLabel = "正在处理…", disabled, children, ...props }, ref
) {
  return <button
    ref={ref}
    className={`button-primary ui-button-${variant} ui-button-${size} ${className}`.trim()}
    {...props}
    disabled={disabled || pending}
    aria-busy={pending || undefined}
  >{pending ? <><LoaderCircle size={16} className="spin" aria-hidden="true" />{pendingLabel}</> : children}</button>;
});

type CloseButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { label?: string };

export const CloseButton = forwardRef<HTMLButtonElement, CloseButtonProps>(function CloseButton(
  { label = "关闭", className = "", title = label, ...props }, ref
) {
  return <button ref={ref} type="button" className={`icon-button ${className}`.trim()} aria-label={label} title={title} {...props}><X size={16} aria-hidden="true" /></button>;
});
