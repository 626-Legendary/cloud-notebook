import { ButtonHTMLAttributes, forwardRef } from "react";
import { X } from "lucide-react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "outline" | "subtle" | "destructive";
  size?: "default" | "small";
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "default", size = "default", className = "", ...props }, ref
) {
  return <button
    ref={ref}
    className={`button-primary ui-button-${variant} ui-button-${size} ${className}`.trim()}
    {...props}
  />;
});

type CloseButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { label?: string };

export const CloseButton = forwardRef<HTMLButtonElement, CloseButtonProps>(function CloseButton(
  { label = "关闭", className = "", title = label, ...props }, ref
) {
  return <button ref={ref} type="button" className={`icon-button ${className}`.trim()} aria-label={label} title={title} {...props}><X size={16} aria-hidden="true" /></button>;
});
