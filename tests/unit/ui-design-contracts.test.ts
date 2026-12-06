import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

function filesIn(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesIn(path) : [path];
  });
}

describe("shared UI contracts", () => {
  it("resolves every required CSS token against the stylesheet or supplied font variables", () => {
    const css = ["src/app/globals.css", "src/app/typography.css"].map((path) => readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "")).join("\n");
    const supplied = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]));
    for (const match of readFileSync("src/app/fonts.ts", "utf8").matchAll(/variable:\s*"(--[\w-]+)"/g)) supplied.add(match[1]);
    const missing = [...css.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map((match) => match[1]).filter((name) => !supplied.has(name));
    expect([...new Set(missing)]).toEqual([]);
  });

  it("uses shared closing controls and Radix dialogs instead of hand-built modal roles", () => {
    const violations: string[] = [];
    for (const path of filesIn("src").filter((name) => name.endsWith(".tsx"))) {
      const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      function inspect(node: ts.Node) {
        if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
          if (node.tagName.getText(source) === "X" && path !== "src/components/ui/button.tsx") violations.push(`${path}: use CloseButton`);
          for (const attr of node.attributes.properties) {
            if (ts.isJsxAttribute(attr) && attr.name.getText(source) === "role" && attr.initializer && ts.isStringLiteral(attr.initializer) && attr.initializer.text === "dialog") violations.push(`${path}: use Modal or Radix`);
          }
        }
        ts.forEachChild(node, inspect);
      }
      inspect(source);
    }
    expect(violations).toEqual([]);
  });

  it("keeps literal UI colors out of inline styles except the explicitly light print surface", () => {
    const violations: string[] = [];
    for (const path of filesIn("src").filter((name) => name.endsWith(".tsx") && name !== "src/components/print-document.tsx")) {
      const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      function inspect(node: ts.Node) {
        if (ts.isJsxAttribute(node) && node.name.getText(source) === "style" && node.initializer && ts.isJsxExpression(node.initializer) && node.initializer.expression && ts.isObjectLiteralExpression(node.initializer.expression)) {
          for (const property of node.initializer.expression.properties) {
            if (ts.isPropertyAssignment(property) && ts.isStringLiteral(property.initializer) && /#[a-f\d]{3,8}\b|rgba?\(/i.test(property.initializer.text)) violations.push(`${path}: ${property.name.getText(source)}`);
          }
        }
        ts.forEachChild(node, inspect);
      }
      inspect(source);
    }
    expect(violations).toEqual([]);
  });
});
