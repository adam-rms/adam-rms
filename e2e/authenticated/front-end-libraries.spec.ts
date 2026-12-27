import type { Page } from "@playwright/test";
import { test, expect, login } from "../fixtures";
import { BASE_URL } from "../env";
import { blockOtherSites } from "../offline";
import { dbQuery, seedTenants, test as tenantTest } from "../tenants";

/**
 * The libraries and the typeface every logged-in page uses (jQuery, Bootstrap, Font Awesome and so on, loaded by
 * src/assets/template.twig) come from this server, in src/static-assets/npm, so that a server on a network
 * with no internet connection still works.
 */
test("a logged-in page gets its libraries from this server, and works with every other site unreachable", async ({ page }) => {
  const outside: string[] = [];
  const missing: string[] = [];
  const served: string[] = [];
  // The fixture has already made every other site unreachable (../offline.ts)
  page.on("request", (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(BASE_URL)) outside.push(request.url());
  });
  page.on("response", (response) => {
    if (!response.url().startsWith(`${BASE_URL}/static-assets/`)) return;
    (response.status() === 200 ? served : missing).push(response.url().slice(BASE_URL.length));
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // The clients page loads nothing beyond what the template does
  await page.goto("/clients.php", { waitUntil: "load" });
  await expect(page.locator(".main-sidebar")).toBeVisible();

  expect(errors).toEqual([]);
  expect(missing).toEqual([]);
  expect(outside).toEqual([]);

  const loaded = await page.evaluate(() => {
    const w = window as any;
    return {
      jQuery: w.jQuery?.fn?.jquery,
      bootstrap: w.jQuery?.fn?.modal?.Constructor?.VERSION,
      bootbox: typeof w.bootbox?.confirm,
      overlayScrollbars: typeof w.OverlayScrollbars,
      pace: typeof w.Pace?.start,
      slick: typeof w.jQuery?.fn?.slick,
      sweetAlert: typeof w.Swal?.fire,
      moment: w.moment?.version,
      dateRangePicker: typeof w.jQuery?.fn?.daterangepicker,
      select2: typeof w.jQuery?.fn?.select2,
    };
  });
  expect(loaded).toEqual({
    jQuery: "3.8.0",
    bootstrap: "4.6.2",
    bootbox: "function",
    overlayScrollbars: "function",
    pace: "function",
    slick: "function",
    sweetAlert: "function",
    moment: "2.31.0",
    dateRangePicker: "function",
    select2: "function",
  });

  // The icons are a font that Font Awesome's stylesheet fetches from beside itself
  await page.evaluate(() => document.fonts.ready);
  expect(served.some((url) => /\/static-assets\/npm\/fontawesome-free\/[^/]+\/webfonts\/fa-solid-900\.woff2$/.test(url))).toBe(true);
  const icon = page.locator(".main-sidebar .nav-icon").first();
  expect(await icon.evaluate((element) => getComputedStyle(element, "::before").fontFamily)).toContain("Font Awesome 5");
  expect(await page.evaluate(() => document.fonts.check('900 16px "Font Awesome 5 Free"'))).toBe(true);

  // So is the typeface, Source Sans Pro, which used to come from Google Fonts
  expect(served.some((url) => /\/static-assets\/npm\/source-sans-pro\/[^/]+\/files\/source-sans-pro-latin-400-normal\.woff2$/.test(url))).toBe(true);
  expect(await page.locator("body").evaluate((element) => getComputedStyle(element).fontFamily)).toMatch(/^"?Source Sans Pro"?,/);
  for (const style of ["300", "400", "italic 400", "700"]) {
    expect(await page.evaluate((font) => document.fonts.load(font).then((faces) => faces.length), `${style} 16px "Source Sans Pro"`), style).toBeGreaterThan(0);
  }
});

test("SweetAlert2 is a release without the code that blocks the page on some sites", async ({ page }) => {
  // 8.19.1 to 11.22.3 block the page and play audio from another site for Russian-language browsers on .ru and .su
  // addresses (GHSA-8jh9-wqpf-q52c). The app used to load 8.19.1
  await page.goto("/clients.php", { waitUntil: "domcontentloaded" });
  const src = await page.locator('script[src*="/sweetalert2/"]').getAttribute("src");
  const script = await (await page.request.get(src!)).text();
  expect(script).toContain("Swal");
  expect(script).not.toContain("swal-initiation");
  expect(script).not.toMatch(/createElement\("audio"\)/);
});

/** Opens a page with every other site unreachable, and returns what it asked other sites for and what this server didn't have */
async function open(page: Page, url: string) {
  const outside: string[] = [];
  const missing: string[] = [];
  const errors: string[] = [];
  await blockOtherSites(page.context());
  page.on("request", (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(BASE_URL)) outside.push(request.url());
  });
  page.on("response", (response) => {
    if (response.url().startsWith(`${BASE_URL}/static-assets/`) && response.status() !== 200) missing.push(response.url().slice(BASE_URL.length));
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url, { waitUntil: "load" });
  const loaded = await page.evaluate(() => {
    const w = window as any;
    return { jQuery: w.jQuery?.fn?.jquery, bootstrap: w.jQuery?.fn?.modal?.Constructor?.VERSION };
  });
  return { outside, missing, errors, loaded };
}

tenantTest("the login page gets its libraries from this server", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  expect(await open(page, "/login/")).toEqual({ outside: [], missing: [], errors: [], loaded: { jQuery: "3.8.0", bootstrap: "4.6.2" } });
  await expect(page.locator("#emailInput")).toBeVisible();
  // Its styles are Bootstrap's own stylesheet, not the theme's
  expect(await page.getByRole("button", { name: "Login" }).evaluate((element) => getComputedStyle(element).display)).toBe("inline-block");
  await context.close();
});

tenantTest("a business's public vacancies page gets its libraries from this server", async ({ browser, tenants: { a } }) => {
  dbQuery("UPDATE instances SET instances_publicConfig = ? WHERE instances_id = ?", [JSON.stringify({ enabled: true, enableVacancies: true }), a.instanceId]);
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    expect(await open(page, `/public/embed/jobs.php?i=${a.instanceId}`)).toEqual({ outside: [], missing: [], errors: [], loaded: { jQuery: "3.8.0", bootstrap: "4.6.2" } });
    await context.close();
  } finally {
    seedTenants();
  }
});


/**
 * The libraries that single pages load. These tests use what AdamRMS uses of each, so that an upgrade which
 * changes it is noticed.
 */
tenantTest.describe("the libraries that single pages load", () => {
  tenantTest.beforeEach(async ({ page, tenants: { a, password } }) => {
    await blockOtherSites(page.context());
    await login(page, a.users.full.email, password);
  });

  tenantTest("DataTables sorts and searches the users table", async ({ page, tenants: { a } }) => {
    await page.goto("/instances/users.php", { waitUntil: "load" });
    expect(await page.evaluate(() => (window as any).jQuery.fn.dataTable.version)).toBe("1.13.11");
    const rows = page.locator("#userTable tbody tr");
    await expect(page.locator("#userTable_info")).toContainText("Showing 1 to");
    const before = await rows.count();
    expect(before).toBeGreaterThan(1);
    await page.locator("#userTable_filter input").fill(a.users.full.email);
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(a.users.full.email);
    await page.locator("#userTable_filter input").fill("");
    await expect(rows).toHaveCount(before);
  });

  tenantTest("jQuery UI makes the project statuses list sortable", async ({ page }) => {
    await page.goto("/instances/projectStatuses.php", { waitUntil: "load" });
    expect(await page.evaluate(() => (window as any).jQuery.ui.version)).toBe("1.14.2");
    await expect(page.locator("#pageListSortable.ui-sortable")).toBeVisible();
    const order = await page.evaluate(() => (window as any).jQuery("#pageListSortable").sortable("toArray", { attribute: "value" }));
    expect(order.length).toBeGreaterThan(1);
  });

  tenantTest("Summernote edits a page's text, and its toolbar icons come from this server", async ({ page, tenants: { a } }) => {
    const fonts: string[] = [];
    page.on("response", (response) => {
      if (/\/static-assets\/npm\/summernote\/.*\/font\//.test(response.url())) fonts.push(`${response.status()}`);
    });
    await page.goto(`/cms/edit.php?p=${a.cmsPageId}`, { waitUntil: "load" });
    expect(await page.evaluate(() => (window as any).jQuery.summernote.version)).toBe("0.10.1");
    expect(await page.evaluate(() => {
      const $ = (window as any).jQuery;
      $("#summernote").summernote("code", "<p>Hello <b>there</b></p>");
      return $("#summernote").summernote("code");
    })).toBe("<p>Hello <b>there</b></p>");
    expect(await page.locator(".note-editor .note-toolbar button").count()).toBeGreaterThan(10);
    await page.evaluate(() => document.fonts.load('16px "summernote"'));
    expect(await page.evaluate(() => document.fonts.check('16px "summernote"'))).toBe(true);
    expect(fonts).toEqual(["200"]);
  });

  tenantTest("a dialog shows text from the server as text, not as HTML", async ({ page }) => {
    await page.goto("/clients.php", { waitUntil: "load" });
    const attack = `<img src=x onerror="window.ranScript = true"> & 'quoted' "text"`;
    expect(await page.evaluate((text) => (window as any).escapeHtml(text), attack)).toBe(
      "&lt;img src=x onerror=&quot;window.ranScript = true&quot;&gt; &amp; &#39;quoted&#39; &quot;text&quot;",
    );
    expect(await page.evaluate(() => [(window as any).escapeHtml(null), (window as any).escapeHtml(undefined), (window as any).escapeHtml(0)])).toEqual(["", "", "0"]);

    // The error a failed request shows comes from the server, and can repeat what somebody typed
    await page.route("**/api/made/up.php", (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ result: false, error: { code: null, message: attack } }) }),
    );
    await page.evaluate(() => (window as any).ajaxcall("made/up.php", {}, () => {}, false));
    const dialog = page.locator(".bootbox.modal");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".bootbox-body")).toContainText(attack);
    await expect(dialog.locator("img")).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).ranScript)).toBeUndefined();
  });

  tenantTest("a business name with script characters in it is only ever text on the barcode page", async ({ page, tenants: { a } }) => {
    const name = "Evil `${window.ranScript = true}` \\ <img src=x onerror=\"window.ranScript = true\">";
    dbQuery("UPDATE instances SET instances_name = ? WHERE instances_id = ?", [name, a.instanceId]);
    try {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto("/maintenance/barcode.php", { waitUntil: "load" });
      expect(errors).toEqual([]);
      expect(await page.evaluate(() => (window as any).ranScript)).toBeUndefined();
      // The page's own copy of the name is the name, escaped for HTML
      expect(await page.evaluate(() => {
        const holder = document.createElement("div");
        holder.innerHTML = (window as any).businessName;
        return [holder.textContent, holder.children.length];
      })).toEqual([name, 0]);

      // Names the server sends while scanning are shown as text too: the location label and a scanned asset's card
      const markup = '<img src=x onerror="window.ranScript = true">';
      await page.evaluate((text) => {
        const w = window as any;
        w.setScanLocation(1, text, "barcode");
        w.appendAssetToList({ assets_tag: text, assetTypes_name: text, assetCategoriesGroups_name: text, assetCategories_name: text, manufacturers_name: text, assetTypes_id: 1, assets_id: 1 }, text);
      }, markup);
      await expect(page.locator("#currentLocationText")).toHaveText(`Current Location: ${markup}`);
      await expect(page.locator("#assetsScannedList h2")).toHaveText(`${markup} ${markup}`);
      await expect(page.locator("#currentLocationText img, #assetsScannedList img")).toHaveCount(0);
      expect(await page.evaluate(() => (window as any).ranScript)).toBeUndefined();
      await page.evaluate(() => { for (const key of Object.keys(localStorage)) if (key.startsWith("adamrms-barcode-scan-location")) localStorage.removeItem(key); });
    } finally {
      // The seeding finds a business by its name, so the name has to go back before anything is seeded again
      dbQuery("UPDATE instances SET instances_name = ? WHERE instances_id = ?", [`${a.marker} Ltd`, a.instanceId]);
    }
  });

  tenantTest("Bootbox asks for a value and hands it back", async ({ page }) => {
    await page.goto("/clients.php", { waitUntil: "load" });
    await page.evaluate(() => {
      (window as any).bootbox.prompt({ title: "Name of the thing", value: "first", callback: (result: string | null) => ((window as any).answer = result) });
    });
    const dialog = page.locator(".bootbox.modal");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Name of the thing");
    await dialog.locator("input.bootbox-input").fill("second");
    await dialog.getByRole("button", { name: "OK" }).click();
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).answer)).toBe("second");
  });
});
