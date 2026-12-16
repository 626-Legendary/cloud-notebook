"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { LoaderCircle } from "lucide-react";
import type { RefObject } from "react";
import { useDialogFocus } from "@/components/ui/dialog-focus";

export function OperationProgress({ pending, title, message, fallbackFocusRef }: {
  pending: boolean;
  title: string;
  message: string;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
}) {
  const { captureFocus, restoreFocus } = useDialogFocus({ fallbackFocusRef });
  return <DialogPrimitive.Root open={pending}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="operation-backdrop" />
      <DialogPrimitive.Content className="operation-progress" onOpenAutoFocus={captureFocus} onCloseAutoFocus={restoreFocus}
        onEscapeKeyDown={(event) => event.preventDefault()} onInteractOutside={(event) => event.preventDefault()}>
        <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
        <div role="status" aria-live="polite">
          <LoaderCircle className="spin" size={22} aria-hidden="true" />
          <DialogPrimitive.Description asChild><span>{message}</span></DialogPrimitive.Description>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}
