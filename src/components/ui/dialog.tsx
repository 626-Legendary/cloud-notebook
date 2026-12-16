"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { LoaderCircle } from "lucide-react";
import { createContext, ReactNode, useCallback, useContext, useId, useRef, useState, type RefObject } from "react";

import { CoverCropDialog } from "@/components/cover-crop-dialog";
import { notify } from "@/lib/notifications";
import { CloseButton } from "@/components/ui/button";
import { useDialogFocus } from "@/components/ui/dialog-focus";

type ModalProps = {
  title: string;
  titleId?: string;
  closeLabel?: string;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  className?: string;
  busy?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
  returnFocusRef?: RefObject<HTMLElement | null>;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
};

// Programmatic dialogs have no Radix Trigger, so retain their opening control.
export function Modal({ title, titleId, closeLabel = "关闭", onClose, children, actions, footer, className = "", busy = false, initialFocusRef, returnFocusRef, fallbackFocusRef }: ModalProps) {
  const generatedTitleId = useId();
  const resolvedTitleId = titleId ?? generatedTitleId;
  const { restoreFocus } = useDialogFocus({ returnFocusRef, fallbackFocusRef });
  return <DialogPrimitive.Root open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="modal-overlay" />
      <DialogPrimitive.Content className={`modal-card workspace-modal ${className}`.trim()} aria-labelledby={resolvedTitleId} aria-describedby={undefined}
        onEscapeKeyDown={(event) => { if (busy) event.preventDefault(); }}
        onInteractOutside={(event) => { if (busy) event.preventDefault(); }}
        onOpenAutoFocus={(event) => { if (initialFocusRef?.current) { event.preventDefault(); initialFocusRef.current.focus(); } }}
        onCloseAutoFocus={restoreFocus}>
        <header className="modal-header"><DialogPrimitive.Title id={resolvedTitleId} className="ui-dialog-title">{title}</DialogPrimitive.Title><div className="modal-header-actions">{actions}<DialogPrimitive.Close asChild><CloseButton label={closeLabel} disabled={busy} /></DialogPrimitive.Close></div></header>
        {children}
        {footer && <footer className="modal-footer">{footer}</footer>}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}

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

type DialogField = {
  name: string;
  label: string;
  value?: string;
  placeholder?: string;
  maxLength?: number;
  required?: boolean;
  type?: "text" | "select" | "file";
  accept?: string;
  cropNotebookCover?: boolean;
  options?: { value: string; label: string }[];
};
type DialogRequest = { title: string; submitLabel?: string; fields: DialogField[] };
type DialogResult = { values: Record<string, string>; files: Record<string, File> } | null;
type DialogContextValue = (request: DialogRequest) => Promise<DialogResult>;
const DialogContext = createContext<DialogContextValue | null>(null);

export function FormDialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File>>({});
  const [crop, setCrop] = useState<{ name: string; file: File } | null>(null);
  const resolver = useRef<((result: DialogResult) => void) | null>(null);
  const { captureFocus, restoreFocus } = useDialogFocus();
  const finish = useCallback((result: DialogResult) => {
    resolver.current?.(result);
    resolver.current = null;
    setRequest(null);
    setCrop(null);
  }, []);
  const ask = useCallback<DialogContextValue>((nextRequest) => new Promise((resolve) => {
    if (!resolver.current) captureFocus();
    resolver.current?.(null);
    resolver.current = resolve;
    setFiles({});
    setCrop(null);
    setValues(Object.fromEntries(nextRequest.fields.map((field) => [field.name, field.value ?? ""])));
    setRequest(nextRequest);
  }), [captureFocus]);

  return <DialogContext.Provider value={ask}>
    {children}
    <DialogPrimitive.Root open={request !== null} onOpenChange={(open) => { if (!open) finish(null); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="form-dialog-overlay" />
        <DialogPrimitive.Content className="form-dialog-content" onCloseAutoFocus={restoreFocus}>
          <DialogPrimitive.Title className="form-dialog-title ui-dialog-title">{request?.title}</DialogPrimitive.Title>
          <form onSubmit={(event) => { event.preventDefault(); finish({ values, files }); }}>
            {request?.fields.map((field) => <label className="form-dialog-field" key={field.name}>
              <span>{field.label}</span>
              {field.type === "file"
                ? <><input type="file" accept={field.accept} onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  if (field.cropNotebookCover) {
                    event.target.value = "";
                    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) || !file.size) return notify.error("请选择有效的 JPG、PNG、WebP 或 GIF 图片");
                    if (file.size > 10 * 1024 * 1024) return notify.error("封面图片不能超过 10 MB");
                    setCrop({ name: field.name, file });
                  } else setFiles((current) => ({ ...current, [field.name]: file }));
                }} /><small>{files[field.name]?.name ?? "可选"}</small></>
                : field.options
                ? <select autoFocus={request.fields[0] === field} className="control-input" required value={values[field.name] ?? ""} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}>
                  {field.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
                : <input autoFocus={request.fields[0] === field} className="control-input" required={field.required ?? true} minLength={field.required === false ? undefined : 1} maxLength={field.maxLength ?? 120} placeholder={field.placeholder} value={values[field.name] ?? ""} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))} />}
            </label>)}
            <div className="form-dialog-actions">
              <DialogPrimitive.Close type="button" className="button-outline">取消</DialogPrimitive.Close>
              <button className="button-primary" type="submit">{request?.submitLabel ?? "确定"}</button>
            </div>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
    {crop && <CoverCropDialog file={crop.file} onCancel={() => setCrop(null)} onConfirm={(file) => { setFiles((current) => ({ ...current, [crop.name]: file })); setCrop(null); }} />}
  </DialogContext.Provider>;
}

export function useFormDialog() {
  const ask = useContext(DialogContext);
  if (!ask) throw new Error("useFormDialog must be used inside FormDialogProvider.");
  return ask;
}
