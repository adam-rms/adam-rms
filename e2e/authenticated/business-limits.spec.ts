import { test, expect, dbQuery, formData, mentions, newSession, seedTenants, succeeded, type Session, type Tenant } from "../tenants";
import { BASE_URL, TEST_USER } from "../env";

/**
 * The most users, assets and projects a business can have: limits a server administrator sets for each business on
 * the server's businesses page, where 0 is unlimited. Each test fills business A to its limit, then raises and lifts it.
 */

let admin: Session;
test.beforeAll(async ({ playwright }) => {
  const request = await playwright.request.newContext({ baseURL: BASE_URL });
  admin = await newSession(request, TEST_USER.email, TEST_USER.password);
});
test.afterEach(() => {
  seedTenants(); // Puts the limits back to 0
});

type Limit = "user" | "asset" | "project";
const count = (sql: string, instanceId: number) => Number(dbQuery<{ n: number }>(sql, [instanceId])[0].n);
const used: Record<Limit, (t: Tenant) => number> = {
  user: (t) => count("SELECT COUNT(*) n FROM userInstances JOIN instancePositions USING (instancePositions_id) JOIN users USING (users_userid) WHERE instances_id = ? AND userInstances_deleted = 0 AND (userInstances_archived IS NULL OR userInstances_archived >= NOW())", t.instanceId),
  asset: (t) => count("SELECT COUNT(*) n FROM assets WHERE instances_id = ? AND assets_deleted = 0", t.instanceId),
  project: (t) => count("SELECT COUNT(*) n FROM projects WHERE instances_id = ? AND projects_deleted = 0", t.instanceId),
};
/** Sets a limit as the server admin does, from the businesses page */
async function setLimit(t: Tenant, limit: Limit, value: number) {
  const saved = await admin.api("/api/instances/editInstanceServerAdmin.php", { formData: formData({ instances_id: t.instanceId, [`instances_${limit}Limit`]: value }) });
  expect(succeeded(saved), saved.body.slice(0, 300)).toBe(true);
}
const reached = (limit: Limit, value: number) => `This business has reached its limit of ${value} ${limit}s set by your server administrator.`;
/** Nothing is left of the paid plans the limits used to come from (the rest of the page has links to adam-rms.com) */
const PLANS = /upgrade your plan|billing|current plan/i;

test("a server admin sees and sets each limit on the businesses page; a business admin can't", async ({ asA, tenants: { a } }) => {
  const limits = () => dbQuery("SELECT instances_userLimit, instances_assetLimit, instances_projectLimit FROM instances WHERE instances_id = ?", [a.instanceId])[0];
  const posted = { instances_id: a.instanceId, instances_userLimit: 41, instances_assetLimit: 42, instances_projectLimit: 43 };
  await asA.api("/api/instances/editInstanceServerAdmin.php", { formData: formData(posted) });
  expect(limits(), "a business admin can't").toEqual({ instances_userLimit: 0, instances_assetLimit: 0, instances_projectLimit: 0 });

  expect(succeeded(await admin.api("/api/instances/editInstanceServerAdmin.php", { formData: formData(posted) }))).toBe(true);
  expect(limits()).toEqual({ instances_userLimit: 41, instances_assetLimit: 42, instances_projectLimit: 43 });
  const page = await admin.page(`/server/instances.php?q=${encodeURIComponent(`${a.marker} Ltd`)}`);
  for (const [limit, value] of [["user", 41], ["asset", 42], ["project", 43]]) {
    expect(page.body).toContain(`name="instances_${limit}Limit" value="${value}"`);
  }

  // Each is saved on its own, and must be a whole number
  await setLimit(a, "asset", 0);
  expect(limits()).toEqual({ instances_userLimit: 41, instances_assetLimit: 0, instances_projectLimit: 43 });
  for (const value of ["-1", "lots", "1.5"]) {
    const refused = await admin.api("/api/instances/editInstanceServerAdmin.php", { formData: formData({ instances_id: a.instanceId, instances_userLimit: value }) });
    expect(refused.json, value).toMatchObject({ result: false, error: { code: "PARAM-ERROR" } });
  }
  expect(limits().instances_userLimit).toBe(41);
  // Too large for the column, and nothing to change: both are answered, not left to fail in the database
  for (const fields of [{ instances_userLimit: "3000000000" }, {}, { instances_planName: "Pro" }]) {
    const refused = await admin.api("/api/instances/editInstanceServerAdmin.php", { formData: formData({ instances_id: a.instanceId, ...fields }) });
    expect(refused.json, JSON.stringify(fields)).toMatchObject({ result: false, error: { code: "PARAM-ERROR" } });
  }
  expect(limits().instances_userLimit).toBe(41);
});

test("a business at its user limit can't add or be joined by more users", async ({ asA, playwright, tenants: { a, b } }) => {
  const joiner = b.users.limited;
  const isMember = () => count(`SELECT COUNT(*) n FROM userInstances JOIN instancePositions USING (instancePositions_id) WHERE instances_id = ? AND userInstances_deleted = 0 AND users_userid = ${Number(joiner.id)}`, a.instanceId) > 0;
  const add = () => asA.api("/api/instances/addUser.php", { rolegroup: a.positions.limited, rolename: "e2e", users: [joiner.id] });
  const full = used.user(a);
  const request = await playwright.request.newContext({ baseURL: BASE_URL });
  try {
    await setLimit(a, "user", full);
    expect((await add()).json).toMatchObject({ result: false, error: { code: "USER-LIMIT-REACHED", message: reached("user", full) } });
    // Nor can someone join with a signup code or from a trusted domain (the users' emails are all @example.com)
    dbQuery("UPDATE instances SET instances_trustedDomains = ? WHERE instances_id = ?", [JSON.stringify({ domains: ["example.com"], instancePositions_id: a.positions.limited, userInstances_label: "e2e" }), a.instanceId]);
    const [{ signupCodes_name }] = dbQuery<{ signupCodes_name: string }>("SELECT signupCodes_name FROM signupCodes WHERE signupCodes_id = ?", [a.signupCodeId]);
    const asJoiner = await newSession(request, joiner.email, "password!");
    expect((await asJoiner.api("/api/instances/addUserFromCode.php", { signupCodes_name })).json).toMatchObject({ result: false, error: { message: reached("user", full) } });
    expect((await asJoiner.api("/api/instances/addUserFromTrustedDomain.php", { instances_id: a.instanceId })).json).toMatchObject({ result: false, error: { message: reached("user", full) } });
    expect(isMember()).toBe(false);
    const page = await asA.page("/instances/users.php");
    expect(page.body).toContain(`This business has reached its limit of ${full} users set by your server administrator`);
    expect(page.body).not.toContain('id="addUserToInstance"');
    expect(page.body).not.toMatch(PLANS);

    // One more than it has: one more can be added, and no more
    await setLimit(a, "user", full + 1);
    expect(mentions(await asA.page("/instances/users.php"), 'id="addUserToInstance"')).toBe(true);
    const added = await asA.api("/api/instances/addUser.php", { rolegroup: a.positions.limited, rolename: "e2e", users: [joiner.id, a.users.deleted.id] });
    expect(added.json, "the second of two is refused").toMatchObject({ result: false, error: { message: reached("user", full + 1) } });
    expect(isMember()).toBe(true);
    expect(used.user(a)).toBe(full + 1);

    // Un-archiving a member counts against the limit too
    const [{ userInstances_id: membership }] = dbQuery<{ userInstances_id: number }>("SELECT userInstances_id FROM userInstances WHERE users_userid = ? AND instancePositions_id = ? AND userInstances_deleted = 0", [joiner.id, a.positions.limited]);
    dbQuery("UPDATE userInstances SET userInstances_archived = '2020-01-01 00:00:00' WHERE userInstances_id = ?", [membership]);
    await setLimit(a, "user", full);
    expect((await asA.api("/api/instances/archiveUser.php", { userid: joiner.id })).json).toMatchObject({ result: false, error: { code: "USER-LIMIT-REACHED" } });
    expect(used.user(a)).toBe(full);
    dbQuery("UPDATE userInstances SET userInstances_archived = NULL WHERE userInstances_id = ?", [membership]);

    // 0 is unlimited
    dbQuery("UPDATE userInstances SET userInstances_deleted = 1 WHERE users_userid = ? AND instancePositions_id = ?", [joiner.id, a.positions.limited]);
    await setLimit(a, "user", 0);
    expect(succeeded(await add())).toBe(true);
  } finally {
    await request.dispose();
    dbQuery("UPDATE userInstances SET userInstances_deleted = 1 WHERE users_userid = ? AND instancePositions_id = ?", [joiner.id, a.positions.limited]);
    dbQuery("UPDATE instances SET instances_trustedDomains = NULL WHERE instances_id = ?", [a.instanceId]);
  }
});

test.describe("the asset limit", () => {
  // The columns import.php expects, in order (see $CSVHEADERS there)
  const headers = ["assetTypes_name", "assetTypes_description", "assetTypes_productLink", "assetTypes_mass", "assetTypes_dayRate", "assetTypes_weekRate", "assetTypes_value", "assetCategories_name", "manufacturers_name", "assets_tag", "assets_notes", "assets_storageLocation", "assets_dayRate", "assets_WeekRate", "assets_value", "assets_mass", ...Array.from({ length: 10 }, (_, i) => `assetType_definableFieldsName_${i + 1}`), ...Array.from({ length: 10 }, (_, i) => `asset_definableFields_${i + 1}`)];
  const csv = (t: Tenant, tags: string[]) => ({
    csvFile: { name: "assets.csv", mimeType: "text/csv", buffer: Buffer.from([headers, ...tags.map((tag) => headers.map((h) => ({ assetTypes_name: `${t.marker} asset type`, assets_tag: tag } as Record<string, string>)[h] ?? ""))].map((row) => row.join(",")).join("\n") + "\n") },
  });
  const create = (session: Session, t: Tenant) => session.api("/api/assets/newAssetFromType.php", { instances_id: t.instanceId, formData: formData({ assetTypes_id: t.assetTypeId }) });

  test("a business at its asset limit can't create, import or be transferred more assets", async ({ asA, playwright, seeded, tenants: { a, b, sharedUser } }) => {
    const tag = `E2E-LIMIT-${Date.now()}`;
    const [{ assetTypes_name }] = dbQuery<{ assetTypes_name: string }>("SELECT assetTypes_name FROM assetTypes WHERE assetTypes_id = ?", [a.assetTypeId]);
    expect(assetTypes_name, "the type the import names").toBe(`${a.marker} asset type`);
    const full = used.asset(a);
    const request = await playwright.request.newContext({ baseURL: BASE_URL });
    try {
      await setLimit(a, "asset", full);
      expect((await create(asA, a)).json).toMatchObject({ result: false, error: { code: "ASSET-LIMIT-REACHED", message: reached("asset", full) } });
      const imported = await asA.upload("/api/assets/import.php", csv(a, [`${tag}-1`]));
      expect(imported.json.response.failedAssets, imported.body.slice(0, 300)).toMatchObject([{ tag: `${tag}-1`, reason: reached("asset", full) }]);
      // The shared user moving one of B's assets into A
      const asShared = await newSession(request, sharedUser.email, seeded.password);
      const transfer = () => asShared.api("/api/assets/transfer.php", { instances_id: b.instanceId, assets_id: b.spareAssetId, new_instances_id: a.instanceId, assetTypes_id: a.assetTypeId });
      expect((await transfer()).json).toMatchObject({ result: false, error: { code: "ASSET-LIMIT-REACHED" } });
      expect(used.asset(a)).toBe(full);
      const page = await asA.page("/newAsset.php");
      expect(page.body).toContain(`This business has reached its limit of ${full} assets set by your server administrator`);
      expect(page.body).not.toMatch(PLANS);

      // Room for two more: an import of three stops at the limit
      await setLimit(a, "asset", full + 2);
      expect(mentions(await asA.page("/newAsset.php"), "set by your server administrator")).toBe(false);
      const three = await asA.upload("/api/assets/import.php", csv(a, [`${tag}-2`, `${tag}-3`, `${tag}-4`]));
      expect(three.json.response.successfulAssets, three.body.slice(0, 300)).toHaveLength(2);
      expect(three.json.response.failedAssets).toMatchObject([{ tag: `${tag}-4`, reason: reached("asset", full + 2) }]);
      expect(succeeded(await create(asA, a))).toBe(false);

      // 0 is unlimited
      await setLimit(a, "asset", 0);
      expect(succeeded(await create(asA, a))).toBe(true);
    } finally {
      await request.dispose();
      dbQuery("DELETE FROM assets WHERE assets_tag LIKE ?", [`${tag}%`]);
    }
  });
});

test("a business at its project limit can't create projects or sub-projects", async ({ asA, tenants: { a } }) => {
  const name = `E2E limit project ${Date.now()}`;
  const create = () => asA.api("/api/projects/new.php", { projects_name: name, projects_manager: a.users.full.id, projectsType_id: a.projectTypeId });
  const subProjectOption = async () => mentions(await asA.page(`/project/?id=${a.projectId}`), 'id="newSubProject">');
  const full = used.project(a);
  try {
    expect(await subProjectOption(), "control: offered with no limit").toBe(true);
    await setLimit(a, "project", full);
    expect((await create()).json).toMatchObject({ result: false, error: { code: "PROJECT-LIMIT-REACHED", message: reached("project", full) } });
    expect(dbQuery("SELECT projects_id FROM projects WHERE projects_name = ?", [name])).toHaveLength(0);
    const page = await asA.page("/project/new.php");
    expect(page.body).toContain(reached("project", full));
    expect(page.body).not.toMatch(PLANS);
    expect(await subProjectOption()).toBe(false);

    await setLimit(a, "project", full + 1);
    expect(mentions(await asA.page("/project/new.php"), "set by your server administrator")).toBe(false);
    expect(succeeded(await create())).toBe(true);
    expect(succeeded(await create()), "and no more").toBe(false);

    // 0 is unlimited
    await setLimit(a, "project", 0);
    expect(succeeded(await create())).toBe(true);
  } finally {
    dbQuery("UPDATE projects SET projects_deleted = 1 WHERE projects_name = ? AND instances_id = ?", [name, a.instanceId]);
  }
});
