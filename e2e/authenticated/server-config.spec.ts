import { execFileSync, spawn, spawnSync, type ChildProcess } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { test, expect, dbQuery, newSession, seedTenants, type Session } from "../tenants";
import { APP_ENV, BASE_URL, PHP_BINARY, PORT, SERVER_ENV, TEST_USER } from "../env";

/**
 * Server configuration: where each setting's value comes from (an environment variable, then the config page, then
 * the default), and what the config page and the first-run setup form will save.
 *
 * The web server the suite uses has no config in its environment (e2e/env.ts). Tests that need some either run the
 * Config class from the command line (e2e/setup/config.php), or use a second web server started here with
 * CONFIG_ROOTURL set. Both use the same database.
 */

const REPO = path.resolve(__dirname, "../..");
type Setting = { value: unknown; source: string | null; type: string; environment: { name: string; variable: string | null; warnings: string[]; overridesStored: boolean } };

/** Runs e2e/setup/config.php with extra environment variables */
function config<T = any>(args: string[], env: Record<string, string> = {}): T {
  const clean = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("CONFIG_") && !name.startsWith("bCMS__")));
  return JSON.parse(execFileSync(PHP_BINARY, ["e2e/setup/config.php", ...args], { cwd: REPO, env: { ...clean, ...SERVER_ENV, ...env }, encoding: "utf8" }));
}
const build = (env: Record<string, string> = {}) => config<{ settings: Record<string, Setting>; missing: string[] }>(["build"], env);
/** What the config page would submit if nothing on it was changed: every field as the page shows it */
function unchangedForm(env: Record<string, string> = {}) {
  const form: Record<string, string> = {};
  for (const [key, setting] of Object.entries(build(env).settings)) {
    if (setting.environment.variable) continue; // Shown disabled, so the browser doesn't send it
    const hidden = setting.type === "secret" && setting.value !== null && setting.value !== false;
    form[key] = hidden || setting.value === null || setting.value === false ? "" : String(setting.value);
  }
  return form;
}
const stored = (key: string) => dbQuery<{ config_value: string }>("SELECT config_value FROM config WHERE config_key = ?", [key])[0]?.config_value;
const store = (key: string, value: string | undefined) => {
  dbQuery("DELETE FROM config WHERE config_key = ?", [key]);
  if (value !== undefined) dbQuery("INSERT INTO config (config_key, config_value) VALUES (?, ?)", [key, value]);
};
/** Runs the test with these config rows (undefined for no row), then puts back what was there */
async function withStored(values: Record<string, string | undefined>, run: () => unknown) {
  const before = Object.fromEntries(Object.keys(values).map((key) => [key, stored(key)]));
  for (const [key, value] of Object.entries(values)) store(key, value);
  try {
    await run();
  } finally {
    for (const [key, value] of Object.entries(before)) store(key, value);
  }
}

/** A second web server, which has CONFIG_ROOTURL in its environment */
const ENV_URL = `http://127.0.0.1:${Number(PORT) + 1000}`;
let envServer: ChildProcess;
let admin: Session;
let envAdmin: Session;
test.beforeAll(async ({ playwright }) => {
  seedTenants();
  envServer = spawn(PHP_BINARY, ["-S", ENV_URL.replace("http://", ""), "-t", "src"], { cwd: REPO, env: { PATH: process.env.PATH ?? "", ...SERVER_ENV, CONFIG_ROOTURL: ENV_URL }, stdio: "ignore" });
  const envRequest = await playwright.request.newContext({ baseURL: ENV_URL });
  await expect(async () => expect((await envRequest.get("/login/")).status()).toBe(200)).toPass({ timeout: 15_000 });
  admin = await newSession(await playwright.request.newContext({ baseURL: BASE_URL }), TEST_USER.email, TEST_USER.password);
  envAdmin = await newSession(envRequest, TEST_USER.email, TEST_USER.password);
  // A super admin's first page after logging in sends them to the list of businesses, to pick one for them
  for (const session of [admin, envAdmin]) await session.page("/server/config.php");
});
test.afterAll(() => {
  envServer?.kill();
});

test.describe("where a setting's value comes from", () => {
  test("an environment variable wins over a saved value, which wins over the default", async () => {
    await withStored({ PROJECT_NAME: undefined }, () => {
      expect(build().settings.PROJECT_NAME).toMatchObject({ value: "AdamRMS", source: "default" });
      store("PROJECT_NAME", "Saved RMS");
      expect(build().settings.PROJECT_NAME).toMatchObject({ value: "Saved RMS", source: "database" });
      const fromEnvironment = build({ CONFIG_PROJECT_NAME: "Env RMS" }).settings.PROJECT_NAME;
      expect(fromEnvironment).toMatchObject({ value: "Env RMS", source: "environment" });
      expect(fromEnvironment.environment).toMatchObject({ variable: "CONFIG_PROJECT_NAME", overridesStored: true });
      // An empty variable is the same as one that isn't set
      expect(build({ CONFIG_PROJECT_NAME: "" }).settings.PROJECT_NAME).toMatchObject({ value: "Saved RMS", source: "database" });
    });
  });

  test("a wrong ROOTURL saved in the database is put right by CONFIG_ROOTURL", async () => {
    // Before, a saved value won, and a wrong one locked everyone out
    await withStored({ ROOTURL: "http://wrong.invalid" }, async () => {
      const { status, body } = await envAdmin.page("/server/config.php");
      expect(status).toBe(200);
      expect(body).not.toContain("wrong.invalid");
      expect(body).toContain(`disabled data-config-environment="ROOTURL" value="${ENV_URL.replace(/:/g, "&#x3A;").replace(/\//g, "&#x2F;")}"`);
      expect(body).toContain("Set by the <code>CONFIG_ROOTURL</code> environment variable, so it can't be changed here. A different value saved here earlier is being ignored.");
      expect(body).not.toContain('name="ROOTURL"');
    });
  });

  test("every setting has a CONFIG_ variable, and the older names still work", () => {
    const env = {
      CONFIG_EMAILS_SMTP_USERNAME: "mailer", CONFIG_EMAILS_SMTP_PASSWORD: "smtp-secret", CONFIG_TIMEZONE: "Europe/Paris",
      CONFIG_AUTH_PROVIDERS_GOOGLE_KEYS_SECRET: "google-secret", bCMS__SendGridAPIKEY: "old-name-key", bCMS__SENTRYLOGIN: "https://key@sentry.invalid/1",
      CONFIG_EMAILS_FROM_EMAIL: "old-name@example.com", CONFIG_SIGNUP_ENABLED: "Disabled",
    };
    const { settings } = build(env);
    for (const [key, setting] of Object.entries(settings)) expect(setting.environment.name).toBe(`CONFIG_${key}`);
    expect(settings.EMAILS_SMTP_USERNAME).toMatchObject({ value: "mailer", source: "environment" });
    expect(settings.EMAILS_SMTP_PASSWORD).toMatchObject({ value: "smtp-secret", source: "environment" });
    expect(settings.TIMEZONE).toMatchObject({ value: "Europe/Paris", source: "environment" });
    expect(settings.AUTH_PROVIDERS_GOOGLE_KEYS_SECRET).toMatchObject({ value: "google-secret", source: "environment" });
    expect(settings.EMAILS_PROVIDERS_APIKEY).toMatchObject({ value: "old-name-key", environment: { variable: "bCMS__SendGridAPIKEY" } });
    expect(settings.ERRORS_PROVIDERS_SENTRY).toMatchObject({ value: "https://key@sentry.invalid/1", environment: { variable: "bCMS__SENTRYLOGIN" } });
    expect(settings.EMAILS_FROMEMAIL).toMatchObject({ value: "old-name@example.com", environment: { variable: "CONFIG_EMAILS_FROM_EMAIL" } });
    expect(settings.AUTH_SIGNUP_ENABLED).toMatchObject({ value: "Disabled", environment: { variable: "CONFIG_SIGNUP_ENABLED" } });
    expect(config<string[]>(["warnings"], env)).toEqual([]);

    // The new name is used when both are set, and the page says so
    const both = { CONFIG_EMAILS_PROVIDERS_APIKEY: "new-name-key", bCMS__SendGridAPIKEY: "old-name-key" };
    expect(build(both).settings.EMAILS_PROVIDERS_APIKEY).toMatchObject({ value: "new-name-key", environment: { variable: "CONFIG_EMAILS_PROVIDERS_APIKEY" } });
    expect(config<string[]>(["warnings"], both)).toEqual(["bCMS__SendGridAPIKEY is set, but CONFIG_EMAILS_PROVIDERS_APIKEY is used instead"]);
  });

  test("a variable ending _FILE gives the value in a file", () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "adamrms-e2e-config-"));
    try {
      fs.writeFileSync(path.join(folder, "smtp"), "from-a-file\n");
      fs.writeFileSync(path.join(folder, "empty"), "\n");
      const env = { CONFIG_EMAILS_SMTP_PASSWORD_FILE: path.join(folder, "smtp"), CONFIG_AWS_S3_SECRET_FILE: path.join(folder, "missing"), CONFIG_AWS_S3_KEY_FILE: path.join(folder, "empty") };
      const { settings } = build(env);
      expect(settings.EMAILS_SMTP_PASSWORD).toMatchObject({ value: "from-a-file", source: "environment", environment: { variable: "CONFIG_EMAILS_SMTP_PASSWORD_FILE" } });
      expect(settings.AWS_S3_SECRET.source).toBeNull();
      expect(settings.AWS_S3_KEY.source).toBeNull();
      expect(config<string[]>(["warnings"], env)).toEqual([
        `CONFIG_AWS_S3_KEY_FILE names an empty file (${path.join(folder, "empty")})`,
        `CONFIG_AWS_S3_SECRET_FILE names a file that can't be read (${path.join(folder, "missing")})`,
      ]);
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

  test("environment values are checked like values typed into the page, and bad ones are reported", async () => {
    await withStored({ EMAILS_ENABLED: undefined, ANALYTICS_RETENTION_DAYS: undefined }, () => {
      const env = {
        CONFIG_ROOTURL: "https://rms.example.com/", // Tidied in the same way as the form does
        CONFIG_EMAILS_ENABLED: "Enable", // Not one of the options
        CONFIG_ANALYTICS_RETENTION_DAYS: "month",
        CONFIG_AUTH_JWTKey: "too-short",
        CONFIG_ROOT_URL: "https://typo.example.com",
      };
      const { settings } = build(env);
      expect(settings.ROOTURL).toMatchObject({ value: "https://rms.example.com", source: "environment" });
      expect(settings.EMAILS_ENABLED).toMatchObject({ value: "Disabled", source: "default" });
      expect(settings.ANALYTICS_RETENTION_DAYS).toMatchObject({ value: 90, source: "default" });
      expect(settings.AUTH_JWTKey.source).toBe("database");
      expect(config<string[]>(["warnings"], env).sort()).toEqual([
        "CONFIG_ANALYTICS_RETENTION_DAYS is set, but its value can't be used and has been ignored: Must be a whole number of days, or 0 to keep records forever",
        "CONFIG_AUTH_JWTKey is set, but its value can't be used and has been ignored: Value too short",
        "CONFIG_EMAILS_ENABLED is set, but its value can't be used and has been ignored: Invalid option selected",
        "CONFIG_ROOT_URL is set, but there is no setting with that name",
      ]);
    });
  });

  test("a storage folder from the environment is used even if it can't be checked", () => {
    // Falling back to the default folder would put new files somewhere they'd be lost, and hide the ones already stored
    const env = { CONFIG_FILES_LOCAL_PATH: "relative-e2e-storage" };
    expect(build(env).settings.FILES_LOCAL_PATH).toMatchObject({ value: "relative-e2e-storage", source: "environment" });
    expect(config<string[]>(["warnings"], env)).toEqual(["CONFIG_FILES_LOCAL_PATH is set to a value with a problem: The folder must be an absolute path"]);
  });

  test("bin/config.php check lists what the environment sets, without values, and what's wrong", () => {
    const database = SERVER_ENV;
    const run = (env: Record<string, string>) => spawnSync(PHP_BINARY, ["bin/config.php", "check"], { cwd: REPO, env: { PATH: process.env.PATH ?? "", ...database, ...env }, encoding: "utf8" });
    const fine = run({ CONFIG_ROOTURL: BASE_URL, CONFIG_EMAILS_SMTP_PASSWORD: "smtp-secret" });
    expect(fine.stdout).toBe("AdamRMS - ROOTURL is set by CONFIG_ROOTURL\nAdamRMS - EMAILS_SMTP_PASSWORD is set by CONFIG_EMAILS_SMTP_PASSWORD\n");
    expect(fine.status).toBe(0);
    const wrong = run({ CONFIG_ROOTURL: BASE_URL, CONFIG_EMAILS_ENABLED: "yes" });
    expect(wrong.stdout).toContain("AdamRMS - WARNING: CONFIG_EMAILS_ENABLED is set, but its value can't be used and has been ignored: Value too short\n");
    expect(wrong.status).toBe(1);
    expect(spawnSync(PHP_BINARY, ["bin/config.php"], { cwd: REPO, env: { PATH: process.env.PATH ?? "", ...database }, encoding: "utf8" }).status).toBe(2);
  });
});

test.describe("saving the config page", () => {
  const rows = () => dbQuery<{ config_key: string; config_value: string }>("SELECT config_key, config_value FROM config ORDER BY config_key");

  test("saving without changing anything stores nothing", async () => {
    // Before, this stored a blank for every setting without a value, and a stored blank hid environment variables added later
    const before = rows();
    for (const [session, form] of [[admin, unchangedForm()], [envAdmin, unchangedForm({ CONFIG_ROOTURL: ENV_URL })]] as const) {
      const response = await session.request.post("/server/config.php", { form: { ...form, changingConfigUsingConfigFormTwig: "true" }, headers: session.headers });
      expect(response.status()).toBe(200);
      expect(await response.text()).not.toContain("Could not save");
      expect(rows()).toEqual(before);
    }
  });

  test("clearing a setting removes it, so its environment variable or default applies again", async () => {
    await withStored({ AWS_S3_BUCKET: "saved-bucket", EMAILS_SMTP_PORT: "2525", EMAILS_FOOTER: "Saved footer", ANALYTICS_RETENTION_DAYS: "30" }, () => {
      expect(config(["save", JSON.stringify({ ...unchangedForm(), AWS_S3_BUCKET: "", EMAILS_SMTP_PORT: "", EMAILS_FOOTER: "", ANALYTICS_RETENTION_DAYS: "" })])).toBe(true);
      expect(stored("AWS_S3_BUCKET")).toBeUndefined();
      expect(stored("EMAILS_SMTP_PORT")).toBeUndefined();
      expect(stored("ANALYTICS_RETENTION_DAYS")).toBeUndefined();
      expect(stored("EMAILS_FOOTER"), "a blank replaces a text default: no footer, rather than the default one").toBe("");
      const { settings } = build({ CONFIG_AWS_S3_BUCKET: "env-bucket" });
      expect(settings.AWS_S3_BUCKET).toMatchObject({ value: "env-bucket", source: "environment" });
      expect(settings.EMAILS_SMTP_PORT).toMatchObject({ value: 465, source: "default" });
    });
  });

  test("a blank left by an earlier version no longer hides an environment variable", async () => {
    await withStored({ AWS_S3_KEY: "" }, () => {
      expect(build({ CONFIG_AWS_S3_KEY: "AKIAE2E" }).settings.AWS_S3_KEY).toMatchObject({ value: "AKIAE2E", source: "environment", environment: { overridesStored: false } });
    });
  });

  test("a setting the environment sets can't be changed from the page", async () => {
    const before = stored("ROOTURL");
    const response = await envAdmin.request.post("/server/config.php", { form: { ...unchangedForm({ CONFIG_ROOTURL: ENV_URL }), ROOTURL: "http://changed.invalid", changingConfigUsingConfigFormTwig: "true" }, headers: envAdmin.headers });
    expect(response.status()).toBe(200);
    expect(stored("ROOTURL")).toBe(before);
  });

  test("changed values are still checked and saved", async () => {
    await withStored({ PROJECT_NAME: undefined, CSP_EXTRA_SOURCES: undefined }, () => {
      expect(config(["save", JSON.stringify({ ...unchangedForm(), PROJECT_NAME: "X" })])).toEqual({ PROJECT_NAME: "Value too short" });
      expect(config(["save", JSON.stringify({ ...unchangedForm(), CSP_EXTRA_SOURCES: "not/a/site" })])).toMatchObject({ CSP_EXTRA_SOURCES: expect.stringContaining("Each source must be a site address") });
      expect(stored("PROJECT_NAME")).toBeUndefined();
      expect(config(["save", JSON.stringify({ ...unchangedForm(), PROJECT_NAME: "E2E RMS", CSP_EXTRA_SOURCES: "https://a.example.com,  https://b.example.com" })])).toBe(true);
      expect(stored("PROJECT_NAME")).toBe("E2E RMS");
      expect(stored("CSP_EXTRA_SOURCES")).toBe("https://a.example.com https://b.example.com");
      expect(config(["save", JSON.stringify({ PROJECT_NAME: ["an", "array"] })])).toBe(true);
      expect(stored("PROJECT_NAME")).toBe("E2E RMS");
    });
  });

  test("secrets are never put in the page", async () => {
    const secrets = { AWS_S3_SECRET: "e2e-s3-secret-value", AUTH_PROVIDERS_GOOGLE_KEYS_SECRET: "e2e-google-secret-value", AUTH_PROVIDERS_MICROSOFT_KEYS_SECRET: "e2e-microsoft-secret-value", AWS_CLOUDFRONT_PRIVATEKEY: "e2e-cloudfront-key-value", EMAILS_SMTP_PASSWORD: "e2e-smtp-password-value" };
    await withStored(secrets, async () => {
      const { body } = await admin.page("/server/config.php");
      for (const [key, value] of Object.entries(secrets)) {
        expect(body, key).not.toContain(value);
        expect(body).toMatch(new RegExp(`<input type="password"[^>]* name="${key}" value="" placeholder="Leave blank to keep existing value"`));
      }
      // Leaving them blank keeps them
      expect(config(["save", JSON.stringify(unchangedForm())])).toBe(true);
      for (const [key, value] of Object.entries(secrets)) expect(stored(key)).toBe(value);
    });
  });

  test("the page names each setting's environment variable and reports bad ones", async () => {
    const { body } = await admin.page("/server/config.php");
    expect(body).toContain("Environment variable: <code>CONFIG_EMAILS_SMTP_PASSWORD</code>");
    expect(body).toContain("Environment variable: <code>CONFIG_ROOTURL</code>");
    expect(body).toContain('name="ROOTURL"');
    expect(body).not.toContain('id="configEnvironmentWarnings"');
  });
});

test.describe("first-run setup", () => {
  const JWT_KEY = "ABCDEFGHKMNOPQRSTUVWXYZ0123456789ABCDEFGHKMNOPQRSTUVWXYZ01234567";

  test("the setup form only asks for, and only saves, required settings that have no value", async ({ playwright }) => {
    const visitor = await playwright.request.newContext({ baseURL: ENV_URL });
    const telemetryId = stored("TELEMETRY_NANOID");
    await withStored({ AUTH_JWTKey: undefined, FOOTER_ANALYTICS: undefined, EMAILS_FOOTER: undefined }, async () => {
      const form = await (await visitor.get("/login/")).text();
      expect(form).toContain("Welcome to AdamRMS");
      expect(form).toContain('name="AUTH_JWTKey"');
      expect(form).toContain('name="TIMEZONE"');
      expect(form, "set by CONFIG_ROOTURL").not.toContain('name="ROOTURL"');
      expect(form, "already has a value").not.toContain('name="TELEMETRY_NANOID"');

      // Anyone who can reach a new install can submit this form, so it must not take settings it doesn't ask for
      const response = await visitor.post("/login/", {
        maxRedirects: 0,
        form: {
          settingUpConfigUsingConfigFormTwig: "true", AUTH_JWTKey: JWT_KEY, TIMEZONE: "Europe/Paris", AUTH_SIGNUP_ENABLED: "Enabled",
          ROOTURL: "http://attacker.invalid", TELEMETRY_NANOID: "attackerattackeratta0", FOOTER_ANALYTICS: "<script>alert(1)</script>", EMAILS_FOOTER: "attacker footer",
        },
      });
      expect(response.status()).toBe(302);
      expect(stored("AUTH_JWTKey")).toBe(JWT_KEY);
      expect(stored("TELEMETRY_NANOID")).toBe(telemetryId);
      expect(stored("FOOTER_ANALYTICS")).toBeUndefined();
      expect(stored("EMAILS_FOOTER")).toBeUndefined();
      expect(stored("ROOTURL")).not.toContain("attacker");
      store("TIMEZONE", undefined);

      // Once set up, the form is gone and can't be submitted again
      const again = await visitor.post("/login/", { maxRedirects: 0, form: { settingUpConfigUsingConfigFormTwig: "true", AUTH_JWTKey: JWT_KEY.split("").reverse().join("") } });
      expect(await again.text()).not.toContain("Welcome to AdamRMS");
      expect(stored("AUTH_JWTKey")).toBe(JWT_KEY);
    });
  });

  test("a new install with CONFIG_ROOTURL set needs no setup form: its keys are generated by a migration", async () => {
    await withStored({ AUTH_JWTKey: undefined, TELEMETRY_NANOID: undefined, ROOTURL: undefined }, () => {
      expect(build({ CONFIG_ROOTURL: BASE_URL }).missing).toEqual(["AUTH_JWTKey", "TELEMETRY_NANOID"]);
      // Run the migration again, as it would run on a new database
      dbQuery("DELETE FROM phinxlog WHERE migration_name = 'GenerateInstallKeys'");
      execFileSync(PHP_BINARY, ["vendor/bin/phinx", "migrate", "-q"], { cwd: REPO, env: { ...process.env, ...APP_ENV } });
      expect(stored("AUTH_JWTKey")).toMatch(/^[A-HKM-Z0-9]{64}$/);
      expect(stored("TELEMETRY_NANOID")).toMatch(/^[A-Za-z0-9_-]{21}$/);
      expect(build({ CONFIG_ROOTURL: BASE_URL }).missing).toEqual([]);
      expect(build().missing, "without CONFIG_ROOTURL the form still asks for the address").toEqual(["ROOTURL"]);

      // An install that has its keys keeps them
      const keys = [stored("AUTH_JWTKey"), stored("TELEMETRY_NANOID")];
      dbQuery("DELETE FROM phinxlog WHERE migration_name = 'GenerateInstallKeys'");
      execFileSync(PHP_BINARY, ["vendor/bin/phinx", "migrate", "-q"], { cwd: REPO, env: { ...process.env, ...APP_ENV } });
      expect([stored("AUTH_JWTKey"), stored("TELEMETRY_NANOID")]).toEqual(keys);
    });
  });
});
