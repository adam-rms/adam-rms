import { test, expect } from "../fixtures";
import { BASE_URL } from "../env";

/**
 * The libraries and the typeface every logged-in page uses (jQuery, Bootstrap, Font Awesome and so on, loaded by
 * src/assets/template.twig) come from this server, in src/static-assets/npm, so that a server on a network
 * with no internet connection still works.
 */
test("a logged-in page gets its libraries from this server, and works with every other site unreachable", async ({ page }) => {
  const outside: string[] = [];
  const missing: string[] = [];
  const served: string[] = [];
  // Routes added to the page run before the CDN cache the fixture set up, so nothing outside is reachable from here on
  await page.route(/^https?:\/\//, (route) => {
    const url = route.request().url();
    if (url.startsWith(BASE_URL)) return route.fallback();
    outside.push(url);
    return route.abort("internetdisconnected");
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
      bootstrap: typeof w.jQuery?.fn?.modal,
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
    bootstrap: "function",
    bootbox: "function",
    overlayScrollbars: "function",
    pace: "function",
    slick: "function",
    sweetAlert: "function",
    moment: "2.24.0",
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
