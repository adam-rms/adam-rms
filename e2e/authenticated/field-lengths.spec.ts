import { dbQuery, expect, formData, test } from "../tenants";

/**
 * Text longer than its column fits used to reach MySQL and fail with an uncaught "Data too long" exception
 * (a 500 and a Sentry error). The endpoints now refuse it with an error message the page can show.
 */

test("a new asset type with a description over 1000 characters is refused with a message", async ({ asA, tenants: { a } }) => {
  const name = `Long description type ${Date.now()}`;
  const response = await asA.api("/api/assets/newAssetType.php", { instances_id: a.instanceId, formData: formData({
    manufacturers_id: a.manufacturerId, assetCategories_id: a.categoryId, assetTypes_name: name, assetTypes_description: "x".repeat(1001),
  }) });
  expect(response).toMatchObject({ status: 200, json: { result: false, error: { code: "PARAM-ERROR" } } });
  expect(response.json.error.message).toContain("Description");
  expect(dbQuery("SELECT assetTypes_id FROM assetTypes WHERE assetTypes_name = ?", [name])).toEqual([]);

  // Exactly 1000 still fits
  await expect(asA.api("/api/assets/newAssetType.php", { instances_id: a.instanceId, formData: formData({
    manufacturers_id: a.manufacturerId, assetCategories_id: a.categoryId, assetTypes_name: name, assetTypes_description: "é".repeat(1000),
  }) })).resolves.toMatchObject({ json: { result: true } });
});

test("editing an asset type to a description over 1000 characters is refused with a message", async ({ asA, tenants: { a } }) => {
  const response = await asA.api("/api/assets/editAssetType.php", { instances_id: a.instanceId, formData: formData({
    assetTypes_id: a.assetTypeId, assetTypes_description: "x".repeat(1001),
  }) });
  expect(response).toMatchObject({ status: 200, json: { result: false, error: { code: "PARAM-ERROR" } } });
  expect(response.json.error.message).toContain("Description");
});

test("a project note with a title over 200 characters is refused with a message", async ({ asA, tenants: { a } }) => {
  const title = `Long note ${Date.now()} `.padEnd(201, "x");
  const response = await asA.api("/api/projects/newNote.php", { instances_id: a.instanceId, projects_id: a.projectId, projectsNotes_title: title });
  expect(response).toMatchObject({ status: 200, json: { result: false, error: { code: "PARAM-ERROR" } } });
  expect(response.json.error.message).toContain("200");
  expect(dbQuery("SELECT projectsNotes_id FROM projectsNotes WHERE projectsNotes_title LIKE ?", [title.slice(0, 30) + "%"])).toEqual([]);
});
