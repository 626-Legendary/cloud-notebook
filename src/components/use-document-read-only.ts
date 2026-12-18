"use client";

import { useSyncExternalStore } from "react";

const mobileQuery = "(max-width: 600px), (hover: none) and (pointer: coarse) and (max-height: 600px)";
function subscribe(onChange: () => void) {
  const query = window.matchMedia(mobileQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** The same reading policy applies to pages and knowledge entries. */
export function useDocumentReadOnly() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(mobileQuery).matches, () => true);
}
