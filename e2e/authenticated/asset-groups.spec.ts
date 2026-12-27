import { dbQuery, expect, formData, test } from "../tenants";

/**
 * assets_assetGroups is a comma separated list of asset group IDs. asset.php puts it straight into an
 * `IN (...)` clause, so whatever is stored there must only ever be group IDs.
 */

const breakout = "0) OR (1=1";

test("adding an asset keeps only this business's group IDs in its groups", async ({ asA, tenants: { a, b } }) => {
  const created = await asA.api("/api/assets/newAssetFromType.php", { formData: formData({
    assetTypes_id: a.assetTypeId, assets_assetGroups: `${a.assetGroupId},${b.assetGroupId},${breakout}`,
  }) });
  expect(created.json.result).toBe(true);
  const id = created.json.response.assets_id as number;
  expect(dbQuery("SELECT assets_assetGroups FROM assets WHERE assets_id = ?", [id])).toEqual([{ assets_assetGroups: String(a.assetGroupId) }]);

  const page = await asA.page(`/asset.php?id=${a.assetTypeId}&asset=${id}`);
  expect(page.body).toContain(`${a.marker} asset group`);
  expect(page.body).not.toContain(`${b.marker} asset group`);
});

test("an asset whose stored groups aren't IDs doesn't change the asset page's group query", async ({ asA, tenants: { a, b } }) => {
  const created = await asA.api("/api/assets/newAssetFromType.php", { formData: formData({ assetTypes_id: a.assetTypeId }) });
  const id = created.json.response.assets_id as number;
  // As an asset added before newAssetFromType.php checked the groups could have been left
  dbQuery("UPDATE assets SET assets_assetGroups = ? WHERE assets_id = ?", [`${a.assetGroupId},${breakout}`, id]);

  const page = await asA.page(`/asset.php?id=${a.assetTypeId}&asset=${id}`);
  expect(page.status).toBe(200);
  expect(page.body).toContain(`${a.marker} asset group`);
  expect(page.body).not.toContain(`${b.marker} asset group`);
});
