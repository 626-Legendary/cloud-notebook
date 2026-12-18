import { InputRule, type InputRuleMatch } from "@tiptap/core";
import { InlineMath, BlockMath } from "@tiptap/extension-mathematics";
import { mathOptions, mathSourceSchema, mathToText } from "@/lib/mathematics";

// A closing delimiter converts only newly typed math, never existing documents.
function findInlineMath(text: string): InputRuleMatch | null {
  const pattern = /\$([^\s$](?:[^$\n]*[^\s$])?)\$$/g;
  const match = pattern.exec(text);
  if (!match || (match.index > 0 && /[\\$\d]/.test(text[match.index - 1])) || !mathSourceSchema.safeParse(match[1]).success) return null;
  return { index: match.index, text: match[0], data: { latex: match[1] } };
}

export const DocumentInlineMath = InlineMath.extend({
  renderText({ node }) { return mathToText(node.attrs.latex); },
  addInputRules() {
    return [new InputRule({ find: findInlineMath, handler: ({ state, range, match }) => {
      if (state.selection.$from.marks().some((mark) => mark.type.spec.code || mark.type.name === "link")) return null;
      state.tr.replaceWith(range.from, range.to, this.type.create({ latex: match.data?.latex }));
    } })];
  },
}).configure({ katexOptions: mathOptions });

export const DocumentBlockMath = BlockMath.extend({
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
