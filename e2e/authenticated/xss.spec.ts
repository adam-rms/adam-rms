import type { Page } from "@playwright/test";
import { blockOtherSites } from "../offline";
import { TEST_USER } from "../env";
import { login } from "../fixtures";
import { businessPages, placeholders, serverPages } from "../pages";
import { dbQuery, expect, formData, succeeded, test, type Tenant } from "../tenants";

/**
 * Stored cross-site scripting: anything a user types into a name, note or comment is shown to other users,
 * so a page that prints it without escaping it lets one user run script in another's browser. This gives
 * business A's records names and notes that contain script, opens every page, and fails if any of it runs
 * (or if one breaks a page's own script, which means it landed inside a <script> unescaped).
 *
 * Only plain-text fields are set; ones meant to hold HTML (CMS pages, training steps) are left alone. The fields'
 * values are put back afterwards.
 */

type Field = { table: string; idColumn: string; column: string; id: (a: Tenant) => number };
const f = (table: string, idColumn: string, column: string, id: (a: Tenant) => number): Field => ({ table, idColumn, column, id });
const FIELDS: Field[] = [
  f("projects", "projects_id", "projects_name", (a) => a.projectId),
  f("projects", "projects_id", "projects_description", (a) => a.projectId),
  f("projects", "projects_id", "projects_name", (a) => a.subProjectId),
  f("clients", "clients_id", "clients_name", (a) => a.clientId),
  f("clients", "clients_id", "clients_notes", (a) => a.clientId),
  f("locations", "locations_id", "locations_name", (a) => a.locationId),
  f("locations", "locations_id", "locations_address", (a) => a.locationId),
  f("manufacturers", "manufacturers_id", "manufacturers_name", (a) => a.manufacturerId),
  f("assetTypes", "assetTypes_id", "assetTypes_name", (a) => a.assetTypeId),
  f("assetCategories", "assetCategories_id", "assetCategories_name", (a) => a.categoryId),
  f("assetCategoriesGroups", "assetCategoriesGroups_id", "assetCategoriesGroups_name", (a) => a.categoryGroupId),
  f("assetGroups", "assetGroups_id", "assetGroups_name", (a) => a.assetGroupId),
  f("assets", "assets_id", "assets_notes", (a) => a.assetId),
  f("assetsAssignments", "assetsAssignments_id", "assetsAssignments_comment", (a) => a.assignmentId),
  f("assetsAssignmentsStatus", "assetsAssignmentsStatus_id", "assetsAssignmentsStatus_name", (a) => a.assignmentStatusId),
  f("projectsStatuses", "projectsStatuses_id", "projectsStatuses_name", (a) => a.projectStatusIds.first),
  f("projectsStatuses", "projectsStatuses_id", "projectsStatuses_name", (a) => a.projectStatusIds.second),
  f("projectsTypes", "projectsTypes_id", "projectsTypes_name", (a) => a.projectTypeId),
  f("projectsNotes", "projectsNotes_id", "projectsNotes_title", (a) => a.noteId),
  f("payments", "payments_id", "payments_reference", (a) => a.paymentId),
  f("payments", "payments_id", "payments_supplier", (a) => a.paymentId),
  f("payments", "payments_id", "payments_comment", (a) => a.paymentId),
  f("crewAssignments", "crewAssignments_id", "crewAssignments_role", (a) => a.crewAssignmentId),
  f("projectsVacantRoles", "projectsVacantRoles_id", "projectsVacantRoles_name", (a) => a.vacantRoleId),
  f("maintenanceJobs", "maintenanceJobs_id", "maintenanceJobs_title", (a) => a.maintenanceJobId),
  f("maintenanceJobs", "maintenanceJobs_id", "maintenanceJobs_faultDescription", (a) => a.maintenanceJobId),
  f("cmsPages", "cmsPages_id", "cmsPages_name", (a) => a.cmsPageId),
  f("modules", "modules_id", "modules_name", (a) => a.moduleId),
  f("modulesSteps", "modulesSteps_id", "modulesSteps_name", (a) => a.moduleStepId),
  f("instancePositions", "instancePositions_id", "instancePositions_displayName", (a) => a.positions.limited),
  f("signupCodes", "signupCodes_id", "signupCodes_role", (a) => a.signupCodeId),
  f("users", "users_userid", "users_name1", (a) => a.users.limited.id),
  f("users", "users_userid", "users_name2", (a) => a.users.limited.id),
  f("users", "users_userid", "users_name2", (a) => a.users.full.id),
];

/** Runs __xss(n) if it's printed unescaped into HTML, an attribute or a script; short enough for a varchar(100) */
const payload = (n: number) => `x<img src=x onerror=__xss(${n})>'"</script><script>__xss(${n})</script>`;
const fieldName = (n: number) => `${FIELDS[n].table}.${FIELDS[n].column}`;

async function scriptsRunOpening(page: Page, url: string) {
  const problems: string[] = [];
  const onError = (error: Error) => problems.push(`a record's text broke the page's script: ${error.message}`);
  page.on("pageerror", onError);
  await page.goto(url, { waitUntil: "load" });
  await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
  page.off("pageerror", onError);
  const ran: number[] = await page.evaluate(() => (window as unknown as { __xssRan: number[] }).__xssRan);
  for (const n of new Set(ran)) problems.push(`script in ${fieldName(n)} ran`);
  return problems;
}

test.describe("record names and notes containing script", () => {
  let originals: { field: Field; id: number; value: unknown }[] = [];

  test.beforeAll(({ seeded: { a } }) => {
    originals = FIELDS.map((field) => {
      const id = field.id(a);
      const [row] = dbQuery<Record<string, unknown>>(`SELECT \`${field.column}\` v FROM \`${field.table}\` WHERE \`${field.idColumn}\` = ?`, [id]);
      return { field, id, value: row?.v ?? null };
    });
    FIELDS.forEach((field, n) => {
      dbQuery(`UPDATE \`${field.table}\` SET \`${field.column}\` = ? WHERE \`${field.idColumn}\` = ?`, [payload(n), field.id(a)]);
    });
  });
  test.afterAll(() => {
    for (const { field, id, value } of originals) {
      dbQuery(`UPDATE \`${field.table}\` SET \`${field.column}\` = ? WHERE \`${field.idColumn}\` = ?`, [value, id]);
    }
  });

  test.beforeEach(async ({ page }) => {
    await blockOtherSites(page.context());
    await page.addInitScript(() => {
      const w = window as unknown as { __xssRan: number[]; __xss: (n: number) => void };
      w.__xssRan = [];
      w.__xss = (n) => w.__xssRan.push(n);
    });
  });

  for (const c of businessPages) {
    test(`${c.url(placeholders)} doesn't run it`, async ({ page, tenants: { a, password } }) => {
      await login(page, a.users.full.email, password);
      expect(await scriptsRunOpening(page, c.url(a))).toEqual([]);
    });
  }
  for (const url of serverPages) {
    test(`${url} doesn't run it`, async ({ page }) => {
      await login(page, TEST_USER.email, TEST_USER.password);
      expect(await scriptsRunOpening(page, url)).toEqual([]);
    });
  }
});

/**
 * The server audit log prints auditLog_actionData straight into the page. Callers store plain text
 * (a renamed file, a note with line breaks) and JSON objects (a module edit). Both have to stay
 * readable, and neither may run as markup in a server administrator's browser.
 */
test.describe("server audit log action data", () => {
  test.beforeEach(async ({ page }) => {
    await blockOtherSites(page.context());
    await page.addInitScript(() => {
      const w = window as unknown as { __xssRan: number[]; __xss: (n: number) => void };
      w.__xssRan = [];
      w.__xss = (n) => w.__xssRan.push(n);
    });
  });

  test("is shown as text, including JSON and line breaks", async ({ page }) => {
    const marker = `e2eauditxss${Date.now()}`;
    const hostile = `<img src=x onerror=__xss(1)></pre><script>__xss(1)</script>`;
    const plain = `Set the name to file's ${hostile}\nkept on its own line ${marker}`;
    const recorded = {
      modules_name: hostile,
      note: `first line\nsecond line & "quotes" ${marker}`,
      path: "notes/file",
    };
    const insert = "INSERT INTO auditLog (auditLog_actionType, auditLog_actionTable, auditLog_actionData, auditLog_timestamp, auditLog_deleted) VALUES (?, ?, ?, NOW(), 0)";
    dbQuery(insert, ["RENAME-FILE", "s3files", plain]);
    dbQuery(insert, ["EDIT", "modules", JSON.stringify(recorded)]);

    try {
      await login(page, TEST_USER.email, TEST_USER.password);
      await page.goto(`/server/auditLog.php?q=${marker}`, { waitUntil: "load" });

      const ran: number[] = await page.evaluate(() => (window as unknown as { __xssRan: number[] }).__xssRan);
      expect(ran).toEqual([]);
      await expect(page.locator("img[src='x']")).toHaveCount(0);
      await expect(page.locator("script", { hasText: "__xss" })).toHaveCount(0);
      await expect(page.locator("td pre")).toHaveCount(2);

      const html = await page.locator("table").innerHTML();
      expect(html).toContain("&lt;img src=x onerror=__xss(1)&gt;");
      expect(html).not.toContain("<img");
      expect(html).not.toContain("<script>");

      const blocks = (await page.locator("td pre").allTextContents()).map((text) => text.trim());
      expect(blocks).toContain(plain);
      const jsonBlock = blocks.find((text) => text.startsWith("{"));
      expect(jsonBlock, "JSON action data is still readable").toBeDefined();
      expect(JSON.parse(jsonBlock!)).toEqual(recorded);
    } finally {
      dbQuery("DELETE FROM auditLog WHERE auditLog_actionData LIKE ?", [`%${marker}%`]);
    }
  });
});

/**
 * Training steps hold HTML and are printed unescaped, so every way of writing one has to purify it. Editing a
 * step does; creating a module (whose introduction step quotes its learning objectives, and is shown to every
 * learner) and adding a step have to as well.
 */
test.describe("training steps created through the API", () => {
  test.beforeEach(async ({ page }) => {
    await blockOtherSites(page.context());
    await page.addInitScript(() => {
      const w = window as unknown as { __xssRan: number[]; __xss: (n: number) => void };
      w.__xssRan = [];
      w.__xss = (n) => w.__xssRan.push(n);
    });
  });

  test("don't run script in the learner or editor view", async ({ page, asA, tenants: { a, password } }) => {
    const name = `e2e training xss ${Date.now()}`;
    const created = await asA.api("/api/modules/new.php", {
      formData: formData({ modules_name: name, modules_learningObjectives: "Read the safety notes\n<img src=x onerror=__xss(1)><script>__xss(1)</script>", modules_show: 1, modules_type: 1 }),
    });
    expect(succeeded(created), created.body.slice(0, 500)).toBe(true);
    const [module] = dbQuery<{ id: number }>("SELECT modules_id id FROM modules WHERE modules_name = ? AND instances_id = ?", [name, a.instanceId]);

    try {
      const step = await asA.api("/api/modules/steps/new.php", {
        formData: formData({ modules_id: module.id, modulesSteps_name: "Custom HTML by e2e", modulesSteps_type: 2, modulesSteps_order: 1, modulesSteps_content: "<p>Kept</p><img src=x onerror=__xss(2)><script>__xss(2)</script>" }),
      });
      expect(succeeded(step), step.body.slice(0, 500)).toBe(true);

      await login(page, a.users.full.email, password);
      for (const url of [`/training/module.php?id=${module.id}`, `/training/module.php?id=${module.id}&steps`]) {
        await page.goto(url, { waitUntil: "load" });
        await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
        const ran: number[] = await page.evaluate(() => (window as unknown as { __xssRan: number[] }).__xssRan);
        expect(ran, url).toEqual([]);
      }

      const steps = dbQuery<{ content: string }>("SELECT modulesSteps_content content FROM modulesSteps WHERE modules_id = ? ORDER BY modulesSteps_order", [module.id]);
      expect(steps).toHaveLength(2);
      for (const { content } of steps) {
        expect(content).not.toContain("<script");
        expect(content).not.toContain("<img src=x onerror");
      }
      expect(steps[0].content, "the learning objectives are still shown, as text").toContain("Read the safety notes<br />&lt;img src=x");
      expect(steps[1].content, "safe markup is kept").toContain("<p>Kept</p>");
    } finally {
      dbQuery("DELETE FROM modulesSteps WHERE modules_id = ?", [module.id]);
      dbQuery("DELETE FROM modules WHERE modules_id = ?", [module.id]);
    }
  });
});
