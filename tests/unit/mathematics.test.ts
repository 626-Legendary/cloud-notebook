import { describe, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import { renderToStaticMarkup } from "react-dom/server";
import { documentExtensions } from "@/lib/editor-extensions";
import { MAX_MATH_SOURCE_LENGTH, mathSourceSchema, parsePastedMath, renderMath } from "@/lib/mathematics";
import { renderDocument } from "@/lib/render-document";
import { validateEditableDocument } from "@/lib/cnf-format";
import { contentToMarkdown } from "@/lib/markdown";
import { extractSearchableText } from "@/lib/search-text";
import { findTextRanges } from "@/lib/prosemirror-search";

const document = { type: "doc", content: [
  { type: "paragraph", content: [{ type: "text", text: "平方 " }, { type: "inlineMath", attrs: { latex: "a^2" } }, { type: "text", text: " 上下标 " }, { type: "text", text: "2", marks: [{ type: "superscript" }] }, { type: "text", text: "i", marks: [{ type: "subscript" }] }] },
  { type: "blockMath", attrs: { latex: "\\int_0^1 x^2\\,dx" } },
] };

describe("course mathematics", () => {
  it.each(["a^2", "x_i", "\\frac{a}{b}", "\\sum_{i=1}^n i", "\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}", "\\begin{cases}x^2&x>0\\\\0&x\\le0\\end{cases}", "\\begin{aligned}a&=b+c\\\\&=d\\end{aligned}"])("renders %s with accessible math markup", (latex) => {
    const result = renderMath(latex, true);
    expect(result.error).toBeUndefined(); expect(result.html).toContain("katex-html"); expect(result.html).toContain("katex-mathml");
  });

  it("keeps source when rendering fails and never creates an executable link", () => {
    expect(renderMath("\\frac{").error).toBeTruthy();
    const html = renderToStaticMarkup(renderDocument(JSON.stringify({ type: "doc", content: [{ type: "blockMath", attrs: { latex: "\\badcommand{<script>alert(1)</script>}" } }] })));
    expect(html).toContain("math-error"); expect(html).toContain("&lt;script&gt;"); expect(html).not.toContain("<script>");
    expect(renderMath("\\href{javascript:alert(1)}{x}").html).not.toContain('href="javascript:');
    expect(renderMath("\\def\\a{\\a}\\a").error).toBeTruthy();
  });

  it("round-trips math through JSON and Markdown and includes source in text copying and search", () => {
    expect(() => validateEditableDocument(document)).not.toThrow();
    const editor = new Editor({ element: null, extensions: documentExtensions(), content: document });
    expect(editor.getText()).toContain("$a^2$");
    expect(editor.getText()).toContain("$$\n\\int_0^1 x^2\\,dx\n$$");
    const markdown = editor.getMarkdown();
    expect(markdown).toContain("$a^2$"); expect(markdown).toContain("$$\n\\int_0^1 x^2\\,dx\n$$");
    const parsed = new Editor({ element: null, extensions: documentExtensions(), content: markdown, contentType: "markdown" });
    expect(parsed.getJSON().content?.[0].content?.some((node) => node.type === "inlineMath" && "attrs" in node && node.attrs?.latex === "a^2")).toBe(true);
    expect(parsed.getJSON().content?.some((node) => node.type === "blockMath")).toBe(true);
    const serialized = JSON.stringify(document);
    expect(contentToMarkdown(serialized)).toContain("$a^2$"); expect(contentToMarkdown(serialized)).toContain("<sup>2</sup>"); expect(contentToMarkdown(serialized)).toContain("<sub>i</sub>");
    expect(extractSearchableText(serialized)).toContain("a^2"); expect(extractSearchableText(serialized)).toContain("\\int_0^1");
    expect(findTextRanges(editor.state.doc, "a^2")).toEqual([{ from: 4, to: 5, node: true }]);
    expect(findTextRanges(editor.state.doc, "\\int")[0].node).toBe(true);
    expect(findTextRanges(editor.state.doc, "平方a")).toEqual([]);
    const html = renderToStaticMarkup(renderDocument(serialized));
    expect(html).toContain("katex"); expect(html).toContain("<sup>"); expect(html).toContain("<sub>");
    parsed.destroy(); editor.destroy();
  });

  it("accepts whole pasted formulas without interpreting prose or code", () => {
    expect(parsePastedMath("$a^2$")).toEqual({ type: "inlineMath", attrs: { latex: "a^2" } });
    expect(parsePastedMath("\\(x_i\\)")?.attrs.latex).toBe("x_i");
    expect(parsePastedMath("$$\na^2+b^2=c^2\n$$")?.type).toBe("blockMath");
    expect(parsePastedMath("\\[\\frac{a}{b}\\]")?.type).toBe("blockMath");
    for (const text of ["a^2", "文字 $a$ 后文", "```latex\n$a$\n```", "$5 and $10"]) expect(parsePastedMath(text)).toBeNull();
  });

  it("rejects invalid formula attributes before import while preserving invalid LaTeX as editable source", () => {
    for (const fontSize of [7, "7px", "97px", "24em", "red", {}]) {
      expect(() => validateEditableDocument({ type: "doc", content: [{ type: "blockMath", attrs: { latex: "a^2", fontSize } }] })).toThrow("公式字号");
    }
    const sized = { type: "doc", content: [{ type: "blockMath", attrs: { latex: "a^2", fontSize: "32px" } }] };
    expect(() => validateEditableDocument(sized)).not.toThrow();
    expect(renderToStaticMarkup(renderDocument(JSON.stringify(sized)))).toContain('font-size:32px');
    for (const latex of [null, 2, {}, "", " ", "x".repeat(MAX_MATH_SOURCE_LENGTH + 1)]) {
      expect(mathSourceSchema.safeParse(latex).success).toBe(false);
      expect(() => validateEditableDocument({ type: "doc", content: [{ type: "blockMath", attrs: { latex } }] })).toThrow("公式源码");
    }
    expect(() => validateEditableDocument({ type: "doc", content: [{ type: "blockMath", attrs: { latex: "\\unfinished{" } }] })).not.toThrow();
  });
});
