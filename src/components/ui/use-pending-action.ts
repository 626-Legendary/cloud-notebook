"use client";

import { useCallback, useRef, useState } from "react";

/** One lock per operation scope; acquire synchronously, before the first await. */
export function usePendingAction() {
  const running = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const run = useCallback(async <T,>(operation: () => Promise<T>, options: { message?: string; retainOnSuccess?: boolean } = {}): Promise<T | undefined> => {
    if (running.current) return;
    running.current = true;
    setPending(true);
    setMessage(options.message ?? "");
    let succeeded = false;
    try {
      const result = await operation();
      succeeded = true;
      return result;
    } finally {
      if (!succeeded || !options.retainOnSuccess) {
        running.current = false;
        setPending(false);
        setMessage("");
      }
    }
  }, []);
  return { pending, message, setMessage, run };
}
