"use client";

import { useCallback, useRef, useState, type RefObject } from "react";

type FocusTargets = {
  returnFocusRef?: RefObject<HTMLElement | null>;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
};

function activeElement() {
  return typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null;
}

// Providers capture before opening; conditionally mounted dialogs retain their opener.
export function useDialogFocus({ returnFocusRef, fallbackFocusRef }: FocusTargets = {}) {
  const [initialOrigin] = useState(activeElement);
  const origin = useRef(initialOrigin);
  const captureFocus = useCallback(() => { origin.current = activeElement(); }, []);
  const restoreFocus = useCallback((event: Event) => {
    const original = returnFocusRef?.current ?? origin.current;
    const target = original?.isConnected ? original : fallbackFocusRef?.current;
    if (target?.isConnected) {
      event.preventDefault();
      target.focus({ preventScroll: true });
    }
  }, [returnFocusRef, fallbackFocusRef]);
  return { captureFocus, restoreFocus };
}
