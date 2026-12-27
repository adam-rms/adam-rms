import { blockOtherSites } from "../offline";
import { login } from "../fixtures";
import { assign, bookings, newAsset, newProject } from "../projects";
import { dbQuery, expect, formData, test } from "../tenants";

/**
 * The everyday jobs, done through the pages as a user would: clicking the buttons and filling in the forms.
 * The API tests check the endpoints; these check the pages still call them with the right things. Records are
 * set up through the API where the page under test isn't the one that creates them.
 */

test.beforeEach(async ({ page, tenants: { a, password } }) => {
  await blockOtherSites(page.context());
  await login(page, a.users.full.email, password);
});

test("creating a project from the New Project page", async ({ page, tenants: { a } }) => {
  const name = `Journey project ${Date.now()}`;
  await page.goto("/project/new.php");
  await page.locator("#projects_name").fill(name);
  await page.locator("#projects_description").fill("Made by clicking through");
  await page.locator("#saveButton").click();

  await page.waitForURL(/\/project\/\?id=\d+/);
  const id = Number(new URL(page.url()).searchParams.get("id"));
  await expect(page.locator('a[href="#details-view"]')).toHaveText(name);
  expect(dbQuery("SELECT projects_name, projects_description, projects_manager, instances_id FROM projects WHERE projects_id = ?", [id])).toEqual([
    { projects_name: name, projects_description: "Made by clicking through", projects_manager: a.users.full.id, instances_id: a.instanceId },
  ]);
});

test("adding an asset to a project from the assets page", async ({ page, asA, tenants: { a } }) => {
  // A type with only this asset, so the page shows the asset's own "Add to project" button
  const typeName = `Journey type ${Date.now()}`;
  const type = await asA.api("/api/assets/newAssetType.php", { instances_id: a.instanceId, formData: formData({
    manufacturers_id: a.manufacturerId, assetCategories_id: a.categoryId, assetTypes_name: typeName, assetTypes_dayRate: "1.00",
  }) });
  const asset = (await asA.api("/api/assets/newAssetFromType.php", { instances_id: a.instanceId, formData: formData({ assetTypes_id: type.json.response.assetTypes_id }) })).json.response.assets_id as number;
  const project = await newProject(asA, a, a.users.full.id, { start: "2036-07-01 09:00:00", end: "2036-07-02 18:00:00" });

  await page.goto(`/assets.php?project=${project}&keyword[]=${encodeURIComponent(typeName)}`);
  await page.locator(`.addToBasketAssetButton[data-assetid="${asset}"]`).click();
  await expect(page.locator(`.removeFromBasketAssetButton[data-assetid="${asset}"]`)).toBeVisible();
  expect(bookings(asset)).toEqual([project]);

  // ...and it's on the project's asset list
  await page.goto(`/project/?id=${project}`);
  await page.locator('a[href="#assets-view"]').click();
  await expect(page.locator("#assets-view")).toContainText(typeName);
});

// Issue #1074: "add all" booked every asset of the type, not just the ones the search found
test("\"Add all\" on the assets page adds only the assets the search found", async ({ page, asA, tenants: { a } }) => {
  const typeName = `Journey add-all type ${Date.now()}`;
  const type = await asA.api("/api/assets/newAssetType.php", { instances_id: a.instanceId, formData: formData({
    manufacturers_id: a.manufacturerId, assetCategories_id: a.categoryId, assetTypes_name: typeName, assetTypes_dayRate: "1.00",
  }) });
  const typeId = type.json.response.assetTypes_id as number;
  const assets: number[] = [];
  for (let i = 0; i < 3; i++) {
    assets.push((await asA.api("/api/assets/newAssetFromType.php", { instances_id: a.instanceId, formData: formData({ assetTypes_id: typeId }) })).json.response.assets_id);
  }
  const tags = assets.map((id) => `ADDALL${id}X`);
  for (const [i, id] of assets.entries()) {
    await expect(asA.api("/api/assets/editAsset.php", { instances_id: a.instanceId, formData: formData({ assets_id: id, assets_tag: tags[i] }) }))
      .resolves.toMatchObject({ json: { result: true } });
  }
  const project = await newProject(asA, a, a.users.full.id, { start: "2036-07-05 09:00:00", end: "2036-07-06 18:00:00" });

  // Search for two of the three by tag, as scanning their barcodes into the tag search does
  await page.goto(`/assets.php?project=${project}&tags[]=${tags[0]}&tags[]=${tags[1]}`);
  await page.locator(`button[data-target="#assetDetailsModal${typeId}"]`).click();
  const addAll = page.locator(`.addToBasketAssetTypeButton[data-assetTypeId="${typeId}"]`);
  await expect(addAll).toHaveAttribute("title", "Add all of these assets to the project");
  await addAll.click();
  await expect(page.locator(`.removeFromBasketAssetButton[data-assetid="${assets[1]}"]`)).toBeVisible();

  expect(assets.map((id) => bookings(id))).toEqual([[project], [project], []]);
});

// Issue #940: searching for an asset group and using "add all" booked every asset of the type, not just the group's
test("\"Add all\" on the assets page adds only the group's assets when the search is for a group", async ({ page, asA, tenants: { a } }) => {
  const type = await asA.api("/api/assets/newAssetType.php", { instances_id: a.instanceId, formData: formData({
    manufacturers_id: a.manufacturerId, assetCategories_id: a.categoryId, assetTypes_name: `Journey group type ${Date.now()}`, assetTypes_dayRate: "1.00",
  }) });
  const typeId = type.json.response.assetTypes_id as number;
  const assets: number[] = [];
  for (const inGroup of [true, true, false]) {
    assets.push((await asA.api("/api/assets/newAssetFromType.php", { instances_id: a.instanceId, formData: formData({
      assetTypes_id: typeId, ...(inGroup ? { assets_assetGroups: String(a.assetGroupId) } : {}),
    }) })).json.response.assets_id);
  }
  const project = await newProject(asA, a, a.users.full.id, { start: "2036-07-07 09:00:00", end: "2036-07-08 18:00:00" });

  await page.goto(`/assets.php?project=${project}&group[]=${a.assetGroupId}`);
  await page.locator(`button[data-target="#assetDetailsModal${typeId}"]`).click();
  await page.locator(`.addToBasketAssetTypeButton[data-assetTypeId="${typeId}"]`).click();
  await expect(page.locator(`.removeFromBasketAssetButton[data-assetid="${assets[1]}"]`)).toBeVisible();

  expect(assets.map((id) => bookings(id))).toEqual([[project], [project], []]);
});

test("recording a payment from the project's Finance tab", async ({ page, asA, tenants: { a } }) => {
  const project = await newProject(asA, a, a.users.full.id, { start: "2036-07-03 09:00:00", end: "2036-07-04 18:00:00" });
  await page.goto(`/project/?id=${project}`);
  await page.locator('a[href="#payments-view"]').click();
  await page.locator('button.newPayment[data-type="1"]').click();
  const modal = page.locator("#newPaymentModal");
  await expect(modal).toBeVisible();
  await modal.locator('input[name="payments_reference"]').fill("JOURNEY-REF");
  await modal.locator('input[name="payments_amount"]').fill("12.50");
  await page.locator("#newPaymentModal-button").click();

  await page.waitForLoadState("load");
  await expect.poll(() => dbQuery("SELECT payments_type, payments_amount, payments_reference FROM payments WHERE projects_id = ? AND payments_deleted = 0", [project]))
    .toEqual([{ payments_type: 1, payments_amount: 1250, payments_reference: "JOURNEY-REF" }]);
  await page.locator('a[href="#payments-view"]').click();
  await expect(page.locator("#payments-view")).toContainText("£12.50");
});

test("editing and duplicating payments from the project's Finance tab", async ({ page, asA, tenants: { a } }) => {
  const project = await newProject(asA, a, a.users.full.id, { start: "2036-07-03 09:00:00", end: "2036-07-04 18:00:00" });
  const add = async (fields: Record<string, string | number>) => expect((await asA.api("/api/projects/newPayment.php", {
    instances_id: a.instanceId, formData: formData({ projects_id: project, ...fields }),
  })).json).toMatchObject({ result: true });
  // Text that looks like JSON or has quotes in it has to come back as it was typed
  await add({ payments_type: 2, payments_amount: "4.00", payments_quantity: 2, payments_supplier: `"Bob's" <Gaffer>`, payments_comment: "[1]", payments_date: "2024-02-01 09:15" });
  await add({ payments_type: 1, payments_amount: "12.50", payments_reference: "007", payments_method: "Cash", payments_comment: "Deposit", payments_date: "2024-02-02 14:30" });
  const rows = () => dbQuery(
    `SELECT payments_type type, payments_amount amount, payments_quantity quantity, payments_supplier supplier, payments_comment comment,
       payments_reference reference, payments_method method, DATE_FORMAT(payments_date, '%Y-%m-%d %H:%i') date
     FROM payments WHERE projects_id = ? AND payments_deleted = 0 ORDER BY payments_id`, [project]);
  const [sale, received] = rows();
  const modal = page.locator("#newPaymentModal");
  const open = async (button: string) => {
    await page.goto(`/project/?id=${project}`);
    await page.locator('a[href="#payments-view"]').click();
    await page.locator(`#payments-view ${button}`).click();
    await expect(modal).toBeVisible();
  };

  await open('.editPaymentButton[data-type="2"]');
  await expect(page.locator("#newPaymentModal-title")).toHaveText("Edit Sales Item");
  await modal.locator('input[name="payments_amount"]').fill("5.25");
  await page.locator("#newPaymentModal-button").click();
  await expect.poll(rows).toEqual([{ ...sale, amount: 525 }, received]);

  await open('.editPaymentButton[data-type="1"]');
  await expect(page.locator("#newPaymentModal-title")).toHaveText("Edit Payment Received");
  await modal.locator('textarea[name="payments_comment"]').fill("Deposit, corrected");
  await page.locator("#newPaymentModal-button").click();
  await expect.poll(rows).toEqual([{ ...sale, amount: 525 }, { ...received, comment: "Deposit, corrected" }]);

  await open('.duplicatePaymentButton[data-type="1"]');
  await expect(page.locator("#newPaymentModal-title")).toHaveText("Duplicate Payment Received");
  await modal.locator('input[name="payments_reference"]').fill("008");
  await page.locator("#newPaymentModal-button").click();
  await expect.poll(rows).toEqual([
    { ...sale, amount: 525 }, { ...received, comment: "Deposit, corrected" }, { ...received, comment: "Deposit, corrected", reference: "008" },
  ]);

  // Opening "Add" after "Edit" starts a blank form, and adds a payment rather than changing the one edited
  await open('.editPaymentButton[data-type="2"]');
  await modal.locator('[data-dismiss="modal"]').first().click();
  await expect(modal).toBeHidden();
  await page.locator('.btn-group:has(> .newPayment) .dropdown-toggle').click();
  await page.locator('a.newPayment[data-type="3"]').click();
  await expect(modal).toBeVisible();
  await expect(modal.locator('input[name="payments_supplier"]')).toHaveValue("");
  await modal.locator('input[name="payments_amount"]').fill("3.00");
  await page.locator("#newPaymentModal-button").click();
  await expect.poll(rows).toHaveLength(4);
  expect(rows()[0]).toEqual({ ...sale, amount: 525 });
  expect(rows()[3]).toMatchObject({ type: 3, amount: 300, quantity: 1, supplier: "", comment: "" });
});

test("dispatching an asset on the Asset Dispatch board, with the arrows and by typing its tag", async ({ page, asA, tenants: { a } }) => {
  // Two statuses of our own, after the business's others, so the "»" arrow on the first goes to the second
  const statuses = ["Journey out", "Journey back"].map((name, i) => {
    dbQuery("INSERT INTO assetsAssignmentsStatus (instances_id, assetsAssignmentsStatus_name, assetsAssignmentsStatus_order, assetsAssignmentsStatus_deleted) VALUES (?, ?, ?, 0)",
      [a.instanceId, name, 900 + i]);
    return dbQuery<{ id: number }>("SELECT MAX(assetsAssignmentsStatus_id) id FROM assetsAssignmentsStatus WHERE instances_id = ?", [a.instanceId])[0].id;
  });
  try {
    const asset = await newAsset(asA, a);
    const [{ tag }] = dbQuery<{ tag: string }>("SELECT assets_tag tag FROM assets WHERE assets_id = ?", [asset]);
    const project = await newProject(asA, a, a.users.full.id, { start: "2036-07-05 09:00:00", end: "2036-07-06 18:00:00" });
    await assign(asA, a, project, asset);
    const [{ id: assignment }] = dbQuery<{ id: number }>("SELECT assetsAssignments_id id FROM assetsAssignments WHERE projects_id = ?", [project]);
    await asA.api("/api/projects/assets/setStatus.php", { instances_id: a.instanceId, assetsAssignments_id: assignment, assetsAssignments_status: statuses[0] });
    const status = () => dbQuery<{ s: number }>("SELECT assetsAssignmentsStatus_id s FROM assetsAssignments WHERE assetsAssignments_id = ?", [assignment])[0].s;

    await page.goto(`/project/?id=${project}`);
    await page.locator('a[href="#assets-board"]').click();
    const card = page.locator(`.assetDispatchAssetList-card[data-asset="${asset}"]`);
    await expect(page.locator(`.assetDispatchAssetList[data-statusid="${statuses[0]}"]`)).toContainText(tag);
    await card.locator(".assetDispatchAssetList-statusNextButton").click();
    await expect(page.locator(`.assetDispatchAssetList[data-statusid="${statuses[1]}"]`)).toContainText(tag);
    await expect.poll(status).toBe(statuses[1]);

    await page.locator("#navItemQuickDispatch button").click();
    await page.locator(".assetStatusSelectorQuickDispatch:visible").selectOption(String(statuses[0]));
    await page.locator("#assetTagQuickDispatch").fill(tag);
    await page.locator("#goQuickDispatch").click();
    await expect.poll(status).toBe(statuses[0]);
  } finally {
    dbQuery(`UPDATE assetsAssignmentsStatus SET assetsAssignmentsStatus_deleted = 1 WHERE assetsAssignmentsStatus_id IN (${statuses.join(",")})`);
  }
});

test("reporting a fault on an asset from the New Maintenance Job page", async ({ page, asA, tenants: { a } }) => {
  const asset = await newAsset(asA, a);
  const [{ tag }] = dbQuery<{ tag: string }>("SELECT assets_tag tag FROM assets WHERE assets_id = ?", [asset]);
  await page.goto("/maintenance/job.php");
  await page.locator('input[name="maintenanceJobs_title"]').fill("Journey fault");
  await page.locator('textarea[name="maintenanceJobs_faultDescription"]').fill("It rattles");
  // The asset picker searches as you type (api/maintenance/searchAsset.php)
  await page.locator("#addAssetModal-assets + .select2 .select2-selection").click();
  await page.locator(".select2-search__field").fill(tag);
  await page.locator(".select2-results__option", { hasText: tag }).click();
  await page.getByRole("button", { name: "Create" }).click();

  await page.waitForURL(/\/maintenance\/job\.php\?id=\d+/);
  const id = Number(new URL(page.url()).searchParams.get("id"));
  expect(dbQuery("SELECT maintenanceJobs_title, maintenanceJobs_faultDescription, maintenanceJobs_assets, instances_id FROM maintenanceJobs WHERE maintenanceJobs_id = ?", [id])).toEqual([
    { maintenanceJobs_title: "Journey fault", maintenanceJobs_faultDescription: "It rattles", maintenanceJobs_assets: String(asset), instances_id: a.instanceId },
  ]);
  await expect(page.locator("body")).toContainText("Journey fault");
});

test("changing the business address on Business Settings without a website", async ({ page, tenants: { a } }) => {
  // A business doesn't need a website, so leaving it empty mustn't stop the form saving
  const address = () => dbQuery<{ address: string; website: string | null }>("SELECT instances_address address, instances_website website FROM instances WHERE instances_id = ?", [a.instanceId])[0];
  expect(address().website).toBeNull();
  try {
    await page.goto("/instances/settings.php");
    await page.locator('#basicSettings textarea[name="instances_address"]').fill("1 New Street");
    await page.locator("#basicSettings").getByRole("button", { name: "Save" }).click();
    await expect.poll(address).toEqual({ address: "1 New Street", website: null });
  } finally {
    dbQuery("UPDATE instances SET instances_address = ? WHERE instances_id = ?", [`${a.marker} address`, a.instanceId]);
  }
});
