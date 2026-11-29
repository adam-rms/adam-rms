import { createHmac } from "crypto";
import { APP_ENV, BASE_URL } from "../env";
import { test, expect, dbQuery, type Session } from "../tenants";

const STATE = "e2e-migrate-state-0123456789";
const CALLBACK = "http://127.0.0.1:9/migrate-callback";
const URL = `/instances/migrate.php?state=${STATE}&redirect_uri=${encodeURIComponent(CALLBACK)}`;

/** Chooses a business on the migrate page, without following the redirect back to the new version */
const choose = (session: Session, instanceId: number) =>
  session.request.post(URL, { form: { migrate_instances_id: instanceId }, maxRedirects: 0 });

test("instances/migrate.php sends the user back with a signed statement of the business they chose", async ({ asA, tenants: { a, b } }) => {
  const page = await asA.page(URL);
  expect(page.body).toContain(`value="${a.instanceId}"`);
  expect(page.body).not.toContain(`value="${b.instanceId}"`);

  const response = await choose(asA, a.instanceId);
  expect(response.status()).toBe(302);
  const location = new globalThis.URL(response.headers()["location"]);
  expect(location.origin + location.pathname).toBe(CALLBACK);
  expect(location.searchParams.get("state")).toBe(STATE);

  const [header, payload, signature] = location.searchParams.get("assertion")!.split(".");
  expect(JSON.parse(Buffer.from(header, "base64url").toString()).alg).toBe("HS256");
  expect(signature).toBe(createHmac("sha256", APP_ENV.CONFIG_MIGRATE_SIGNING_KEY).update(`${header}.${payload}`).digest("base64url"));
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
  expect(claims).toMatchObject({
    iss: BASE_URL,
    aud: CALLBACK,
    sub: String(a.users.full.id),
    instances_id: a.instanceId,
    state: STATE,
  });
  expect(claims.exp - claims.iat).toBe(60);
});

test("instances/migrate.php refuses a business the user can't migrate", async ({ asA, asLimitedA, tenants: { a, b } }) => {
  // Another business
  expect((await choose(asA, b.instanceId)).status()).toBe(200);
  // Their own business, without the permission
  expect((await asLimitedA.page(URL)).body).not.toContain(`value="${a.instanceId}"`);
  expect((await choose(asLimitedA, a.instanceId)).status()).toBe(200);
});

test("instances/migrate.php needs a state and somewhere to send it back to", async ({ asA }) => {
  for (const url of [
    `/instances/migrate.php?redirect_uri=${encodeURIComponent(CALLBACK)}`,
    `/instances/migrate.php?state=${STATE}`,
    `/instances/migrate.php?state=${STATE}&redirect_uri=${encodeURIComponent("javascript:alert(1)")}`,
  ]) {
    expect((await asA.page(url)).body, url).not.toContain("migrate_instances_id");
  }
});

test("instances/migrate.php comes back after signing in", async ({ browser, tenants }) => {
  const page = await browser.newPage();
  await page.goto(URL);
  // In dev mode the login redirect is a link, to show why the user was sent to it
  await page.getByRole("link", { name: /\/login\// }).click();
  await page.locator("#emailInput").fill(tenants.a.users.full.email);
  await page.locator("#passwordInput").fill(tenants.password);
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page.locator(`button[name="migrate_instances_id"][value="${tenants.a.instanceId}"]`)).toBeVisible();
  expect(page.url()).toContain(`state=${STATE}`);
  await page.close();
});

const MARK_MOVED = "/api/instances/migrated.php";
const NEW_HOME = "https://adam-rms.com/en/org/acme";

/** A statement from the new version, signed as it signs them */
function markMoved(claims: Record<string, unknown>) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({ aud: `${BASE_URL}${MARK_MOVED}`, purpose: "MARK_MOVED", iat: now, exp: now + 120, ...claims }),
  ).toString("base64url");
  const signature = createHmac("sha256", APP_ENV.CONFIG_MIGRATE_SIGNING_KEY).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

const suspension = (instanceId: number) =>
  dbQuery<{ instances_suspended: number; instances_suspendedReasonType: string | null; instances_suspendedReason: string | null }>(
    "SELECT instances_suspended, instances_suspendedReasonType, instances_suspendedReason FROM instances WHERE instances_id = ?",
    [instanceId],
  )[0];
const unsuspend = (instanceId: number) =>
  dbQuery("UPDATE instances SET instances_suspended = 0, instances_suspendedReasonType = '', instances_suspendedReason = '' WHERE instances_id = ?", [
    instanceId,
  ]);

test("instances/migrated.php marks a business as moved, and its members are sent to the new version", async ({ asA, request, tenants: { a } }) => {
  try {
    const response = await request.post(MARK_MOVED, { form: { assertion: markMoved({ instances_id: a.instanceId, url: NEW_HOME }) } });
    expect(await response.json()).toMatchObject({ result: true, response: { instances_id: a.instanceId, url: NEW_HOME } });
    expect(suspension(a.instanceId)).toMatchObject({
      instances_suspended: 1,
      instances_suspendedReasonType: "migrated",
      instances_suspendedReason: NEW_HOME,
    });
    const page = await asA.page("/");
    expect(page.body).toContain("has moved to the new version of AdamRMS");
    expect(page.body).toContain(`href="${NEW_HOME}"`);
  } finally {
    unsuspend(a.instanceId);
  }
});

test("instances/migrated.php refuses a statement made for anything else", async ({ request, tenants: { a } }) => {
  try {
    for (const claims of [
      { instances_id: a.instanceId, url: NEW_HOME, aud: "https://example.com/elsewhere" },
      { instances_id: a.instanceId, url: NEW_HOME, purpose: "MIGRATE" },
      { instances_id: a.instanceId, url: "javascript:alert(1)" },
      { instances_id: a.instanceId, url: NEW_HOME, exp: Math.floor(Date.now() / 1000) - 600 },
    ]) {
      const response = await request.post(MARK_MOVED, { form: { assertion: markMoved(claims) } });
      expect((await response.json()).result, JSON.stringify(claims)).toBe(false);
    }
    // Signed with another key
    const forged = markMoved({ instances_id: a.instanceId, url: NEW_HOME }).replace(/\.[^.]+$/, ".AAAA");
    expect((await (await request.post(MARK_MOVED, { form: { assertion: forged } })).json()).result).toBe(false);
    expect(suspension(a.instanceId).instances_suspended).toBe(0);
  } finally {
    unsuspend(a.instanceId);
  }
});
