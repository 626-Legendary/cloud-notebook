import { test, expect, type Page } from "@playwright/test";
import type { Editor } from "@tiptap/core";

type EditorElement = HTMLElement & { editor: Editor };
const password = "BrowserTest12345";

async function prepare(page: Page, baseURL: string | undefined) {
  if (process.env.E2E_ALLOW_MUTATIONS !== "1" || baseURL !== "http://127.0.0.1:3002") throw new Error("Disposable 3002 server required");
  const headers = { Origin: baseURL };
  expect((await page.request.post("/api/auth/register", { headers, data: { username: `math_${Date.now()}`, password, confirmPassword: password } })).status()).toBe(201);
  expect((await page.request.patch("/api/settings", { headers, data: { autoSaveMode: "off" } })).ok()).toBe(true);
  return headers;
}

for (const resource of ["page", "entry"] as const) {
  test(`formula editing, keyboard input, copying and saving in ${resource}`, async ({ page, baseURL, context }, testInfo) => {
    const headers = await prepare(page, baseURL);
    const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "课程笔记 " }] }] };
    let id: string;
    if (resource === "page") {
      const { notebook } = await (await page.request.post("/api/notebooks", { headers, data: { title: "数学课程" } })).json();
      const { page: note } = await (await page.request.post(`/api/notebooks/${notebook.id}/pages`, { headers, data: { title: "公式笔记" } })).json(); id = note.id;
      expect((await page.request.patch(`/api/pages/${id}`, { headers, data: { version: note.version, content } })).ok()).toBe(true);
    } else {
      const response = await page.request.post("/api/knowledge", { headers, data: { title: "公式词条", content } }); expect(response.ok()).toBe(true); id = (await response.json()).entry.id;
    }
    const open = async () => {
      await page.goto(resource === "page" ? `/app?page=${id}` : "/app/library");
      if (resource === "entry") { await page.getByRole("button", { name: "打开词条：公式词条", exact: true }).click(); await page.getByRole("button", { name: "编辑词条", exact: true }).click(); }
    };
    await page.setViewportSize({ width: 1440, height: 900 }); await open();
    const scope = page.locator(resource === "page" ? ".workspace > .editor-panel" : ".knowledge-dialog");
    const editor = scope.locator('.notebook-editor[contenteditable="true"]');
    const formula = editor.locator('[data-type="inline-math"]');
    await expect(editor).toBeVisible();
    const order = await scope.locator(".toolbar-formatting").evaluate((toolbar) => [...toolbar.querySelectorAll("[aria-label]")].map((element) => element.getAttribute("aria-label")));
    expect(order.indexOf("上标")).toBe(order.indexOf("删除线") + 1); expect(order.indexOf("下标")).toBe(order.indexOf("上标") + 1);
    expect(order.indexOf("插入公式")).toBe(order.indexOf("插入图片") + 1);
    await editor.press("Control+End");
    await scope.getByRole("button", { name: "插入公式", exact: true }).click();
    const dialog = page.locator(".math-dialog"), source = dialog.getByLabel("LaTeX 源码", { exact: true });
    await expect(source).toBeFocused();
    await dialog.getByRole("button", { name: "分数", exact: true }).click(); await expect(source).toHaveValue("\\frac{a}{b}");
    await expect(dialog.locator(".katex")).toHaveCount(1);
    await source.fill("\\frac{"); await expect(dialog.getByRole("button", { name: "插入公式", exact: true })).toBeDisabled(); await expect(dialog.locator("#math-error")).toContainText("公式无法解析");
    await page.keyboard.press("Escape"); await expect(dialog).toHaveCount(0); await expect(formula).toHaveCount(0);
    await scope.getByRole("button", { name: "插入公式", exact: true }).click(); await source.fill("a^2");
    await source.press("Control+Alt+Enter"); await expect(dialog).toBeVisible(); await expect(formula).toHaveCount(0);
    await source.fill("a^2"); await source.press("Control+Enter");
    await expect(formula).toHaveCount(1); await expect(formula.locator(".katex")).toHaveCount(1);
    await formula.click(); await expect(source).toHaveValue("a^2"); await source.fill("a^3"); await dialog.getByRole("button", { name: "应用公式", exact: true }).click();
    await expect(formula).toHaveAttribute("data-latex", "a^3");
    await formula.click(); await dialog.getByLabel("公式字号").selectOption("32px");
    await expect(dialog.locator(".math-preview")).toHaveCSS("font-size", "32px");
    await dialog.getByRole("button", { name: "应用公式", exact: true }).click();
    await expect(formula).toHaveCSS("font-size", "32px");
    await scope.getByRole("combobox", { name: "字号", exact: true }).selectOption("36px");
    await expect(formula).toHaveCSS("font-size", "36px");
    await scope.getByRole("button", { name: "增大字号", exact: true }).click(); await expect(formula).toHaveCSS("font-size", "40px");

    await formula.click(); await dialog.getByLabel("公式显示方式").selectOption("blockMath"); await dialog.getByRole("button", { name: "应用公式", exact: true }).click();
    await expect(formula).toHaveCount(0); await expect(editor.locator('[data-type="block-math"]')).toHaveCount(1);
    await editor.locator('[data-type="block-math"]').click(); await dialog.getByLabel("公式显示方式").selectOption("inlineMath"); await dialog.getByRole("button", { name: "应用公式", exact: true }).click();
    await expect(formula).toHaveCount(1); await expect(editor.locator('[data-type="block-math"]')).toHaveCount(0);
    await editor.press("Control+End"); await page.keyboard.type(" $x_i$"); await expect(formula).toHaveCount(2);
    await editor.press("End"); await editor.press("Enter"); await page.keyboard.type("$$\\sum_{i=1}^n i$$");
    await expect(editor.locator('[data-type="block-math"]')).toHaveCount(1);
    await expect(editor.locator('[data-type="block-math"] .katex-display')).toHaveCount(1);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await editor.evaluate((element) => { const active = (element as EditorElement).editor; active.commands.selectAll(); });
    await page.keyboard.press("Control+c");
    const copied = await page.evaluate(() => navigator.clipboard.readText()); expect(copied).toContain("$a^3$"); expect(copied).toContain("$$\n\\sum");
    await scope.locator(".toolbar-search").getByRole("button").click(); await page.getByLabel(resource === "page" ? "搜索当前页面正文" : "搜索当前词条正文").fill("a^3");
    await expect(editor.locator(".page-find-match")).toHaveCount(1); await page.keyboard.press("Escape");
    for (const preset of ["compact", "standard", "large"]) {
      for (const dark of [false, true]) {
        await page.locator("html").evaluate((html, value) => { html.setAttribute("data-ui-font-size", value.preset); html.classList.toggle("dark", value.dark); }, { preset, dark });
        await formula.first().click(); await expect(source).toBeFocused();
        const colors = await dialog.evaluate((element) => ({ modal: getComputedStyle(element).backgroundColor, token: getComputedStyle(document.documentElement).getPropertyValue("--modal-surface").trim() }));
        expect(colors.modal).toBe(dark ? "rgb(37, 40, 45)" : "rgb(246, 245, 243)");
        const typography = await dialog.evaluate((element) => ({ expected: getComputedStyle(document.documentElement).getPropertyValue("--ui-secondary").trim(), actual: [...element.querySelectorAll(".math-templates button")].map((button) => getComputedStyle(button).fontSize) }));
        expect([...new Set(typography.actual)]).toEqual([typography.expected]);
        await dialog.getByRole("button", { name: "取消", exact: true }).focus(); await page.keyboard.press("Tab");
        expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
        if (preset === "standard") await page.screenshot({ path: testInfo.outputPath(`formula-${resource}-${dark ? "dark" : "light"}.png`) });
        await page.keyboard.press("Escape");
      }
    }
    const save = resource === "page" ? scope.locator(".editor-actions").getByRole("button", { name: "保存", exact: true }) : scope.locator(".knowledge-dialog-header").getByRole("button", { name: "保存", exact: true });
    await save.click();
    const endpoint = `/api/${resource === "page" ? "pages" : "knowledge"}/${id}`;
    await expect.poll(async () => (await (await page.request.get(endpoint)).json())[resource].content).toContain("a^3");
    const saved = (await (await page.request.get(endpoint)).json())[resource];
    expect((await page.request.patch(endpoint, { headers, data: { version: saved.version, content: { type: "doc", content: [{ type: "blockMath", attrs: { latex: 42 } }] } } })).status()).toBe(400);
    await open(); await expect(formula).toHaveCount(2); await expect(editor.locator('[data-type="block-math"] .katex')).toHaveCount(1);
    if (resource === "page") {
      const search = await (await page.request.get("/api/search?q=a%5E3")).json(); expect(search.results.some((item: { pageId: string }) => item.pageId === id)).toBe(true);
      const print = await context.newPage(); await print.goto(`/print/page/${id}`); await expect(print.locator(".document-math .katex")).toHaveCount(3); await expect(print.locator(".document-math").first()).toHaveCSS("font-size", "40px");
      await print.emulateMedia({ media: "print" }); await print.pdf({ path: testInfo.outputPath("course-formulas.pdf"), format: "A4", printBackground: true }); await print.close();
    } else {
      await scope.getByRole("button", { name: "关闭词条", exact: true }).click(); await page.getByRole("button", { name: "打开词条：公式词条", exact: true }).click();
      await expect(scope.locator("article .katex")).toHaveCount(3); await expect(scope.locator("article .document-math").first()).toHaveCSS("font-size", "40px");
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(scope.getByRole("button", { name: "编辑词条", exact: true })).toHaveCount(0); await expect(scope.getByRole("toolbar")).toHaveCount(0);
      await expect(scope.locator("article .katex")).toHaveCount(3); await expect(scope.locator("article .document-math").first()).toHaveCSS("font-size", "40px");
    }
  });
}

test("mobile reading blocks edits and preserves the desktop editor and unsaved content", async ({ page, baseURL }, testInfo) => {
  const headers = await prepare(page, baseURL);
  const { notebook } = await (await page.request.post("/api/notebooks", { headers, data: { title: "手机阅读" } })).json();
  const { page: note } = await (await page.request.post(`/api/notebooks/${notebook.id}/pages`, { headers, data: { title: "只读课程" } })).json();
  const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "课程内容 " }, { type: "inlineMath", attrs: { latex: "a^2" } }] }, { type: "codeBlock", content: [{ type: "text", text: "$x$" }] }] };
  expect((await page.request.patch(`/api/pages/${note.id}`, { headers, data: { version: 1, content } })).ok()).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto(`/app?page=${note.id}`);
  const editor = page.locator('.notebook-editor[contenteditable]'), title = page.getByLabel("页面标题", { exact: true });
  await expect(editor).toHaveAttribute("contenteditable", "true");
  await editor.evaluate((element) => { element.setAttribute("data-instance-probe", "kept"); const active = (element as EditorElement).editor; active.commands.insertContentAt(1, "桌面未保存 "); });
  const before = await editor.evaluate((element) => JSON.stringify((element as EditorElement).editor.getJSON()));
  let writes = 0; page.on("request", (request) => { if (request.method() === "PATCH" && request.url().endsWith(`/api/pages/${note.id}`)) writes++; });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(editor).toHaveAttribute("contenteditable", "false"); await expect(title).toHaveAttribute("readonly", ""); await expect(page.getByRole("toolbar")).toHaveCount(0);
    await editor.locator('[data-type="inline-math"]').click(); await expect(page.locator(".math-dialog")).toHaveCount(0);
    await editor.focus(); await page.keyboard.press("Control+Shift+r"); await page.keyboard.type("不可写入");
    await editor.evaluate((element) => {
      const data = new DataTransfer(); data.setData("text/plain", "$b^2$");
      element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
      element.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    });
    await expect(editor).toHaveAttribute("data-instance-probe", "kept");
    expect(await editor.evaluate((element) => JSON.stringify((element as EditorElement).editor.getJSON()))).toBe(before);
    expect(await page.locator("body").evaluate((element) => element.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`reading-${width}.png`) });
  }
  expect(writes).toBe(0);
  await page.setViewportSize({ width: 768, height: 900 }); await expect(editor).toHaveAttribute("contenteditable", "true"); await expect(editor).toHaveAttribute("data-instance-probe", "kept");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect.poll(async () => (await (await page.request.get(`/api/pages/${note.id}`)).json()).page.content).toContain("桌面未保存");
  await page.setViewportSize({ width: 390, height: 844 }); await page.reload(); await expect(editor).toHaveAttribute("contenteditable", "false"); await expect(editor.locator(".katex")).toHaveCount(1);
});

test.describe("touch phone reading", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });
  test("landscape phones keep notes read-only without formatting controls", async ({ page, baseURL }) => {
    const headers = await prepare(page, baseURL);
    const { notebook } = await (await page.request.post("/api/notebooks", { headers, data: { title: "横屏课程" } })).json();
    const { page: note } = await (await page.request.post(`/api/notebooks/${notebook.id}/pages`, { headers, data: { title: "横屏阅读" } })).json();
    await page.goto(`/app?page=${note.id}`);
    const editor = page.locator('.notebook-editor[contenteditable]');
    await expect(editor).toHaveAttribute("contenteditable", "false"); await expect(page.getByRole("toolbar")).toHaveCount(0);
    await expect(page.getByLabel("页面标题", { exact: true })).toHaveAttribute("readonly", ""); await expect(page.locator(".save-state")).toHaveText("阅读模式");
    await page.setViewportSize({ width: 390, height: 844 }); await expect(editor).toHaveAttribute("contenteditable", "false");
    await page.setViewportSize({ width: 844, height: 390 }); await expect(editor).toHaveAttribute("contenteditable", "false");
    expect((await (await page.request.get(`/api/pages/${note.id}`)).json()).page.version).toBe(1);
  });
});

test("formula-heavy notes stay idle and long formulas fit printed paper", async ({ page, baseURL, context }, testInfo) => {
  const headers = await prepare(page, baseURL);
  const { notebook } = await (await page.request.post("/api/notebooks", { headers, data: { title: "大量公式" } })).json();
  const { page: note } = await (await page.request.post(`/api/notebooks/${notebook.id}/pages`, { headers, data: { title: "课程推导" } })).json();
  const longFormula = Array.from({ length: 35 }, (_, index) => `x_{${index}}^2`).join("+");
  const content = { type: "doc", content: [
    ...Array.from({ length: 100 }, (_, index) => ({ type: "paragraph", content: [{ type: "text", text: `公式 ${index}：` }, { type: "inlineMath", attrs: { latex: `\\frac{x_{${index}}^2+1}{n}` } }] })),
    { type: "blockMath", attrs: { latex: longFormula } },
  ] };
  expect((await page.request.patch(`/api/pages/${note.id}`, { headers, data: { version: 1, content } })).ok()).toBe(true);
  await page.goto(`/app?page=${note.id}`);
  const editor = page.locator('.notebook-editor[contenteditable]'); await expect(editor.locator(".katex")).toHaveCount(101);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(page.locator(".save-state")).toHaveText("已保存");
  await editor.evaluate((element) => {
    const node = element as EditorElement & { mathTransactions: number }; node.mathTransactions = 0;
    node.editor.on("transaction", () => node.mathTransactions++);
    node.querySelectorAll('[data-type="inline-math"]')[99].setAttribute("data-node-probe", "kept");
  });
  await page.waitForTimeout(250);
  const count = await editor.evaluate((element) => (element as EditorElement & { mathTransactions: number }).mathTransactions);
  await page.waitForTimeout(3000);
  expect(await editor.evaluate((element) => (element as EditorElement & { mathTransactions: number }).mathTransactions)).toBe(count);
  await editor.locator('[data-type="inline-math"]').first().click(); await page.getByLabel("LaTeX 源码", { exact: true }).fill("x_0^3"); await page.locator(".math-dialog").getByRole("button", { name: "应用公式", exact: true }).click();
  await expect(editor.locator('[data-node-probe="kept"]')).toHaveCount(1);
  const print = await context.newPage(); await print.goto(`/print/page/${note.id}`); await expect(print.locator(".document-math .katex")).toHaveCount(101);
  await print.evaluate(() => document.fonts.ready); await print.emulateMedia({ media: "print" });
  await print.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  const sizes = await print.locator(".document-math-block").evaluate((element) => ({ available: element.clientWidth, actual: element.scrollWidth, size: parseFloat(getComputedStyle(element).fontSize) }));
  expect(sizes.actual).toBeLessThanOrEqual(sizes.available + 2); expect(sizes.size).toBeLessThan(18);
  await print.pdf({ path: testInfo.outputPath("long-course-formulas.pdf"), format: "A4" });
  await print.evaluate(() => window.dispatchEvent(new Event("afterprint"))); await expect(print.locator(".document-math-block")).toHaveCSS("font-size", "18px");
  await print.close();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(editor).toHaveAttribute("contenteditable", "false");
  expect(await page.locator("body").evaluate((element) => element.scrollWidth <= window.innerWidth)).toBe(true);
});
