import { test, expect, type Page } from "@playwright/test";

async function seed(page: Page, baseURL: string, count = 14) {
  if (process.env.E2E_ALLOW_MUTATIONS !== "1" || baseURL !== "http://127.0.0.1:3002") throw new Error("Disposable 3002 server required");
  const headers = { Origin: baseURL }, password = "BrowserTest12345";
  expect((await page.request.post("/api/auth/register", { headers, data: { username: `library_ui_${Date.now()}`, password, confirmPassword: password } })).status()).toBe(201);
  const entries: { id: string; title: string }[] = [];
  for (let index = 0; index < count; index++) {
    const title = (`词条 ${index} · ` + "长名称与知识界面布局".repeat(12)).slice(0, 115);
    const response = await page.request.post("/api/knowledge", { headers, data: {
      title, aliases: Array.from({ length: 6 }, (_, alias) => (`Alias ${index}-${alias} ` + "long-alias ".repeat(12)).slice(0, 115)),
      content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "这是一篇用于检查长摘要与界面排版的知识文章。".repeat(100) }] }] }
    } });
    expect(response.status()).toBe(201); entries.push((await response.json()).entry);
  }
  return { headers, entries };
}

async function expectNoHorizontalScroll(page: Page, selector: string) {
  expect(await page.locator(selector).evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}

test("library fits long content at all UI sizes and desktop/tablet/mobile widths", async ({ page, baseURL }, testInfo) => {
  const { headers } = await seed(page, baseURL!);
  await page.goto("/app/library");
  for (const preset of ["compact", "standard", "large"]) {
    expect((await page.request.patch("/api/settings/typography", { headers, data: { uiFontSize: preset } })).ok()).toBe(true);
    await page.reload(); await expect(page.locator(".knowledge-entry-row")).toHaveCount(14);
    for (const dark of [false, true]) {
      await page.evaluate((enabled) => document.documentElement.classList.toggle("dark", enabled), dark);
      for (const width of [1920, 1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        await expectNoHorizontalScroll(page, ".knowledge-library");
        await expectNoHorizontalScroll(page, ".knowledge-entry-list");
        expect((await page.locator(".knowledge-library").boundingBox())!.width).toBeLessThanOrEqual(1200);
        expect(await page.locator(".knowledge-entry-row").evaluateAll((rows) => rows.every((row) => row.scrollWidth <= row.clientWidth + 1))).toBe(true);
        const row = page.locator(".knowledge-entry-row").first();
        await expect(row.locator("strong")).toHaveCSS("text-overflow", "ellipsis");
        const typography = await row.locator("strong").evaluate((element) => ({ actual: getComputedStyle(element).fontSize, token: getComputedStyle(document.documentElement).getPropertyValue("--ui-body").trim() }));
        expect(typography.actual).toBe(typography.token);
        await expect(row.locator(".knowledge-entry-summary")).toHaveCSS("-webkit-line-clamp", "2");
        await expect(row.locator(".knowledge-entry-aliases")).toHaveCSS("white-space", "nowrap");
        await expect(row.locator(".knowledge-entry-icon")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        const title = (await row.locator("strong").boundingBox())!, date = (await row.locator("time").boundingBox())!;
        expect(date.x >= title.x + title.width - 1 || date.y >= title.y + title.height - 1).toBe(true);
        expect(await page.locator(".knowledge-entry-list").evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
        const more = page.getByRole("button", { name: "更多操作", exact: true });
        await more.click(); const menu = page.getByRole("menu");
        await expect(menu.getByRole("menuitem", { name: "导入知识库", exact: true }).locator("svg")).toHaveClass(/lucide-database-arrow-up/);
        await expect(menu.getByRole("menuitem", { name: "导出知识库", exact: true }).locator("svg")).toHaveClass(/lucide-database-arrow-down/);
        expect(await menu.evaluate((element) => { const box = element.getBoundingClientRect(); return box.x >= 0 && box.right <= innerWidth; })).toBe(true);
        await page.keyboard.press("Escape"); await expect(more).toBeFocused(); await expect(more).toHaveCSS("outline-width", "2px");
        if (preset === "standard" && [1920, 1440, 390, 320].includes(width)) await page.screenshot({ path: testInfo.outputPath(`library-${width}-${dark ? "dark" : "light"}.png`) });
      }
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const search = page.getByRole("searchbox", { name: "搜索知识库" });
  await search.fill("Alias 4-0"); await expect(page.locator(".knowledge-entry-row")).toHaveCount(1);
  await search.fill("知识文章"); await expect(page.locator(".knowledge-entry-row")).toHaveCount(14);
  await search.fill("词条 6 ·"); await expect(page.locator(".knowledge-entry-row")).toHaveCount(1);
  await search.fill("不存在的内容"); await expect(page.getByRole("heading", { name: "没有找到匹配的词条", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "创建第一个词条", exact: true })).toHaveCount(0);
  await search.fill(""); await expect(page.locator(".knowledge-entry-row")).toHaveCount(14);
  await page.getByLabel("词条排序", { exact: true }).selectOption("title");
  await expect(page.locator(".knowledge-entry-row strong").first()).toContainText("词条 0 ·");
  await page.getByLabel("词条排序", { exact: true }).selectOption("created");
  await expect(page.locator(".knowledge-entry-row strong").first()).toContainText("词条 13 ·");
  await page.getByLabel("词条排序", { exact: true }).selectOption("updated");
  await expect(page.locator(".knowledge-entry-row strong").first()).toContainText("词条 13 ·");
  const first = page.locator(".knowledge-entry-row").first(); await first.focus();
  await expect(first).toHaveCSS("outline-style", "solid"); await first.press("Enter");
  await expect(page.locator(".knowledge-dialog")).toBeVisible(); await page.getByLabel("关闭词条", { exact: true }).click();
  expect(await page.locator(".sidebar").evaluate((element) => element.querySelector(".sidebar-knowledge-button")!.compareDocumentPosition(element.querySelector(".folder-tree")!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();

});

test("trash shares library heading typography and layout while retaining restore controls", async ({ page, baseURL }, testInfo) => {
  const { headers } = await seed(page, baseURL!, 0);
  const { notebook } = await (await page.request.post("/api/notebooks", { headers, data: { title: "垃圾箱排版" } })).json();
  const { page: note } = await (await page.request.post(`/api/notebooks/${notebook.id}/pages`, { headers, data: { title: "保留恢复操作" } })).json();
  expect((await page.request.delete(`/api/pages/${note.id}`, { headers })).ok()).toBe(true);
  const headingStyle = async (selector: string) => page.locator(selector).evaluate((element) => {
    const heading = element.querySelector("h1")!, description = element.querySelector("p")!, icon = heading.querySelector("svg")!;
    const font = (node: Element) => {
      const style = getComputedStyle(node);
      return { family: style.fontFamily, size: style.fontSize, weight: style.fontWeight, lineHeight: style.lineHeight, color: style.color };
    };
    return { heading: font(heading), description: font(description), gap: getComputedStyle(heading).gap,
      descriptionMargin: getComputedStyle(description).marginTop, iconWidth: icon.getBoundingClientRect().width, iconHeight: icon.getBoundingClientRect().height,
      descriptionGap: description.getBoundingClientRect().top - heading.getBoundingClientRect().bottom };
  });
  for (const preset of ["compact", "standard", "large"]) {
    expect((await page.request.patch("/api/settings/typography", { headers, data: { uiFontSize: preset } })).ok()).toBe(true);
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const dark of [false, true]) {
        await page.goto("/app/library"); await expect(page.locator(".knowledge-library-title")).toBeVisible();
        await page.locator("html").evaluate((html, enabled) => html.classList.toggle("dark", enabled), dark);
        const libraryStyle = await headingStyle(".knowledge-library-title");
        await page.goto("/app/trash"); await expect(page.getByRole("heading", { name: "垃圾箱", exact: true })).toBeVisible();
        await page.locator("html").evaluate((html, enabled) => html.classList.toggle("dark", enabled), dark);
        expect(await headingStyle(".trash-page-title")).toEqual(libraryStyle);
        await expect(page.locator("#trash-title svg")).toHaveClass(/lucide-trash-2/);
        await expect(page.locator(".trash-page-title p")).toHaveText("已删除的内容保留 7 天");
        await expect(page.locator(".trash-filters p")).toHaveCount(0);
        await expect(page.getByRole("button", { name: "清空垃圾箱", exact: true })).toBeVisible();
        await expectNoHorizontalScroll(page, ".trash-workspace");
        await expectNoHorizontalScroll(page, ".trash-page-heading");
        if (preset === "standard" && [1440, 390].includes(width)) await page.screenshot({ path: testInfo.outputPath(`trash-heading-${width}-${dark ? "dark" : "light"}.png`) });
      }
    }
  }
  await page.getByRole("button", { name: "恢复", exact: true }).click();
  await expect(page.locator(".trash-item")).toHaveCount(0);
  await expect(page.locator(".trash-header-actions")).toHaveCount(0);
  await expect(page.locator(".trash-page-title p")).toHaveText("已删除的内容保留 7 天");
  const captionStyle = async (selector: string, filters: string) => page.locator(selector).evaluate((element, filterSelector) => {
    const style = getComputedStyle(element), box = element.getBoundingClientRect();
    const filter = document.querySelector(filterSelector)!;
    const filterBox = filter.getBoundingClientRect();
    return { fontSize: style.fontSize, lineHeight: style.lineHeight, color: style.color, height: box.height,
      padding: style.paddingBlock, border: style.borderBottom, gap: box.top - filterBox.bottom,
      left: box.left - filterBox.left, right: filterBox.right - box.right, filterGap: getComputedStyle(filter).gap };
  }, filters);
  for (const preset of ["compact", "standard", "large"]) {
    expect((await page.request.patch("/api/settings/typography", { headers, data: { uiFontSize: preset } })).ok()).toBe(true);
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const dark of [false, true]) {
        await page.goto("/app/library"); await expect(page.locator(".knowledge-list-caption")).toBeVisible();
        await page.locator("html").evaluate((html, enabled) => html.classList.toggle("dark", enabled), dark);
        const libraryCaption = await captionStyle(".knowledge-list-caption", ".knowledge-library-filters");
        await page.goto("/app/trash"); await expect(page.locator(".trash-list-caption")).toHaveText("垃圾箱为空");
        await page.locator("html").evaluate((html, enabled) => html.classList.toggle("dark", enabled), dark);
        expect(await captionStyle(".trash-list-caption", ".trash-filters")).toEqual(libraryCaption);
        await expect(page.locator(".trash-list-caption")).toHaveCSS("border-bottom-width", "1px");
        if (preset === "standard" && [1440, 390].includes(width)) await page.screenshot({ path: testInfo.outputPath(`trash-empty-${width}-${dark ? "dark" : "light"}.png`) });
        if (width <= 950) {
          const navigation = page.getByRole("button", { name: "显示导航", exact: true });
          await expect(navigation.locator("svg")).toHaveClass(/lucide-menu/);
          await navigation.click(); await expect(page.locator(".workspace")).toHaveClass(/show-sidebar/);
          await page.getByRole("button", { name: "关闭导航", exact: true }).click();
        }
      }
    }
  }
});

test("mention menu, truncated preview and reference repair remain readable without horizontal overflow", async ({ page, baseURL }, testInfo) => {
  const { headers, entries } = await seed(page, baseURL!);
  expect((await page.request.patch("/api/settings/typography", { headers, data: { uiFontSize: "large" } })).ok()).toBe(true);
  const { notebook } = await (await page.request.post("/api/notebooks", { headers, data: { title: "界面检查" } })).json();
  const { page: note } = await (await page.request.post(`/api/notebooks/${notebook.id}/pages`, { headers, data: { title: "保持文档字号" } })).json();
  const ref = (entryId: string, label: string) => ({ type: "knowledgeReference", attrs: { entryId, label, referenceType: "entry" } });
  expect((await page.request.patch(`/api/pages/${note.id}`, { headers, data: { version: 1, content: { type: "doc", content: [{ type: "paragraph", content: [ref(entries[0].id, entries[0].title), { type: "text", text: " " }, ref(crypto.randomUUID(), "失效目标与长引用文字".repeat(12))] }] } } })).ok()).toBe(true);
  await page.setViewportSize({ width: 1280, height: 900 }); await page.goto(`/app?page=${note.id}`);
  const editor = page.locator(".notebook-editor"); await expect(editor).toBeVisible(); await expect(editor).toHaveCSS("font-size", "18px");
  await editor.press("Control+End"); await editor.pressSequentially(" @"); const menu = page.getByRole("listbox", { name: "知识库词条联想" }); await expect(menu).toBeVisible();
  const paint = await menu.evaluate((element) => ({ background: getComputedStyle(element).backgroundColor, opacity: getComputedStyle(element).opacity }));
  expect(paint.background).toMatch(/(?:,|\/)\s*0\.9\s*\)/); expect(paint.opacity).toBe("1");
  await expect(menu.locator(".knowledge-suggestion-text > span").first()).toHaveCSS("white-space", "nowrap");
  for (let index = 0; index < 7; index++) await editor.press("ArrowDown");
  expect(await menu.locator(".knowledge-suggestion-items").evaluate((element) => element.scrollTop > 0)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("mention-menu.png") });
  const lightText = await menu.evaluate((element) => getComputedStyle(element).color);
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  expect(await menu.evaluate((element) => getComputedStyle(element).color)).not.toBe(lightText);
  expect(await menu.evaluate((element) => getComputedStyle(element).backgroundColor)).toMatch(/(?:,|\/)\s*0\.9\s*\)/);
  await page.screenshot({ path: testInfo.outputPath("mention-menu-dark.png") }); await page.evaluate(() => document.documentElement.classList.remove("dark")); await editor.press("Escape");
  await editor.locator(`[data-entry-id="${entries[0].id}"]`).click(); const preview = page.locator(".knowledge-preview"); await expect(preview).toBeVisible();
  await expect(preview.locator(".knowledge-preview-summary")).toHaveCSS("-webkit-line-clamp", "3");
  expect(await preview.locator(".knowledge-preview-summary").evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  await expect(preview.locator(".knowledge-preview-actions")).toHaveCSS("border-top-width", "1px");
  await page.screenshot({ path: testInfo.outputPath("entry-preview.png") }); await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "账号与设置", exact: true }).click(); await page.getByRole("menuitem", { name: "数据管理", exact: true }).hover(); await page.getByRole("menuitem", { name: "引用管理", exact: true }).click();
  const check = page.locator(".knowledge-check-dialog"); await expect(check).toBeVisible(); await check.getByRole("button", { name: "开始检查", exact: true }).click(); await expect(check.locator(".knowledge-check-issue")).toHaveCount(1);
  await check.getByRole("button", { name: "修复此处引用", exact: true }).click(); await expect(check.getByRole("region", { name: "修复引用", exact: true })).toBeVisible();
  await expect(check.locator(".knowledge-repair-context strong")).toHaveCSS("-webkit-line-clamp", "3");
  for (const width of [1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 }); await expectNoHorizontalScroll(page, ".knowledge-check-dialog"); await expectNoHorizontalScroll(page, ".knowledge-check-scroll");
    if ([1280, 390].includes(width)) await page.screenshot({ path: testInfo.outputPath(`reference-check-${width}.png`) });
  }
  await check.getByLabel("取消修复", { exact: true }).click(); await expect(check.locator(".knowledge-repair")).toHaveCount(0);
});


test("empty library keeps creation primary and its more menu imports and exports real CNF files", async ({ page, baseURL }, testInfo) => {
  await seed(page, baseURL!, 0); await page.goto("/app/library");
  await expect(page.getByRole("heading", { name: "从一个词条开始", exact: true })).toBeVisible();
  await page.getByRole("searchbox", { name: "搜索知识库" }).fill("未匹配内容");
  await expect(page.getByRole("heading", { name: "没有找到匹配的词条", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "创建第一个词条", exact: true })).toHaveCount(0);
  await page.getByRole("searchbox", { name: "搜索知识库" }).fill("");
  await page.getByRole("button", { name: "创建第一个词条", exact: true }).click();
  const form = page.getByRole("dialog", { name: "新建词条", exact: true });
  await form.getByLabel("正式名称").fill("内存管理"); await form.getByRole("button", { name: "创建词条", exact: true }).click();
  const detail = page.locator(".knowledge-dialog"); await expect(detail.locator(".notebook-editor")).toBeVisible();
  await detail.getByRole("button", { name: "保存", exact: true }).click(); await detail.getByLabel("关闭词条", { exact: true }).click();
  const row = page.locator(".knowledge-entry-row"); await expect(row).toHaveCount(1); await expect(row).toContainText("暂无内容"); await expect(row.locator(".knowledge-entry-aliases")).toHaveCount(0);
  await page.getByRole("button", { name: "更多操作", exact: true }).click();
  const downloaded = page.waitForEvent("download"); await page.getByRole("menuitem", { name: "导出知识库", exact: true }).click(); const file = await downloaded;
  expect(file.suggestedFilename()).toBe("知识库.cnf"); const filePath = testInfo.outputPath("知识库.cnf"); await file.saveAs(filePath);
  await page.getByRole("button", { name: "更多操作", exact: true }).click(); const chosen = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "导入知识库", exact: true }).click(); await (await chosen).setFiles(filePath);
  const conflict = page.getByRole("dialog", { name: "处理导入词条冲突", exact: true }); await expect(conflict).toBeVisible();
  await conflict.getByRole("button", { name: "保留双方并重命名", exact: true }).click(); await expect(row).toHaveCount(2);
});
