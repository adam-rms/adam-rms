import { execFileSync } from "child_process";
import path from "path";
import { test, expect } from "@playwright/test";
import { blockOtherSites } from "../offline";
import { BASE_URL, PHP_BINARY } from "../env";
import { login } from "../fixtures";
import { dbQuery } from "../tenants";

/** The Content-Security-Policy header (off unless CSP_ENABLED is Enabled) and the flags on the session cookie. */

const CONFIG_KEYS = ["CSP_ENABLED", "CSP_EXTRA_SOURCES", "AWS_S3_BUCKET", "AWS_S3_BROWSER_ENDPOINT", "CLOUDFLARE_IMAGE_TRANSFORM_DOMAIN"];
const setConfig = (values: Record<string, string>) => {
  for (const [key, value] of Object.entries(values)) dbQuery("REPLACE INTO config (config_key, config_value) VALUES (?, ?)", [key, value]);
};
const clearConfig = () => dbQuery(`DELETE FROM config WHERE config_key IN (${CONFIG_KEYS.map(() => "?").join(",")})`, CONFIG_KEYS);

test.afterEach(() => {
  clearConfig();
  setConfig({ ROOTURL: BASE_URL });
});

/** The header as { directive: [sources] } */
async function policy(request: import("@playwright/test").APIRequestContext) {
  const header = (await request.get("/login/")).headers()["content-security-policy"];
  expect(header).toBeTruthy();
  return {
    header,
    directives: Object.fromEntries(
      header
        .split(";")
        .filter((directive) => directive.trim())
        .map((directive) => [directive.trim().split(" ")[0], directive.trim().split(" ").slice(1)]),
    ) as Record<string, string[]>,
  };
}

test.describe("Content-Security-Policy", () => {
  test("isn't sent unless it has been enabled", async ({ request }) => {
    expect((await request.get("/login/")).headers()["content-security-policy"]).toBeUndefined();
  });

  test("allows nothing that only the hosted service used", async ({ request }) => {
    // Empty rows, so storage settings in the environment (the devcontainer sets CONFIG_AWS_S3_*) aren't used
    setConfig({ CSP_ENABLED: "Enabled", AWS_S3_BUCKET: "", CLOUDFLARE_IMAGE_TRANSFORM_DOMAIN: "" });
    const { header, directives } = await policy(request);
    for (const host of ["adam-rms.com", "stripe.com", "cloudflareinsights.com", "sentry.io", "clarity.ms", "amazonaws.com", "r2.cloudflarestorage.com"]) expect(header).not.toContain(host);
    // Every library and font is served from this installation, so no CDN is allowed
    for (const host of ["cdnjs.cloudflare.com", "fonts.googleapis.com", "fonts.gstatic.com"]) expect(header).not.toContain(host);
    expect(directives["script-src"]).toEqual(["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://www.youtube.com", "https://*.ytimg.com"]);
    expect(directives["style-src"]).toEqual(["'unsafe-inline'", "'self'"]);
    expect(directives["font-src"]).toEqual(["'self'", "data:"]);
    expect(directives["img-src"]).toEqual(["'self'", "data:", "blob:", "https://*.ytimg.com"]);
    expect(directives["default-src"]).toEqual(["'none'"]);
    expect(directives["frame-src"]).toEqual(["https://www.youtube.com"]);
    expect(directives["connect-src"]).toEqual(["'self'"]);
  });

  test("allows the extra sources set in config, and ignores anything that isn't a host", async ({ request }) => {
    // Straight into the table, as an environment variable would be: nothing has validated it
    setConfig({ CSP_ENABLED: "Enabled", CSP_EXTRA_SOURCES: "https://analytics.example.com, https://*.example.org:8443\ncdn.example.net 'unsafe-hashes' https://evil.example/path;script-src data: *" });
    const { header, directives } = await policy(request);
    for (const directive of ["script-src", "style-src", "font-src", "img-src", "connect-src", "frame-src"]) {
      expect(directives[directive]).toEqual(expect.arrayContaining(["https://analytics.example.com", "https://*.example.org:8443", "cdn.example.net"]));
    }
    expect(header).not.toContain("evil.example");
    expect(header).not.toContain("unsafe-hashes");
    expect(directives["script-src"]).not.toContain("*");
    expect(directives["script-src"]).not.toContain("data:");
    expect(directives["frame-ancestors"]).toEqual(["'self'"]);
    expect(header).not.toContain("adam-rms.com");
  });

  test("allows the configured file storage, whoever provides it", async ({ request }) => {
    setConfig({ CSP_ENABLED: "Enabled", AWS_S3_BUCKET: "e2e-bucket", AWS_S3_BROWSER_ENDPOINT: "http://minio.example:9000/", CLOUDFLARE_IMAGE_TRANSFORM_DOMAIN: "https://images.example.com" });
    const { header, directives } = await policy(request);
    for (const directive of ["img-src", "connect-src"]) {
      expect(directives[directive]).toEqual(expect.arrayContaining(["http://minio.example:9000", "http://e2e-bucket.minio.example:9000", "https://images.example.com"]));
    }
    expect(directives["script-src"]).not.toContain("http://minio.example:9000");
    expect(header).not.toContain("amazonaws.com");
  });

  test("the settings form only accepts hosts as extra sources", () => {
    const verify = (value: string) => JSON.parse(execFileSync(PHP_BINARY, ["-r", `require "src/common/libs/Config/configStructureArray.php"; echo json_encode($configStructureArray["CSP_EXTRA_SOURCES"]["form"]["verifyMatch"]($argv[1], []));`, value], { cwd: path.resolve(__dirname, "../.."), encoding: "utf8" }));
    expect(verify("https://a.example.com,  https://*.example.org:8443\nlocalhost:9000")).toEqual({ valid: true, value: "https://a.example.com https://*.example.org:8443 localhost:9000", error: "" });
    expect(verify("")).toMatchObject({ valid: true, value: "" });
    for (const bad of ["https://a.example.com/path", "'unsafe-inline'", "https://a.example.com; script-src *", "*", "data:"]) expect(verify(bad).valid, bad).toBe(false);
  });

  test("doesn't block anything the login page and dashboard load", async ({ page }) => {
    setConfig({ CSP_ENABLED: "Enabled" });
    const violations: string[] = [];
    page.on("console", (message) => {
      if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
    });
    await blockOtherSites(page.context());
    await login(page);
    await expect(page.locator("body")).toBeVisible();
    await page.waitForLoadState("load");
    expect(violations).toEqual([]);
  });
});

test.describe("the session cookie", () => {
  const sessionCookie = async (request: import("@playwright/test").APIRequestContext) => {
    const cookie = (await request.get("/login/", { maxRedirects: 0 })).headersArray().find((header) => header.name.toLowerCase() === "set-cookie" && header.value.startsWith("PHPSESSID="));
    expect(cookie).toBeTruthy();
    return cookie!.value.split(";").map((part) => part.trim().toLowerCase());
  };

  test("can't be read by scripts or sent with other sites' requests", async ({ request }) => {
    const flags = await sessionCookie(request);
    expect(flags).toContain("httponly");
    expect(flags).toContain("samesite=lax");
    expect(flags).toContain("path=/");
    expect(flags).toContain("max-age=43200");
    expect(flags).not.toContain("secure"); // The tests run over plain HTTP, where a Secure cookie would never come back
  });

  test("is only sent over HTTPS when the installation's address is HTTPS", async ({ request }) => {
    setConfig({ ROOTURL: "https://rms.example.com" });
    expect(await sessionCookie(request)).toContain("secure");
  });

  test("still carries a login", async ({ page }) => {
    await blockOtherSites(page.context());
    await login(page);
    const cookie = (await page.context().cookies()).find((c) => c.name === "PHPSESSID");
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", secure: false });
    expect(await page.evaluate(() => document.cookie)).not.toContain("PHPSESSID");
    expect((await (await page.request.post("/api/account/basicDetails.php")).json()).error?.message ?? "").not.toContain("AUTH FAIL");
  });
});
