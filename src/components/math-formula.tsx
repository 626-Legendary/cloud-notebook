import { renderMath } from "@/lib/mathematics";

export function MathFormula({ latex, display = false }: { latex: string; display?: boolean }) {
  const result = renderMath(latex, display);
  const Tag = display ? "div" : "span";
  const className = `document-math${display ? " document-math-block" : ""}`;
  if (result.error !== undefined) return <Tag className={`${className} math-error`} title={`公式无法显示：${result.error}`} data-latex={latex}>{latex}</Tag>;
  return <Tag className={className} data-latex={latex} dangerouslySetInnerHTML={{ __html: result.html }} />;
}
