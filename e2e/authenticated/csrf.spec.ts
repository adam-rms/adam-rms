import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import type { Page } from "@playwright/test";
import { test as uiTest } from "../fixtures";
import { BASE_URL, PHP_BINARY, PORT, SERVER_ENV, TEST_USER } from "../env";
import { csrfTokenIn, dbQuery, expect, newSession, test } from "../tenants";

/**
 * Cross-site request forgery: a browser adds the session cookie to a request whichever site started it, so the API
 * refuses one that relies on the cookie unless it carries the token this site's pages are given (api/apiHeadSecure.php).
 */

const apiDir = path.join(__dirname, "..", "..", "src", "api");
/** Opened as a link or an image, so they can't send the token. Only add one that changes nothing, or that checks the request another way. */
const EXEMPT = ["account/oauth-link/google.php", "account/oauth-link/microsoft.php", "assets/export.php", "file/avatarGen.php"];
const endpoints = (fs.readdirSync(apiDir, { recursive: true }) as string[])
  .map((file) => file.split(path.sep).join("/"))
  .filter((file) => file.endsWith(".php") && file !== "apiHeadSecure.php")
  .map((file) => ({ file, code: fs.readFileSync(path.join(apiDir, file), "utf8") }))
  .filter(({ code }) => code.includes("apiHeadSecure.php"));

const archived = (id: number) => dbQuery<{ clients_archived: number }>("SELECT clients_archived FROM clients WHERE clients_id = ?", [id])[0].clients_archived;
const setArchived = (id: number, value: number) => dbQuery("UPDATE clients SET clients_archived = ? WHERE clients_id = ?", [value, id]);

test("only the endpoints that need to be are exempt", () => {
  expect(endpoints.length).toBeGreaterThan(100);
  expect(endpoints.filter(({ code }) => code.includes("CSRF_EXEMPT")).map(({ file }) => file).sort()).toEqual(EXEMPT);
});

test("every other endpoint refuses a request that has the session cookie but not the token", async ({ asA }) => {
  test.slow();
  const wrong: string[] = [];
  for (const { file } of endpoints.filter(({ file }) => !EXEMPT.includes(file))) {
    for (const [name, response] of [
      ["GET", await asA.request.get(`/api/${file}`, { maxRedirects: 0 })],
      ["POST", await asA.request.post(`/api/${file}`, { maxRedirects: 0 })],
      ["wrong token", await asA.request.post(`/api/${file}`, { headers: { "X-CSRF-Token": "0".repeat(64) }, maxRedirects: 0 })],
    ] as const) {
      if (response.status() !== 403 || (await response.json()).error.code !== "CSRF") wrong.push(`${name} ${file}: ${response.status()}`);
    }
  }
  expect(wrong).toEqual([]);
});

test("someone who isn't logged in is still told so", async ({ request }) => {
  const response = await request.post("/api/clients/archive.php");
  expect(response.status()).toBe(200);
  expect((await response.json()).error.message).toContain("AUTH FAIL");
});

test("the app, which sends its JWT rather than the cookie, doesn't need the token", async ({ playwright, tenants: { a, password } }) => {
  // With DEV_MODE on, as the suite's server has it, app logins are refused, so this needs a server without it
  const url = `http://127.0.0.1:${Number(PORT) + 3000}`;
  const server = spawn(PHP_BINARY, ["-S", url.replace("http://", ""), "-t", path.resolve(apiDir, "..")], { env: { PATH: process.env.PATH ?? "", ...SERVER_ENV, DEV_MODE: "false" }, stdio: "ignore" });
  const app = await playwright.request.newContext();
  const browser = await playwright.request.newContext({ baseURL: BASE_URL });
  try {
    await expect(async () => expect((await app.get(`${url}/api/onlineCheck.php`)).status()).toBe(200)).toPass({ timeout: 15_000 });
    // As the app logs in: it opens this page in a browser, and is sent back the JWT
    await browser.get("/login/?app-oauth");
    const login = await (await browser.post("/api/login/login.php", { form: { formInput: a.users.full.email, password } })).json();
    const jwt = new URL(login.response.redirect).searchParams.get("token")!;
    expect(jwt).toBeTruthy();
    // On its own, and from a browser that is also logged in to the website, which sends the cookie as well
    await browser.get("/login/?logout");
    await newSession(browser, a.users.full.email, password);
    const list = `${url}/api/instances/list.php`;
    for (const context of [app, browser]) {
      for (const response of [await context.post(list, { form: { jwt } }), await context.post(list, { data: { jwt } }), await context.get(list, { params: { jwt } })]) {
        expect(await response.json()).toMatchObject({ result: true });
      }
      const edit = await context.post(`${url}/api/maintenance/job/changeName.php`, { form: { jwt, maintenanceJobs_id: a.maintenanceJobId, maintenanceJobs_title: `${a.marker} job` } });
      expect(edit.status()).toBe(200);
    }
    // Control: the cookie alone is refused here too, and a JWT that isn't valid doesn't fall back to it
    expect((await browser.post(list)).status()).toBe(403);
    expect(await (await browser.post(list, { form: { jwt: `${jwt}x` } })).text()).not.toContain(a.marker);
  } finally {
    server.kill();
    await app.dispose();
    await browser.dispose();
  }
});

test("the token isn't written to the usage log", async ({ asA, tenants: { a } }) => {
  setArchived(a.clientId, 0);
  const response = await asA.request.post("/api/clients/archive.php", { form: { clients_id: a.clientId, csrf_token: asA.csrfToken! } });
  expect((await response.json()).result).toBe(true);
  setArchived(a.clientId, 0);
  const [event] = dbQuery<{ payload: string }>("SELECT analyticsEvents_payload payload FROM analyticsEvents WHERE analyticsEvents_path = '/api/clients/archive.php' ORDER BY analyticsEvents_id DESC LIMIT 1");
  expect(event.payload).toContain("clients_id");
  expect(event.payload).not.toContain(asA.csrfToken);
});

test("the server configuration page doesn't save a form without the token", async ({ playwright }) => {
  const request = await playwright.request.newContext({ baseURL: BASE_URL });
  const admin = await newSession(request, TEST_USER.email, TEST_USER.password);
  const names = () => dbQuery("SELECT config_value FROM config WHERE config_key = 'PROJECT_NAME'");
  const before = names();
  const response = await admin.request.post("/server/config.php", { form: { PROJECT_NAME: "Forged name", changingConfigUsingConfigFormTwig: "true" } });
  expect(response.status()).toBe(403);
  expect(await response.text()).toContain("Nothing was saved");
  expect(names()).toEqual(before);
  await request.dispose();
});

uiTest.describe("in a browser", () => {
  /** Opens another site's page while logged in, and waits for what it does to reach the API */
  async function visit(page: Page, url: string, html: string) {
    await page.context().route(url, (route) => route.fulfill({ contentType: "text/html", body: html }));
    await page.goto(url);
    const [request] = await Promise.all([page.waitForRequest(/\/api\/clients\/archive\.php/), page.click("#go")]);
    const response = (await request.response())!;
    // The cookie has to have been sent, or this would only show that the browser stopped the request
    expect((await request.allHeaders()).cookie).toContain("PHPSESSID=");
    return response;
  }
  /** A client in the business the page is logged in to */
  async function client(page: Page) {
    const { result, response } = await page.evaluate(() => (window as any).$.ajax({ url: "/api/clients/new.php", type: "POST", data: { clients_name: "CSRF client" } }));
    expect(result).toBe(true);
    return Number(response.clients_id);
  }

  uiTest("a link on another site can't change anything", async ({ page }) => {
    const id = await client(page);
    const response = await visit(page, "http://elsewhere.example/", `<a id="go" href="${BASE_URL}/api/clients/archive.php?clients_id=${id}">Win a prize</a>`);
    expect(response.status()).toBe(403);
    expect(archived(id)).toBe(0);
  });

  uiTest("nor can a form on a neighbouring site, which the cookie's SameSite setting doesn't cover", async ({ page }) => {
    const id = await client(page);
    // Another port on the same host is the same site, as another subdomain of the same domain would be
    const response = await visit(page, "http://127.0.0.1:9/", `<form method="post" action="${BASE_URL}/api/clients/archive.php"><input name="clients_id" value="${id}"><button id="go">Go</button></form>`);
    expect(response.status()).toBe(403);
    expect(archived(id)).toBe(0);
  });

  uiTest("a page left open since an earlier login says it is out of date, without reloading", async ({ page }) => {
    await page.evaluate(() => {
      (window as any).csrfToken = "0".repeat(64);
      (window as any).stillHere = true;
      (window as any).ajaxcall("instances/list.php", {}, null);
    });
    await expect(page.locator(".bootbox")).toHaveCount(1);
    await expect(page.locator(".bootbox")).toContainText("This page is out of date");
    await page.locator(".bootbox .bootbox-accept").click();
    await expect(page.locator(".bootbox")).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).stillHere)).toBe(true);
  });

  uiTest("a server admin can log in as another user from the users page, and go back", async ({ page }) => {
    const [user] = dbQuery<{ email: string }>("SELECT users_email email FROM users WHERE users_username = 'e2e_tenant_a_limited'");
    await page.goto("/server/users.php", { waitUntil: "domcontentloaded" });
    await page.locator("#userTable_filter input").fill(user.email);
    const row = page.locator("#userTable tbody tr", { hasText: user.email });
    await expect(page.locator("#userTable tbody tr")).toHaveCount(1);
    await row.getByTitle("Login as User").click();
    const back = page.getByRole("button", { name: "Back to Admin" });
    await expect(back).toBeVisible();
    await back.click();
    await expect(page.getByRole("link", { name: "Logout" })).toBeVisible();
    await page.goto("/user.php", { waitUntil: "domcontentloaded" });
    expect(await page.content()).toContain(TEST_USER.email);
  });

  uiTest("the scripts that don't use jQuery send the token too", async ({ page }) => {
    // Neither gets as far as storing anything: only what the browser sends to the API matters here
    const settings = { FILES_ENABLED: "Enabled", FILES_STORAGE_DRIVER: "S3", AWS_S3_BUCKET: "e2e-bucket" };
    const before = dbQuery<{ config_key: string; config_value: string }>("SELECT config_key, config_value FROM config WHERE config_key IN (?, ?, ?)", Object.keys(settings));
    for (const [key, value] of Object.entries(settings)) dbQuery("REPLACE INTO config (config_key, config_value) VALUES (?, ?)", [key, value]);
    try {
      const tokenSent = async (url: RegExp, action: () => Promise<unknown>) => {
        await page.route(url, (route) => route.fulfill({ json: { result: false, error: { message: "Stopped by the test" } } }));
        const [request] = await Promise.all([page.waitForRequest(url), action()]);
        return (await request.allHeaders())["x-csrf-token"];
      };
      await page.goto("/user.php", { waitUntil: "domcontentloaded" });
      const token = csrfTokenIn(await page.content());
      expect(token).toBeTruthy();
      await page.getByRole("link", { name: "Profile Picture" }).click();
      await page.locator("#profilepicture .uppy-Dashboard-input").first().setInputFiles({ name: "Me.png", mimeType: "image/png", buffer: Buffer.from("e2e") });
      expect(await tokenSent(/generateSignatureUppy\.php/, () => page.locator("#profilepicture .uppy-StatusBar-actionBtn--upload").click())).toBe(token);

      const instance = await page.evaluate(() => (window as any).$.ajax({ url: "/api/instances/list.php", type: "POST" }));
      const [project] = dbQuery<{ id: number }>(
        `SELECT projects_id id FROM projects JOIN instances USING (instances_id) WHERE projects_deleted = 0 AND instances_storageEnabled = 1 AND instances_id IN (${instance.response.map((i: any) => Number(i.instances_id)).join(",") || 0}) LIMIT 1`,
      );
      expect(project).toBeTruthy();
      page.on("dialog", (dialog) => dialog.dismiss());
      expect(await tokenSent(/uploadProjectInvoice\.php/, () => page.goto(`/project/projectInvoice.php?pdf=true&type=quote&id=${project.id}`))).toBe(token);
    } finally {
      for (const key of Object.keys(settings)) dbQuery("DELETE FROM config WHERE config_key = ?", [key]);
      for (const row of before) dbQuery("INSERT INTO config (config_key, config_value) VALUES (?, ?)", [row.config_key, row.config_value]);
    }
  });
});
