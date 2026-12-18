import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { isMathNode } from "@/lib/mathematics";

export type SearchMatch = { from: number; to: number; node?: boolean };

export function findTextRanges(doc: ProseMirrorNode, query: string) {
  if (!query) return [];
  const matches: SearchMatch[] = [];
  const needle = query.toLocaleLowerCase();
  doc.descendants((block, blockPos) => {
    if (isMathNode(block.type.name)) {
      if (typeof block.attrs.latex === "string" && block.attrs.latex.toLocaleLowerCase().includes(needle)) matches.push({ from: blockPos, to: blockPos + block.nodeSize, node: true });
      return false;
    }
    if (!block.isTextblock) return;
    let text = "";
    const ranges: { start: number; end: number; from: number }[] = [];
    block.descendants((node, pos) => {
      if (node.isText) {
        const start = text.length;
        text += node.text ?? "";
        ranges.push({ start, end: text.length, from: blockPos + 1 + pos });
      } else if (node.isInline) {
        text += "\u0000";
      }
    });
    const normalized = text.toLocaleLowerCase();
    let index = normalized.indexOf(needle);
    while (index >= 0) {
      const matchEnd = index + needle.length;
      const startRange = ranges.find((range) => index >= range.start && index < range.end);
      const endRange = [...ranges].reverse().find((range) => matchEnd > range.start && matchEnd <= range.end);
      if (startRange && endRange) {
        matches.push({
          from: startRange.from + index - startRange.start,
          to: endRange.from + matchEnd - endRange.start
        });
      }
      index = normalized.indexOf(needle, index + Math.max(needle.length, 1));
    }
  });
  return matches.sort((a, b) => a.from - b.from);
}
