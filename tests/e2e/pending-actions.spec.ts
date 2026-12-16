import { test, expect } from "@playwright/test";

test.beforeEach(async ({ baseURL }) => {
  if (process.env.E2E_ALLOW_MUTATIONS !== "1" || baseURL !== "http://127.0.0.1:3002") throw new Error("Disposable 3002 server required");
});

for (const mode of ["login", "register"] as const) {
  test(`${mode} locks duplicate form submissions, explains pending work and recovers after failure`, async ({ page }, testInfo) => {
    await page.goto(`/${mode}`);
    await page.getByLabel("用户名", { exact: true }).fill(`pending_${Date.now()}`);
    await page.getByLabel("密码", { exact: true }).fill("BrowserTest12345");
    if (mode === "register") await page.getByLabel("确认密码", { exact: true }).fill("BrowserTest12345");
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let requests = 0;
    await page.route(`**/api/auth/${mode}`, async (route) => {
      requests++; await gate;
      await route.fulfill({ status: 503, json: { error: "模拟提交失败，请重试" } });
    });
    await page.locator("form").evaluate((form: HTMLFormElement) => { form.requestSubmit(); form.requestSubmit(); });
    const button = page.getByRole("button", { name: mode === "login" ? "登录中…" : "正在创建账号…", exact: true });
    await expect(button).toBeDisabled(); await expect(button).toHaveAttribute("aria-busy", "true");
    await expect.poll(() => requests).toBe(1);
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const preset of ["compact", "standard", "large"]) {
        await page.locator("html").evaluate((html, value) => html.setAttribute("data-ui-font-size", value), preset);
        for (const dark of [false, true]) {
          await page.locator("html").evaluate((html, enabled) => html.classList.toggle("dark", enabled), dark);
          await expect(button).toBeDisabled();
          expect(await button.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
          if (preset === "standard" && width === 390) await page.screenshot({ path: testInfo.outputPath(`pending-${mode}-${dark ? "dark" : "light"}.png`) });
        }
      }
    }
    release(); await expect(page.getByText("模拟提交失败，请重试", { exact: true })).toBeVisible();
    const retry = page.getByRole("button", { name: mode === "login" ? "登录" : "创建账号", exact: true });
    await expect(retry).toBeEnabled(); await expect(page.getByLabel("密码", { exact: true })).toHaveValue("BrowserTest12345");
    await retry.click(); await expect.poll(() => requests).toBe(2);
    await expect(retry).toBeEnabled();
  });
}

test("folder creation uses the shared blocking progress and permits retry after a failed request", async ({ page, baseURL }) => {
  const headers = { Origin: baseURL! }, password = "BrowserTest12345";
  expect((await page.request.post("/api/auth/register", { headers, data: { username: `folder_pending_${Date.now()}`, password, confirmPassword: password } })).ok()).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto("/app");
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let requests = 0;
  await page.route("**/api/folders", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    requests++; await gate; await route.fulfill({ status: 503, json: { error: "模拟新建失败" } });
  });
  const submit = async () => {
    await page.getByRole("button", { name: "新建", exact: true }).click();
    await page.getByRole("menuitem", { name: "新建文件夹", exact: true }).click();
    const form = page.getByRole("dialog", { name: "新建文件夹", exact: true });
    await form.getByRole("textbox", { name: "文件夹名称", exact: true }).fill("等待测试");
    await form.getByRole("button", { name: "创建", exact: true }).click();
  };
  await submit();
  const progress = page.getByRole("dialog", { name: "操作处理中", exact: true });
  await expect(progress.getByRole("status")).toHaveText("正在新建文件夹…");
  await page.keyboard.press("Escape"); await expect(progress).toBeVisible();
  expect(requests).toBe(1); release();
  await expect(progress).toHaveCount(0); await expect(page.getByText("模拟新建失败", { exact: true })).toBeVisible();
  await page.unroute("**/api/folders"); await submit();
  await expect(page.locator(".folder-name").filter({ hasText: "等待测试" })).toBeVisible();
});

test("successful login retains its lock until the form unmounts", async ({ page, baseURL }) => {
  const headers = { Origin: baseURL! }, password = "BrowserTest12345", username = `login_destination_${Date.now()}`;
  expect((await page.request.post("/api/auth/register", { headers, data: { username, password, confirmPassword: password } })).ok()).toBe(true);
  expect((await page.request.post("/api/auth/logout", { headers })).ok()).toBe(true);
  await page.goto("/login"); await page.getByLabel("用户名", { exact: true }).fill(username);
  await page.getByLabel("密码", { exact: true }).fill(password);
  let requests = 0;
  // Keep the successful login form mounted using a controlled same-document
  // destination. A blocked full navigation freezes the outgoing JS context.
  await page.route("**/api/auth/login", async (route) => {
    requests++;
    const response = await route.fetch(); expect(response.ok()).toBe(true);
    const result = await response.json();
    await route.fulfill({ response, json: { ...result, redirectTo: "/login#navigation-pending" } });
  });
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/login#navigation-pending$/);
  await expect(page.getByRole("button", { name: "登录中…", exact: true })).toBeDisabled();
  await page.locator("form").evaluate((form: HTMLFormElement) => { form.requestSubmit(); form.requestSubmit(); });
  expect(requests).toBe(1);
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "我的笔记本", exact: true })).toBeVisible();
});
