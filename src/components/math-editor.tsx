"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { NodeSelection, type SelectionBookmark, type Transaction } from "@tiptap/pm/state";
import { Modal } from "@/components/ui/dialog";
import { MAX_MATH_SOURCE_LENGTH, isMathNode, mathToText, renderMath, type MathNodeType } from "@/lib/mathematics";
import { notify } from "@/lib/notifications";
import { fontSizeSteps, parseFontSize } from "@/lib/editor-font-size";
import { matchesShortcut } from "@/lib/keyboard-shortcuts";

export type MathEditRequest = { bookmark: SelectionBookmark; type: MathNodeType; latex: string; existing: boolean };

const templates = [
  ["上标", "a^{2}"], ["下标", "x_{i}"], ["分数", "\\frac{a}{b}"], ["根号", "\\sqrt{x}"],
  ["求和", "\\sum_{i=1}^{n} x_i"], ["积分", "\\int_{a}^{b} f(x)\\,dx"], ["极限", "\\lim_{x \\to 0} f(x)"],
  ["矩阵", "\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}"],
  ["分段函数", "f(x)=\\begin{cases} x^2 & x \\ge 0 \\\\ -x & x < 0 \\end{cases}"],
  ["对齐推导", "\\begin{aligned} (a+b)^2 &= a^2+2ab+b^2 \\\\ &= (a+b)(a+b) \\end{aligned}"],
  ["希腊字母", "\\alpha + \\beta = \\theta"],
] as const;

/** A formula form composes Modal; document updates still use the shared editor/save queue. */
export function MathEditor({ editor, request, readOnly, onClose }: { editor: Editor; request: MathEditRequest; readOnly: boolean; onClose: () => void }) {
  const [latex, setLatex] = useState(request.latex);
  const [type, setType] = useState(request.type);
  const [fontSize, setFontSize] = useState(() => {
    const selection = request.bookmark.resolve(editor.state.doc);
    const value = selection instanceof NodeSelection ? selection.node.attrs.fontSize : editor.getAttributes("textStyle").fontSize;
    return parseFontSize(value) === null ? "" : `${parseFontSize(value)}px`;
  });
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bookmark = useRef(request.bookmark);
  const preview = useMemo(() => latex.trim() ? renderMath(latex, type === "blockMath") : null, [latex, type]);
  useEffect(() => {
    const map = ({ transaction }: { transaction: Transaction }) => {
      bookmark.current = bookmark.current.map(transaction.mapping);
    };
    editor.on("transaction", map);
    return () => { editor.off("transaction", map); };
  }, [editor]);

  function insertTemplate(value: string) {
    const input = inputRef.current;
    const from = input?.selectionStart ?? latex.length, to = input?.selectionEnd ?? latex.length;
    if (latex.length - (to - from) + value.length > MAX_MATH_SOURCE_LENGTH) return;
    setLatex((current) => current.slice(0, from) + value + current.slice(to));
    requestAnimationFrame(() => { input?.focus(); input?.setSelectionRange(from + value.length, from + value.length); });
  }

  function submit() {
    if (!editor.isEditable || editor.isDestroyed || !preview || preview.error !== undefined) return;
    const selection = bookmark.current.resolve(editor.state.doc);
    if (request.existing && (!(selection instanceof NodeSelection) || !isMathNode(selection.node.type.name) || selection.node.attrs.latex !== request.latex)) {
      setError("原公式已发生变化，请关闭后重新打开公式"); return;
    }
    try {
      const transaction = editor.state.tr.setSelection(selection);
      const attrs = { latex, fontSize: fontSize || null };
      if (request.existing && selection instanceof NodeSelection && selection.node.type.name === type) {
        transaction.setNodeMarkup(selection.from, undefined, attrs);
        transaction.setSelection(NodeSelection.create(transaction.doc, selection.from));
      }
      else transaction.replaceSelectionWith(editor.schema.nodes[type].create(attrs), false);
      editor.view.dispatch(transaction.scrollIntoView());
      onClose();
    } catch { setError("当前位置不能插入此类公式，请选择正文段落后重试"); }
  }

  return <Modal title={request.existing ? "编辑公式" : "插入公式"} className="math-dialog" initialFocusRef={inputRef} onClose={onClose}
    footer={<><button className="button-outline" type="button" onClick={onClose}>取消</button><button className="button-primary" type="submit" form="math-form" disabled={readOnly || !preview || preview.error !== undefined}>{request.existing ? "应用公式" : "插入公式"}</button></>}>
    <form id="math-form" className="modal-body math-form" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <label className="format-field">显示方式<select className="control-input" aria-label="公式显示方式" value={type} disabled={readOnly} onChange={(event) => setType(event.target.value === "blockMath" ? "blockMath" : "inlineMath")}><option value="inlineMath">行内公式</option><option value="blockMath">独立公式</option></select></label>
      <label className="format-field">字号<select className="control-input" aria-label="公式字号" disabled={readOnly} value={fontSize} onChange={(event) => setFontSize(event.target.value)}><option value="">跟随正文</option>{fontSizeSteps.map((size) => <option key={size} value={`${size}px`}>{size} px</option>)}{fontSize && !fontSizeSteps.some((size) => `${size}px` === fontSize) && <option value={fontSize}>{fontSize}</option>}</select></label>
      <fieldset className="math-templates" disabled={readOnly}><legend>常用模板</legend>{templates.map(([label, value]) => <button key={label} className="button-outline" type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insertTemplate(value)}>{label}</button>)}</fieldset>
      <label className="format-field" htmlFor="math-source">LaTeX 源码</label>
      <textarea ref={inputRef} id="math-source" className="control-input math-source" value={latex} readOnly={readOnly} maxLength={MAX_MATH_SOURCE_LENGTH} rows={5} spellCheck={false} aria-describedby="math-help math-error" onChange={(event) => { setLatex(event.target.value); setError(""); }} onKeyDown={(event) => {
        if (matchesShortcut(event.nativeEvent, "enter")) { event.preventDefault(); submit(); }
      }} />
      <p id="math-help" className="status-line">{readOnly ? "当前为手机阅读模式，请在宽屏继续编辑。" : "直接填写公式，无需美元符号。正文中可用 $…$ 输入行内公式，用独立一段的 $$…$$ 输入独立公式。Ctrl/Cmd+Enter 应用。"}</p>
      <div className="math-preview-heading"><span>公式预览</span><button className="button-subtle" type="button" disabled={!latex.trim()} onClick={async () => {
        try { await navigator.clipboard.writeText(mathToText(latex, type === "blockMath")); notify.success("已复制公式源码"); }
        catch { notify.error("无法复制公式源码"); }
      }}>复制 LaTeX</button></div>
      <div className="math-preview" style={fontSize ? { fontSize } : undefined} aria-label="公式预览">{preview?.html !== undefined ? <div className="document-math" dangerouslySetInnerHTML={{ __html: preview.html }} /> : <span className="status-line">{preview ? "请检查公式源码" : "输入公式后显示预览"}</span>}</div>
      <p id="math-error" className="math-editor-error" role="status">{error || (preview?.error ? `公式无法解析：${preview.error}` : "")}</p>
    </form>
  </Modal>;
}
