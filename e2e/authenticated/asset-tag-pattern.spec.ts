import { spawn } from "child_process";
import path from "path";
import { dbQuery, expect, formData, newSession, test, type Session } from "../tenants";
import { login } from "../fixtures";
import { APP_ENV, BASE_URL, PHP_BINARY, PORT } from "../env";

test("rejects asset tag patterns that could exceed the database column as the counter grows", async ({ asA, tenants: { a } }) => {
  const tooLongAtMaximumCounter = `${"A".repeat(197)}{1}`;
  const original = dbQuery<{ pattern: string | null }>(
    "SELECT instances_assetTagPattern pattern FROM instances WHERE instances_id = ?", [a.instanceId],
  )[0].pattern;

  const response = await asA.api("/api/instances/editInstance.php", {
    formData: formData({ instances_assetTagPattern: tooLongAtMaximumCounter }),
  });

  expect(response.json).toMatchObject({ result: false });
  expect(response.json.error.message).toBe("Enter a pattern with one counter such as E-{7}. The counter can be {1} to {18}, and there can be up to 182 other characters.");
  expect(dbQuery<{ pattern: string | null }>(
    "SELECT instances_assetTagPattern pattern FROM instances WHERE instances_id = ?", [a.instanceId],
  )[0].pattern).toBe(original);
});

test("reports counter exhaustion before creating an asset", async ({ asA, tenants: { a } }) => {
  const pattern = `E2E-OVERFLOW-${Date.now()}-{1}`;
  const prefix = pattern.slice(0, pattern.indexOf("{"));
  const highestTag = `${prefix}${"9".repeat(18)}`;
  const originalPattern = dbQuery<{ pattern: string | null }>(
    "SELECT instances_assetTagPattern pattern FROM instances WHERE instances_id = ?", [a.instanceId],
  )[0].pattern;
  const originalAssetTag = dbQuery<{ tag: string }>(
    "SELECT assets_tag tag FROM assets WHERE assets_id = ?", [a.assetId],
  )[0].tag;
  const originalAssetCount = dbQuery<{ count: number }>(
    "SELECT COUNT(*) count FROM assets WHERE instances_id = ?", [a.instanceId],
  )[0].count;

  try {
    dbQuery("UPDATE instances SET instances_assetTagPattern = ? WHERE instances_id = ?", [pattern, a.instanceId]);
    dbQuery("UPDATE assets SET assets_tag = ? WHERE assets_id = ?", [highestTag, a.assetId]);

    const response = await asA.api("/api/assets/newAssetFromType.php", {
      instances_id: a.instanceId,
      formData: formData({ assetTypes_id: a.assetTypeId }),
    });

    expect(response.json).toMatchObject({ result: false, error: { code: "TAG-GENERATION-FAIL" } });
    expect(dbQuery<{ count: number }>(
      "SELECT COUNT(*) count FROM assets WHERE instances_id = ?", [a.instanceId],
    )[0].count).toBe(originalAssetCount);
  } finally {
    dbQuery("UPDATE assets SET assets_tag = ? WHERE assets_id = ?", [originalAssetTag, a.assetId]);
    dbQuery("UPDATE instances SET instances_assetTagPattern = ? WHERE instances_id = ?", [originalPattern, a.instanceId]);
  }
});

test("saves an asset tag pattern and uses its padded counter for new assets", async ({ asA, page, tenants: { a, password } }) => {
  const original = dbQuery<{ pattern: string | null }>(
    "SELECT instances_assetTagPattern pattern FROM instances WHERE instances_id = ?", [a.instanceId],
  )[0].pattern;
  const pattern = `E2E-${Date.now()}-{5}-AV`;

  try {
    await login(page, a.users.full.email, password);
    await page.goto("/instances/configuration/barcodes.php");
    const patternInput = page.getByLabel("Pattern");
    await expect(patternInput).toBeVisible();
    await patternInput.fill(pattern);
    await page.getByRole("button", { name: "Save" }).first().click();
    await expect.poll(() => dbQuery<{ pattern: string }>(
      "SELECT instances_assetTagPattern pattern FROM instances WHERE instances_id = ?", [a.instanceId],
    )[0].pattern).toBe(pattern);

    const timestamp = pattern.split("-")[1];

    // Create two assets to confirm the MAX/increment counter actually starts at 1 and advances, not just that it pads to 5 digits.
    const createdFirst = await asA.api("/api/assets/newAssetFromType.php", {
      instances_id: a.instanceId,
      formData: formData({ assetTypes_id: a.assetTypeId }),
    });
    expect(createdFirst.json).toMatchObject({ result: true });
    expect(createdFirst.json.response.assets_tag).toBe(`E2E-${timestamp}-00001-AV`);
    const firstAssetId = createdFirst.json.response.assets_id;
    const firstBarcode = dbQuery<{ value: string }>(
      "SELECT assetsBarcodes_value value FROM assetsBarcodes WHERE assets_id = ? AND assetsBarcodes_type = 'QR_CODE'",
      [firstAssetId],
    )[0];
    expect(firstBarcode.value).toBe(createdFirst.json.response.assets_tag);

    const createdSecond = await asA.api("/api/assets/newAssetFromType.php", {
      instances_id: a.instanceId,
      formData: formData({ assetTypes_id: a.assetTypeId }),
    });
    expect(createdSecond.json).toMatchObject({ result: true });
    expect(createdSecond.json.response.assets_tag).toBe(`E2E-${timestamp}-00002-AV`);
    const secondAssetId = createdSecond.json.response.assets_id;
    const secondBarcode = dbQuery<{ value: string }>(
      "SELECT assetsBarcodes_value value FROM assetsBarcodes WHERE assets_id = ? AND assetsBarcodes_type = 'QR_CODE'",
      [secondAssetId],
    )[0];
    expect(secondBarcode.value).toBe(createdSecond.json.response.assets_tag);
  } finally {
    dbQuery("UPDATE instances SET instances_assetTagPattern = ? WHERE instances_id = ?", [original, a.instanceId]);
  }
});

test("the same asset tag keeps matching barcodes in different instances", async ({ asA, playwright, tenants: { a, b, password } }) => {
  const originals = dbQuery<{ instances_id: number; pattern: string | null }>(
    "SELECT instances_id, instances_assetTagPattern pattern FROM instances WHERE instances_id IN (?, ?)", [a.instanceId, b.instanceId],
  );
  const pattern = `E2E-COLLISION-${Date.now()}-{5}`;

  try {
    dbQuery("UPDATE instances SET instances_assetTagPattern = ? WHERE instances_id IN (?, ?)", [pattern, a.instanceId, b.instanceId]);
    const createdA = await asA.api("/api/assets/newAssetFromType.php", {
      instances_id: a.instanceId,
      formData: formData({ assetTypes_id: a.assetTypeId }),
    });
    expect(createdA.json).toMatchObject({ result: true });
    const assetA = createdA.json.response;
    const printedA = await asA.page(`/maintenance/barcodePrint.php?ids=${assetA.assets_id}&groups=&blanks=0&barcodeType=CODE_128`);
    expect(printedA.status).toBe(200);
    const assetABarcode = dbQuery<{ value: string }>(
      "SELECT assetsBarcodes_value value FROM assetsBarcodes WHERE assets_id = ? AND assetsBarcodes_type = 'CODE_128'",
      [assetA.assets_id],
    )[0];
    expect(assetABarcode.value).toBe(assetA.assets_tag);

    // A separate request context for B, so logging in doesn't touch the shared, worker-scoped `asA` session.
    const requestB = await playwright.request.newContext({ baseURL: BASE_URL });
    try {
      const asB = await newSession(requestB, b.users.full.email, password);
      const createdB = await asB.api("/api/assets/newAssetFromType.php", {
        instances_id: b.instanceId,
        formData: formData({ assetTypes_id: b.assetTypeId }),
      });
      expect(createdB.json).toMatchObject({ result: true });
      const assetB = createdB.json.response;
      expect(assetA.assets_tag).toBe(assetB.assets_tag);
      const assetBQr = dbQuery<{ value: string }>(
        "SELECT assetsBarcodes_value value FROM assetsBarcodes WHERE assets_id = ? AND assetsBarcodes_type = 'QR_CODE'",
        [assetB.assets_id],
      )[0];
      expect(assetBQr.value).toBe(assetB.assets_tag);

      const printedB = await asB.page(`/maintenance/barcodePrint.php?ids=${assetB.assets_id}&groups=&blanks=0&barcodeType=CODE_128`);
      expect(printedB.status).toBe(200);
      const assetBBarcode = dbQuery<{ value: string }>(
        "SELECT assetsBarcodes_value value FROM assetsBarcodes WHERE assets_id = ? AND assetsBarcodes_type = 'CODE_128'",
        [assetB.assets_id],
      )[0];
      expect(assetBBarcode.value).toBe(assetB.assets_tag);
    } finally {
      await requestB.dispose();
    }
  } finally {
    for (const instance of originals) {
      dbQuery("UPDATE instances SET instances_assetTagPattern = ? WHERE instances_id = ?", [instance.pattern, instance.instances_id]);
    }
  }
});

/** Runs `body` with business A's (and B's, if given) asset tag pattern set, then puts it back */
async function withPattern(pattern: string | null, instanceIds: number[], body: () => Promise<void>) {
  const set = (value: string | null, id: number) => dbQuery("UPDATE instances SET instances_assetTagPattern = ? WHERE instances_id = ?", [value, id]);
  const originals = instanceIds.map((id) => dbQuery<{ pattern: string | null }>("SELECT instances_assetTagPattern pattern FROM instances WHERE instances_id = ?", [id])[0].pattern);
  instanceIds.forEach((id) => set(pattern, id));
  try {
    await body();
  } finally {
    instanceIds.forEach((id, i) => set(originals[i], id));
  }
}

test("an empty pattern goes back to the default", async ({ asA, tenants: { a } }) => {
  await withPattern("E-{7}", [a.instanceId], async () => {
    const saved = await asA.api("/api/instances/editInstance.php", { formData: formData({ instances_assetTagPattern: "" }) });
    expect(saved.json).toMatchObject({ result: true });
    const created = await asA.api("/api/assets/newAssetFromType.php", { formData: formData({ assetTypes_id: a.assetTypeId }) });
    expect(created.json.response.assets_tag).toMatch(/^A-\d{4,}$/);
  });
});

test("counts on from the highest matching tag, whatever characters are in the pattern", async ({ asA, tenants: { a } }) => {
  const prefix = `É.+*?[^]$()|\\/#-${Date.now()}-`;
  await withPattern(`${prefix}{3}.ü`, [a.instanceId], async () => {
    // 1000 has outgrown the pattern's digits; the others are near misses, or too long to be a counter
    const tags = [`${prefix}1000.ü`, `${prefix}999.ü`, `${prefix}5000`, `${prefix}6000xü`, `${prefix}${"9".repeat(25)}.ü`];
    for (const tag of tags) dbQuery("INSERT INTO assets (assets_tag, assetTypes_id, instances_id) VALUES (?, ?, ?)", [tag, a.assetTypeId, a.instanceId]);
    const created = await asA.api("/api/assets/newAssetFromType.php", { formData: formData({ assetTypes_id: a.assetTypeId }) });
    expect(created.json, created.body.slice(0, 300)).toMatchObject({ result: true, response: { assets_tag: `${prefix}1001.ü` } });
  });
});

test("importing assets without tags gives each row the next one", async ({ asA, tenants: { a } }) => {
  const prefix = `E2E-IMPORTED-${Date.now()}-`;
  await withPattern(`${prefix}{3}`, [a.instanceId], async () => {
    // The columns import.php expects, in order (see $CSVHEADERS there)
    const headers = ["assetTypes_name", "assetTypes_description", "assetTypes_productLink", "assetTypes_mass", "assetTypes_dayRate", "assetTypes_weekRate", "assetTypes_value", "assetCategories_name", "manufacturers_name", "assets_tag", "assets_notes", "assets_storageLocation", "assets_dayRate", "assets_WeekRate", "assets_value", "assets_mass", ...Array.from({ length: 10 }, (_, i) => `assetType_definableFieldsName_${i + 1}`), ...Array.from({ length: 10 }, (_, i) => `asset_definableFields_${i + 1}`)];
    const [{ name }] = dbQuery<{ name: string }>("SELECT assetTypes_name name FROM assetTypes WHERE assetTypes_id = ?", [a.assetTypeId]);
    const rows = ["", `${prefix}007`, "", ""].map((tag) => headers.map((h) => ({ assetTypes_name: name, assets_tag: tag } as Record<string, string>)[h] ?? ""));
    const response = await asA.upload("/api/assets/import.php", {
      csvFile: { name: "assets.csv", mimeType: "text/csv", buffer: Buffer.from([headers, ...rows].map((row) => row.join(",")).join("\n") + "\n") },
    });
    expect(response.json, response.body.slice(0, 500)).toMatchObject({ result: true, response: { failedAssets: [] } });
    expect(response.json.response.successfulAssets.map((asset: { assets_tag: string }) => asset.assets_tag)).toEqual(["001", "007", "008", "009"].map((n) => prefix + n));
  });
});

test("a transferred asset gets a new tag only if the new business already uses its tag", async ({ playwright, tenants: { a, b, sharedUser, password } }) => {
  const prefix = `E2E-TRANSFER-${Date.now()}-`;
  await withPattern(`${prefix}{3}`, [a.instanceId, b.instanceId], async () => {
    const request = await playwright.request.newContext({ baseURL: BASE_URL });
    try {
      const asShared = await newSession(request, sharedUser.email, password);
      const insert = (tag: string, instanceId: number, typeId: number) => {
        dbQuery("INSERT INTO assets (assets_tag, assetTypes_id, instances_id) VALUES (?, ?, ?)", [tag, typeId, instanceId]);
        return dbQuery<{ id: number }>("SELECT assets_id id FROM assets WHERE assets_tag = ? AND instances_id = ?", [tag, instanceId])[0].id;
      };
      insert(`${prefix}001`, b.instanceId, b.assetTypeId);
      const taken = insert(`${prefix}001`, a.instanceId, a.assetTypeId);
      const free = insert(`${prefix}050`, a.instanceId, a.assetTypeId);
      for (const id of [taken, free]) {
        const moved = await asShared.api("/api/assets/transfer.php", { instances_id: a.instanceId, assets_id: id, new_instances_id: b.instanceId, assetTypes_id: b.assetTypeId });
        expect(moved.json, moved.body.slice(0, 300)).toMatchObject({ result: true });
      }
      expect(dbQuery<{ tag: string }>("SELECT assets_tag tag FROM assets WHERE instances_id = ? AND assets_tag LIKE ? ORDER BY assets_id", [b.instanceId, `${prefix}%`]).map(({ tag }) => tag))
        .toEqual(["001", "002", "050"].map((n) => prefix + n));
    } finally {
      await request.dispose();
    }
  });
});

test("assets added at the same moment don't get the same tag", async ({ playwright, tenants: { a, password } }) => {
  const prefix = `E2E-PARALLEL-${Date.now()}-`;
  // The suite's server handles one request at a time, so this needs one of its own
  const baseURL = `http://127.0.0.1:${Number(PORT) + 1000}`;
  const server = spawn(PHP_BINARY, ["-S", baseURL.replace("http://", ""), "-t", path.resolve(__dirname, "../../src")], {
    env: { ...process.env, ...APP_ENV, PHP_CLI_SERVER_WORKERS: "4" }, stdio: "ignore", detached: true,
  });
  const requests = await Promise.all(Array.from({ length: 4 }, () => playwright.request.newContext({ baseURL })));
  try {
    await expect.poll(() => requests[0].get("/login/").then((r) => r.status(), () => 0)).toBe(200);
    // A session each, as PHP runs requests from the same session one after another
    const sessions: Session[] = [];
    for (const request of requests) sessions.push(await newSession(request, a.users.full.email, password));
    await withPattern(`${prefix}{3}`, [a.instanceId], async () => {
      const tags: string[] = [];
      for (let round = 0; round < 5; round++) {
        const created = await Promise.all(sessions.map((session) => session.api("/api/assets/newAssetFromType.php", { formData: formData({ assetTypes_id: a.assetTypeId }) })));
        tags.push(...created.map((c) => c.json?.response?.assets_tag));
      }
      expect(tags.sort()).toEqual(Array.from({ length: 20 }, (_, i) => prefix + String(i + 1).padStart(3, "0")));
    });
  } finally {
    await Promise.all(requests.map((request) => request.dispose()));
    process.kill(-server.pid!); // The whole group, as the server's workers are processes of their own
  }
});
