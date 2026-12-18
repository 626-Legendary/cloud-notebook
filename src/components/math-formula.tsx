import { parseFontSize } from "@/lib/editor-font-size";
import { renderMath } from "@/lib/mathematics";

export function MathFormula({ latex, display = false, fontSize }: { latex: string; display?: boolean; fontSize?: unknown }) {
  const size = parseFontSize(fontSize);
  const style = size === null ? undefined : { fontSize: `${size}px` };
  const result = renderMath(latex, display);
  const Tag = display ? "div" : "span";
  const className = `document-math${display ? " document-math-block" : ""}`;
  if (result.error !== undefined) return <Tag style={style} className={`${className} math-error`} title={`公式无法显示：${result.error}`} data-latex={latex}>{latex}</Tag>;
  return <Tag style={style} className={className} data-latex={latex} dangerouslySetInnerHTML={{ __html: result.html }} />;
}
