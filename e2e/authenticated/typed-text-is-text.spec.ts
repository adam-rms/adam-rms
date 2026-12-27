import { login } from "../fixtures";
import { blockOtherSites } from "../offline";
import { dbQuery, expect, formData, test } from "../tenants";

/**
 * Names and labels that people type are shown as text wherever a script builds part of the page from them. Each
 * test stores markup that would run a script if it were treated as HTML, opens the page that shows it, and
 * checks that nothing ran and no element was made from it.
 */
const markup = '<img src=x onerror="window.ranScript = true">';

/** Runs `body` with a column changed, then puts the old value back */
async function withValue(table: string, column: string, idColumn: string, id: number, value: string, body: () => Promise<void>) {
  const [row] = dbQuery<Record<string, string | null>>(`SELECT \`${column}\` FROM \`${table}\` WHERE \`${idColumn}\` = ?`, [id]);
  dbQuery(`UPDATE \`${table}\` SET \`${column}\` = ? WHERE \`${idColumn}\` = ?`, [value, id]);
  try {
    await body();
  } finally {
    dbQuery(`UPDATE \`${table}\` SET \`${column}\` = ? WHERE \`${idColumn}\` = ?`, [row[column], id]);
  }
}

test.describe("typed text is shown as text", () => {
  let errors: string[];
  test.beforeEach(async ({ page, tenants: { a, password } }) => {
    await blockOtherSites(page.context());
    await login(page, a.users.full.email, password);
    errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
  });
  test.afterEach(async ({ page }) => {
    expect(await page.evaluate(() => (window as any).ranScript)).toBeUndefined();
    expect(errors).toEqual([]);
  });

  test("a user's name in the add crew search", async ({ page, tenants: { a } }) => {
    await withValue("users", "users_name1", "users_userid", a.users.limited.id, markup, async () => {
      await page.goto(`/project/?id=${a.projectId}`, { waitUntil: "load" });
      await page.evaluate(() => (window as any).jQuery("#addCrewModal").modal("show"));
      await page.locator("#addCrewModal .select2-selection").click();
      await page.keyboard.type(a.users.limited.email);
      const option = page.locator(".select2-results__option", { hasText: `(${a.users.limited.email})` });
      await expect(option).toContainText(markup);
      await expect(page.locator(".select2-results img")).toHaveCount(0);
      await option.click();
      await expect(page.locator("#addCrewModal .select2-selection__choice")).toContainText(markup);
      await expect(page.locator("#addCrewModal img")).toHaveCount(0);
    });
  });

  test("a location's name in the project address list", async ({ page, tenants: { a } }) => {
    await withValue("locations", "locations_name", "locations_id", a.locationId, markup, async () => {
      await page.goto(`/project/?id=${a.projectId}`, { waitUntil: "load" });
      await page.evaluate(() => (window as any).jQuery("#editProjectAddress").select2("open"));
      await expect(page.locator(".select2-results__option", { hasText: markup }).first()).toBeVisible();
      await expect(page.locator(".select2-results img")).toHaveCount(0);
    });
  });

  test("a project's name in the calendar on an asset's page", async ({ page, tenants: { a } }) => {
    // A backslash or a quote in a name used to end the script's string early
    await withValue("projects", "projects_name", "projects_id", a.projectId, `Back\\slash 'quoted' ${markup}\\`, async () => {
      await page.goto(`/asset.php?id=${a.assetTypeId}`, { waitUntil: "load" });
      await expect(page.locator(".main-sidebar")).toBeVisible();
    });
  });

  test("week labels are saved as data and never run in the calendar", async ({ page, asA, tenants: { a } }) => {
    const save = (value: string) => asA.api("/api/instances/editInstance.php", { formData: formData({ instances_weekStartDates: value }) });
    try {
      // Only a list of dates and labels is accepted
      for (const refused of ['{}; window.ranScript = true; ({})', '"text"', '{"not a date":"label"}', '{"2026-01-05":{"nested":true}}']) {
        expect((await save(refused)).json, refused).toMatchObject({ result: false, error: { code: "PARAM-ERROR" } });
      }
      const monday = await page.evaluate(() => (window as any).moment().startOf("isoWeek").format("YYYY-MM-DD"));
      const label = `</script><script>window.ranScript = true</script>${markup}`;
      expect((await save(JSON.stringify({ [monday]: label }))).json).toMatchObject({ result: true });
      const [row] = dbQuery<{ instances_weekStartDates: string }>("SELECT instances_weekStartDates FROM instances WHERE instances_id = ?", [a.instanceId]);
      expect(JSON.parse(row.instances_weekStartDates)).toEqual({ [monday]: label });

      await page.goto("/", { waitUntil: "load" });
      await expect(page.locator(".fc-daygrid-week-number", { hasText: label }).first()).toBeVisible();
      await expect(page.locator(".fc img")).toHaveCount(0);

      // A value saved before the check existed is ignored, not run
      dbQuery("UPDATE instances SET instances_weekStartDates = ? WHERE instances_id = ?", ["{}; window.ranScript = true; ({})", a.instanceId]);
      await page.goto("/", { waitUntil: "load" });
      await expect(page.locator(".fc-daygrid-week-number").first()).toBeVisible();
    } finally {
      dbQuery("UPDATE instances SET instances_weekStartDates = NULL WHERE instances_id = ?", [a.instanceId]);
    }
  });
});
