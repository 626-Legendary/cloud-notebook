import type { LabelHTMLAttributes, ReactNode } from "react";

type FilterFieldProps = LabelHTMLAttributes<HTMLLabelElement> & { icon: ReactNode };

export function FilterField({ icon, children, className = "", ...props }: FilterFieldProps) {
  return <label className={`filter-field ${className}`.trim()} {...props}>{icon}{children}</label>;
}
