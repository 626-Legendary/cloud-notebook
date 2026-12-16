import { test, expect, type Locator, type Page } from "@playwright/test";

test.beforeEach(async ({ baseURL }) => {
  if (process.env.E2E_ALLOW_MUTATIONS !== "1" || baseURL !== "http://127.0.0.1:3002") throw new Error("Disposable 3002 server required");
});

async function createNote(page: Page, baseURL: string) {
  const headers = { Origin: baseURL }, password = "BrowserTest12345";
  expect((await page.request.post("/api/auth/register", { headers, data: { username: `shared_ui_${Date.now()}`, password, confirmPassword: password } })).ok()).toBe(true);
  const { notebook } = await (await page.request.post("/api/notebooks", { headers, data: { title: "共享界面" } })).json();
  const { page: note } = await (await page.request.post(`/api/notebooks/${notebook.id}/pages`, { headers, data: { title: "焦点与保存" } })).json();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/app?page=${note.id}`);
  await expect(page.locator(".notebook-editor")).toBeVisible();
  return { note, headers };
}

async function visualStyle(locator: Locator) {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return { size: style.fontSize, weight: style.fontWeight, lineHeight: style.lineHeight, color: style.color, background: style.backgroundColor, radius: style.borderRadius };
  });
}

async function expectSemanticColor(locator: Locator, token: string) {
  expect(await locator.evaluate((element, variable) => {
    const probe = document.createElement("span"); probe.style.color = `var(${variable})`; document.body.append(probe);
    const matches = getComputedStyle(element).color === getComputedStyle(probe).color; probe.remove(); return matches;
  }, token)).toBe(true);
}

test("all sidebar destinations share typography, selected colors and visible keyboard focus", async ({ page, baseURL }, testInfo) => {
  const { headers } = await createNote(page, baseURL!);
  for (const [preset, size] of [["compact", 12], ["standard", 14], ["large", 16]] as const) {
    expect((await page.request.patch("/api/settings/typography", { headers, data: { uiFontSize: preset } })).ok()).toBe(true);
    await page.goto("/app/library");
    await expect(page.locator(".knowledge-library")).toBeVisible();
    for (const dark of [false, true]) {
      await page.locator("html").evaluate((element, enabled) => element.classList.toggle("dark", enabled), dark);
      const library = page.locator(".sidebar-knowledge-button"), trash = page.locator(".sidebar-trash-button");
      for (const item of [library, trash, page.locator(".folder-name"), page.locator(".notebook-name")]) await expect(item).toHaveCSS("font-size", `${size}px`);
      const activeLibrary = await visualStyle(library);
      const filter = await visualStyle(page.locator(".knowledge-search"));
      await trash.click(); await expect(trash).toHaveAttribute("aria-current", "page");
      const activeTrash = await visualStyle(trash);
      expect(activeTrash.size).toBe(activeLibrary.size);
      expect(activeTrash.weight).toBe(activeLibrary.weight);
      expect(activeTrash.background).toBe(activeLibrary.background);
      expect(activeTrash.color).toBe(activeLibrary.color);
      expect(await visualStyle(page.locator(".trash-filters .filter-field").first())).toEqual(filter);
      await page.keyboard.press("Tab"); await page.getByRole("region", { name: "工作空间列表" }).focus();
      await expect(page.getByRole("region", { name: "工作空间列表" })).toHaveCSS("outline-style", "solid");
      if (preset === "standard") await page.screenshot({ path: testInfo.outputPath(`shared-sidebar-${dark ? "dark" : "light"}.png`) });
      await library.click();
    }
  }
});

async function expectFocusCycle(page: Page, dialog: Locator) {
  const controls = dialog.locator('button:enabled, input:enabled, select:enabled, a[href]');
  const first = controls.first(), last = controls.last();
  await first.focus(); await page.keyboard.press("Shift+Tab"); await expect(last).toBeFocused();
  await last.focus(); await page.keyboard.press("Tab"); await expect(first).toBeFocused();
}

test("workspace dialogs trap focus, close on Escape and restore their opening controls", async ({ page, baseURL }, testInfo) => {
  const { note } = await createNote(page, baseURL!);
  await page.locator(".notebook-editor").fill("仍需保留的正文");
  await page.locator(".editor-actions").getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.locator(".save-saved")).toBeVisible();
  const historyTrigger = page.getByTitle("版本历史", { exact: true });
  await historyTrigger.click();
  const history = page.getByRole("dialog", { name: "版本历史", exact: true });
  await expectFocusCycle(page, history);
  await history.getByRole("button", { name: "清空全部", exact: true }).click();
  const confirmation = page.getByRole("alertdialog"); await expect(confirmation).toBeVisible();
  await page.keyboard.press("Escape"); await expect(confirmation).toHaveCount(0); await expect(history).toBeVisible();
  await expect(history.getByRole("button", { name: "清空全部", exact: true })).toBeFocused();
  await page.keyboard.press("Escape"); await expect(history).toHaveCount(0); await expect(historyTrigger).toBeFocused();

  const exportTrigger = page.getByTitle("导出 / 打印", { exact: true });
  await exportTrigger.click(); const exported = page.getByRole("dialog", { name: "选择导出范围", exact: true });
  await expectFocusCycle(page, exported); await page.keyboard.press("Escape"); await expect(exported).toHaveCount(0); await expect(exportTrigger).toBeFocused();

  const searchTrigger = page.locator(".editor-actions").getByRole("button", { name: "搜索", exact: true });
  await searchTrigger.click(); const search = page.getByRole("dialog", { name: "全局搜索", exact: true });
  await expect(search.getByRole("textbox", { name: "全局搜索词" })).toBeFocused();
  await expectFocusCycle(page, search); await page.keyboard.press("Escape"); await expect(searchTrigger).toBeFocused();

  const settings = page.getByRole("button", { name: "账号与设置", exact: true });
  await settings.click(); await page.getByRole("menuitem", { name: "登录设备", exact: true }).click();
  const devices = page.getByRole("dialog", { name: "登录设备", exact: true });
  await expect(devices.getByText("当前设备", { exact: true })).toBeVisible();
  await expectFocusCycle(page, devices); await page.keyboard.press("Escape"); await expect(settings).toBeFocused();
  const version = await page.getByLabel("应用版本", { exact: true }).innerText();
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    if (width <= 950) {
      const navigation = page.getByRole("button", { name: "显示导航", exact: true });
      await expect(navigation.locator("svg")).toHaveClass(/lucide-menu/);
      await navigation.click(); await expect(page.locator(".workspace")).toHaveClass(/show-sidebar/);
    }
    await settings.click();
    const menuItems = await page.getByRole("menu").getByRole("menuitem").allTextContents();
    expect(menuItems.slice(-3)).toEqual(["登录设备", "关于应用", "退出登录"]);
    const aboutItem = page.getByRole("menuitem", { name: "关于应用", exact: true });
    await expect(aboutItem.locator("svg")).toHaveClass(/lucide-info/);
    await aboutItem.click();
    const about = page.getByRole("dialog", { name: "关于应用", exact: true });
    await expect(about.getByText("Cloud Notebook", { exact: true })).toBeVisible();
    await expect(about.getByText(version, { exact: true })).toBeVisible();
    await expect(about.getByRole("img")).toHaveAttribute("src", "/icon.png");
    for (const preset of ["compact", "standard", "large"]) {
      await page.locator("html").evaluate((html, value) => html.setAttribute("data-ui-font-size", value), preset);
      for (const dark of [false, true]) {
        await page.locator("html").evaluate((html, enabled) => html.classList.toggle("dark", enabled), dark);
        await expect(about).toHaveCSS("background-color", dark ? "rgb(37, 40, 45)" : "rgb(246, 245, 243)");
        expect(await about.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
        if (preset === "standard" && [1440, 390].includes(width)) await page.screenshot({ path: testInfo.outputPath(`about-${width}-${dark ? "dark" : "light"}.png`) });
      }
    }
    await expectFocusCycle(page, about);
    expect(await about.evaluate((element) => { const box = element.getBoundingClientRect(); return box.x >= 0 && box.right <= innerWidth; })).toBe(true);
    await page.keyboard.press("Escape"); await expect(about).toHaveCount(0); await expect(settings).toBeFocused();
    await settings.click(); await aboutItem.click();
    await about.getByRole("button", { name: "完成", exact: true }).click(); await expect(settings).toBeFocused();
    if (width <= 950) await page.getByRole("button", { name: "关闭导航", exact: true }).click();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator("html").evaluate((html) => { html.setAttribute("data-ui-font-size", "standard"); html.classList.remove("dark"); });
  expect((await (await page.request.get(`/api/pages/${note.id}`)).json()).page.content).toContain("仍需保留的正文");

  await page.locator(".notebook-editor").fill("恢复前的修改");
  await page.locator(".editor-actions").getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.locator(".save-saved")).toBeVisible();
  await historyTrigger.click();
  const { snapshots } = await (await page.request.get(`/api/pages/${note.id}/snapshots`)).json();
  const { snapshot } = await (await page.request.get(`/api/pages/${note.id}/snapshots/${snapshots[0].id}`)).json();
  await history.getByRole("button", { name: "恢复", exact: true }).first().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "恢复版本", exact: true }).click();
  await expect(history).toHaveCount(0);
  await expect(page.getByRole("region", { name: "文档工作区", exact: true })).toBeFocused();
  expect((await (await page.request.get(`/api/pages/${note.id}`)).json()).page.content).toBe(snapshot.content);
});

test("password icons and registration errors follow themes and pending controls show a shared disabled state", async ({ page, baseURL }) => {
  await page.goto("/login");
  for (const dark of [false, true]) {
    await page.locator("html").evaluate((element, enabled) => element.classList.toggle("dark", enabled), dark);
    await expectSemanticColor(page.getByRole("button", { name: "显示密码", exact: true }), "--ui-text-muted");
  }
  const headers = { Origin: baseURL! }, password = process.env.E2E_ADMIN_PASSWORD;
  if (!password) throw new Error("Disposable E2E_ADMIN_PASSWORD required");
  let response = await page.request.post("/api/auth/login", { headers, data: { username: "admin", password } }); expect(response.ok()).toBe(true);
  if ((await response.json()).user.mustChangePassword) {
    expect((await page.request.post("/api/auth/change-password", { headers, data: { password, confirmPassword: password } })).ok()).toBe(true);
    response = await page.request.post("/api/auth/login", { headers, data: { username: "admin", password } }); expect(response.ok()).toBe(true);
  }
  await page.goto("/admin/settings");
  let release!: () => void; const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/settings", async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    await gate; await route.fulfill({ status: 503, json: { error: "模拟设置失败" } });
  });
  const toggle = page.getByRole("switch", { name: "允许新用户注册" });
  const original = await toggle.getAttribute("aria-checked"); await toggle.click();
  await expect(toggle).toBeDisabled(); await expect(toggle).toHaveCSS("opacity", "0.55"); await expect(toggle).toHaveCSS("cursor", "not-allowed");
  const error = page.locator('.registration-setting [role="alert"]');
  release(); await expect(error).toHaveText("模拟设置失败"); await expect(toggle).toHaveAttribute("aria-checked", original!);
  await expect(toggle).toBeEnabled();
  for (const dark of [false, true]) {
    await page.locator("html").evaluate((element, enabled) => element.classList.toggle("dark", enabled), dark);
    await expectSemanticColor(error, "--ui-text-danger");
  }
});
