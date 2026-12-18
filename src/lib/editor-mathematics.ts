import { parseFontSize } from "@/lib/editor-font-size";
import { InputRule, type InputRuleMatch } from "@tiptap/core";
import { InlineMath, BlockMath } from "@tiptap/extension-mathematics";
import { mathOptions, mathSourceSchema, mathToText } from "@/lib/mathematics";

const fontSizeAttribute = {
  default: null,
  parseHTML: (element: HTMLElement) => parseFontSize(element.style.fontSize) !== null ? element.style.fontSize : null,
  renderHTML: (attrs: Record<string, unknown>) => {
    const size = parseFontSize(attrs.fontSize);
    return size !== null ? { style: `font-size: ${size}px` } : {};
  },
};

// A closing delimiter converts only newly typed math, never existing documents.
function findInlineMath(text: string): InputRuleMatch | null {
  const pattern = /\$([^\s$](?:[^$\n]*[^\s$])?)\$$/g;
  const match = pattern.exec(text);
  if (!match || (match.index > 0 && /[\\$\d]/.test(text[match.index - 1])) || !mathSourceSchema.safeParse(match[1]).success) return null;
  return { index: match.index, text: match[0], data: { latex: match[1] } };
}

export const DocumentInlineMath = InlineMath.extend({
  addAttributes() { return { ...this.parent?.(), fontSize: fontSizeAttribute }; },
  addNodeView() {
    const parent = this.parent?.();
    return (props) => {
      const view = parent?.(props);
      if (!view) throw new Error("公式视图无法初始化");
      const size = parseFontSize(props.node.attrs.fontSize);
      if (size !== null && view.dom instanceof HTMLElement) view.dom.style.fontSize = `${size}px`;
      return view;
    };
  },
  renderText({ node }) { return mathToText(node.attrs.latex); },
  addInputRules() {
    return [new InputRule({ find: findInlineMath, handler: ({ state, range, match }) => {
      if (state.selection.$from.marks().some((mark) => mark.type.spec.code || mark.type.name === "link")) return null;
      state.tr.replaceWith(range.from, range.to, this.type.create({ latex: match.data?.latex }));
    } })];
  },
}).configure({ katexOptions: mathOptions });

export const DocumentBlockMath = BlockMath.extend({
  addAttributes() { return { ...this.parent?.(), fontSize: fontSizeAttribute }; },
  addNodeView() {
    const parent = this.parent?.();
    return (props) => {
      const view = parent?.(props);
      if (!view) throw new Error("公式视图无法初始化");
      const size = parseFontSize(props.node.attrs.fontSize);
      if (size !== null && view.dom instanceof HTMLElement) view.dom.style.fontSize = `${size}px`;
      return view;
    };
  },
  renderText({ node }) { return mathToText(node.attrs.latex, true); },
  addInputRules() {
    return [new InputRule({ find: /^\$\$([^$]+)\$\$$/, handler: ({ state, range, match }) => {
      if (!mathSourceSchema.safeParse(match[1]).success || state.selection.$from.marks().some((mark) => mark.type.spec.code || mark.type.name === "link")) return null;
      const $from = state.doc.resolve(range.from);
      if ($from.depth < 1 || !$from.parent.isTextblock || range.from !== $from.start() || range.to !== $from.end()) return null;
      if (!$from.node(-1).canReplaceWith($from.index(-1), $from.indexAfter(-1), this.type)) return null;
      state.tr.replaceWith($from.before(), $from.after(), this.type.create({ latex: match[1] }));
    } })];
  },
}).configure({ katexOptions: { ...mathOptions, displayMode: true } });
