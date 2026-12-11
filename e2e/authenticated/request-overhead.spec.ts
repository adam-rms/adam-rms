import { test, expect, dbQuery, mentions, newSession, seedTenants, type Session } from "../tenants";
import { BASE_URL, TEST_USER } from "../env";

/**
 * What every request does before the page's own work (common/headSecure.php, the Auth class) and the housekeeping
 * that rides along with it: the navigation's custom pages, the "available to join" hint, pruning of the page view
 * history, and telemetry on login.
 */

let admin: Session;
test.beforeAll(async ({ playwright }) => {
  const request = await playwright.request.newContext({ baseURL: BASE_URL });
  admin = await newSession(request, TEST_USER.email, TEST_USER.password);
  await admin.page("/"); // The super admin belongs to no business, so their first page picks one for them and redirects
});
test.afterEach(() => {
  seedTenants();
});

test("the menu lists custom pages in navigation order, each with its sub-pages in name order", async ({ asA, tenants: { a } }) => {
  const add = (name: string, navOrder: number, subOf: number | null, extra: Record<string, number> = {}) => {
    const fields: Record<string, unknown> = { instances_id: a.instanceId, cmsPages_showNav: 1, cmsPages_navOrder: navOrder, cmsPages_name: name, cmsPages_subOf: subOf, ...extra };
    const columns = Object.keys(fields);
    dbQuery(`INSERT INTO cmsPages (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`, Object.values(fields));
    return dbQuery<{ id: number }>("SELECT MAX(cmsPages_id) AS id FROM cmsPages WHERE cmsPages_name = ?", [name])[0].id;
  };
  const ids: number[] = [];
  try {
    // Navigation order (then age) decides the top level, whatever the names are
    const second = add("NAVTEST-TOP-AAA", 2, null);
    const first = add("NAVTEST-TOP-ZZZ", 1, null);
    const third = add("NAVTEST-TOP-MMM", 2, null);
    ids.push(second, first, third);
    ids.push(add("NAVTEST-SUB-B", 5, first), add("NAVTEST-SUB-A", 9, first), add("NAVTEST-SUB-C", 1, second));
    ids.push(add("NAVTEST-HIDDEN-ARCHIVED", 1, first, { cmsPages_archived: 1 }), add("NAVTEST-HIDDEN-DELETED", 1, first, { cmsPages_deleted: 1 }));
    ids.push(add("NAVTEST-HIDDEN-NOTINNAV", 1, first, { cmsPages_showNav: 0 }));
    const hiddenParent = add("NAVTEST-HIDDEN-PARENT", 1, null, { cmsPages_showNav: 0 });
    ids.push(hiddenParent, add("NAVTEST-HIDDEN-ORPHAN", 1, hiddenParent));

    const page = await asA.page("/clients.php");
    expect(page.status).toBe(200);
    const menu = page.body.slice(page.body.indexOf("NAVTEST-"));
    const found = [...menu.matchAll(/NAVTEST-[A-Z]+-[A-Z]+/g)].map((match) => match[0]);
    expect([...new Set(found)]).toEqual(["NAVTEST-TOP-ZZZ", "NAVTEST-SUB-A", "NAVTEST-SUB-B", "NAVTEST-TOP-AAA", "NAVTEST-SUB-C", "NAVTEST-TOP-MMM"]);
  } finally {
    for (const id of ids.reverse()) dbQuery("DELETE FROM cmsPages WHERE cmsPages_id = ?", [id]);
  }
});

test("the join page shows a business as soon as its trusted domain allows it, and stops as soon as it doesn't", async ({ asA, tenants: { a, b } }) => {
  const [{ instances_name: name }] = dbQuery<{ instances_name: string }>("SELECT instances_name FROM instances WHERE instances_id = ?", [b.instanceId]);
  try {
    // The menu's "available to join" hint is remembered for a few minutes, so make sure there is something remembered
    expect(mentions(await asA.page("/clients.php"), name)).toBe(false);
    // The users' emails are all @example.com
    dbQuery("UPDATE instances SET instances_trustedDomains = ? WHERE instances_id = ?", [JSON.stringify({ domains: ["example.com"], instancePositions_id: b.positions.limited, userInstances_label: "e2e" }), b.instanceId]);
    const join = await asA.page("/instances/join.php");
    expect(mentions(join, name)).toBe(true);
    // ...and the menu on other pages now has it too
    expect(mentions(await asA.page("/clients.php"), name)).toBe(true);
  } finally {
    dbQuery("UPDATE instances SET instances_trustedDomains = NULL WHERE instances_id = ?", [b.instanceId]);
  }
  expect(mentions(await asA.page("/instances/join.php"), name)).toBe(false);
  expect(mentions(await asA.page("/clients.php"), name)).toBe(false);
});

test.describe("page view history", () => {
  const PATH = "/e2e-prune-test";
  const add = (daysAgo: number) =>
    dbQuery("INSERT INTO analyticsEvents (analyticsEvents_timestamp, users_userid, authTokens_id, analyticsEvents_path, analyticsEvents_action) SELECT DATE_SUB(NOW(), INTERVAL ? DAY), users_userid, authTokens_id, ?, 'PAGE-REQUEST' FROM authTokens ORDER BY authTokens_id DESC LIMIT 1", [daysAgo, `${PATH}/${daysAgo}`]);
  const left = () => dbQuery<{ path: string }>("SELECT analyticsEvents_path AS path FROM analyticsEvents WHERE analyticsEvents_path LIKE ? ORDER BY analyticsEvents_path", [`${PATH}/%`]).map((row) => row.path);
  const setRetention = (days: string | null) => {
    dbQuery("DELETE FROM config WHERE config_key = 'ANALYTICS_RETENTION_DAYS'");
    if (days !== null) dbQuery("INSERT INTO config (config_key, config_value) VALUES ('ANALYTICS_RETENTION_DAYS', ?)", [days]);
  };
  test.beforeEach(() => {
    // Events are stored in the order they happen, and pruning relies on it (it looks at the first to see if there is anything to do), so the old ones added here have to come first
    dbQuery("DELETE FROM analyticsEvents");
  });
  test.afterEach(() => {
    dbQuery("DELETE FROM analyticsEvents WHERE analyticsEvents_path LIKE ?", [`${PATH}/%`]);
    setRetention(null);
  });

  test("events older than the retention period are deleted when the analytics page is opened", async () => {
    setRetention(null); // The default: 90 days
    add(400);
    add(91);
    add(89);
    add(1);
    const page = await admin.page("/server/analytics/");
    expect(page.status).toBe(200);
    expect(mentions(page, "Analytics")).toBe(true);
    expect(left()).toEqual([`${PATH}/1`, `${PATH}/89`]);
    // Recent events are all still there for the analytics pages
    expect((await admin.page("/server/analytics/pageViews.php")).status).toBe(200);
    expect((await admin.page("/server/analytics/tables.php")).status).toBe(200);
  });

  test("the retention period can be changed", async () => {
    setRetention("30");
    add(31);
    add(29);
    await admin.page("/server/analytics/");
    expect(left()).toEqual([`${PATH}/29`]);
  });

  test("a retention period of 0 keeps everything", async () => {
    setRetention("0");
    add(400);
    add(1);
    await admin.page("/server/analytics/");
    expect(left()).toEqual([`${PATH}/1`, `${PATH}/400`]);
  });
});

test("telemetry is gathered on at most one login a day", async ({ playwright }) => {
  const KEY = "TELEMETRY_LAST_SENT";
  const lastSent = () => Number(dbQuery<{ config_value: string }>("SELECT config_value FROM config WHERE config_key = ?", [KEY])[0]?.config_value ?? 0);
  const login = async () => {
    const request = await playwright.request.newContext({ baseURL: BASE_URL });
    await newSession(request, TEST_USER.email, TEST_USER.password);
    await request.dispose();
  };
  const set = (time: number) => {
    dbQuery("DELETE FROM config WHERE config_key = ?", [KEY]);
    dbQuery("INSERT INTO config (config_key, config_value) VALUES (?, ?)", [KEY, String(time)]);
  };
  const now = Math.floor(Date.now() / 1000);

  dbQuery("DELETE FROM config WHERE config_key = ?", [KEY]);
  await login();
  expect(lastSent(), "the first login records when it happened").toBeGreaterThanOrEqual(now - 5);

  const anHourAgo = now - 3600;
  set(anHourAgo);
  await login();
  expect(lastSent(), "a login within a day of the last doesn't").toBe(anHourAgo);

  set(now - 2 * 86400);
  await login();
  expect(lastSent(), "a login more than a day later does").toBeGreaterThanOrEqual(now - 5);
});
