"use client";

import { useEffect, useState } from "react";

export function PrintDocument({ children }: { children: React.ReactNode }) {
  const [error, setError] = useState("");
  useEffect(() => {
    const originalSizes = new Map<HTMLElement, string>();
    const restore = () => {
      for (const [element, size] of originalSizes) element.style.fontSize = size;
      originalSizes.clear();
    };
    const fitFormulas = () => {
      restore();
      // beforeprint runs after print CSS is applied, so use the actual paper width.
      for (const element of document.querySelectorAll<HTMLElement>(".prose-print .document-math")) {
        const formula = element.querySelector<HTMLElement>(".katex");
        if (!formula) continue;
        const available = element.classList.contains("document-math-block") ? element.clientWidth : element.parentElement?.clientWidth ?? 0;
        const width = Math.max(formula.scrollWidth, formula.getBoundingClientRect().width);
        if (available <= 1 || width <= available) continue;
        originalSizes.set(element, element.style.fontSize);
        element.style.fontSize = `${parseFloat(getComputedStyle(element).fontSize) * (available - 1) / width}px`;
      }
    };
    window.addEventListener("beforeprint", fitFormulas);
    window.addEventListener("afterprint", restore);
    return () => { window.removeEventListener("beforeprint", fitFormulas); window.removeEventListener("afterprint", restore); restore(); };
  }, []);
  async function print() {
    setError("");
    try {
      await Promise.all(Array.from(document.images).map((image) => {
        if (image.complete) return Promise.resolve();
        return new Promise<void>((resolve, reject) => {
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener("error", () => reject(new Error("部分图片加载失败，无法生成完整打印内容")), { once: true });
        });
      }));
      if (document.fonts) await document.fonts.ready;
      window.print();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "打印内容加载失败");
    }
  }
  return <main className="print-document">
    <div className="print-toolbar no-print">
      {error && <span style={{ marginRight: "auto", color: "#b42318", alignSelf: "center" }} role="alert">{error}</span>}
      <button className="button-primary" onClick={() => void print()}>打印 / 保存为 PDF</button>
    </div>
    {children}
  </main>;
}
