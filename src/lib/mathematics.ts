import katex from "katex";
import { z } from "zod";

export const MAX_MATH_SOURCE_LENGTH = 10_000;
export const mathSourceSchema = z.string().min(1).max(MAX_MATH_SOURCE_LENGTH).refine((value) => Boolean(value.trim()));
export type MathNodeType = "inlineMath" | "blockMath";

export function isMathNode(type: unknown): type is MathNodeType {
  return type === "inlineMath" || type === "blockMath";
}

export function mathToText(latex: string, display = false) {
  return display ? `$$\n${latex}\n$$` : `$${latex}$`;
}

export function parsePastedMath(text: string): { type: MathNodeType; attrs: { latex: string } } | null {
  const value = text.trim();
  const block = /^(?:\$\$([\s\S]+)\$\$|\\\[([\s\S]+)\\\])$/.exec(value);
  const inline = block ? null : /^(?:\$([^$\n]+)\$|\\\(([^\n]+)\\\))$/.exec(value);
  const latex = (block?.[1] ?? block?.[2] ?? inline?.[1] ?? inline?.[2])?.trim();
  return latex && mathSourceSchema.safeParse(latex).success ? { type: block ? "blockMath" : "inlineMath", attrs: { latex } } : null;
}

// Keep editor, preview and server-rendered documents on the same safe renderer.
export const mathOptions: katex.KatexOptions = {
  output: "htmlAndMathml", trust: false, throwOnError: true,
  strict: "ignore", maxExpand: 1000, maxSize: 20,
};

export function renderMath(latex: string, display = false): { html: string; error?: undefined } | { html?: undefined; error: string } {
  if (!mathSourceSchema.safeParse(latex).success) return { error: `请输入公式，长度不能超过 ${MAX_MATH_SOURCE_LENGTH} 个字符` };
  try {
    return { html: katex.renderToString(latex, { ...mathOptions, displayMode: display }) };
  } catch (error) {
    return { error: error instanceof Error ? error.message.replace(/^KaTeX parse error:\s*/, "") : "无法解析公式" };
  }
}
