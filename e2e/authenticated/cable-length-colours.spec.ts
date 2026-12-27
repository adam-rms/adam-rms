import { test as uiTest } from "../fixtures";
import { newAsset } from "../projects";
import { csrfTokenIn, dbQuery, expect, formData, test, type Session, type Tenant } from "../tenants";

const RED = { background: "#ff0000", text: "#ffffff" };
const BLUE = { background: "#0000ff", text: "#ffffff" };
const YELLOW = { background: "#ffff00", text: "#000000" };

/** The colours and text of the length strip on the cable sticker of an asset that is `length` long, or null if it has no strip */
async function strip(session: Session, t: Tenant, length: string) {
  const asset = await newAsset(session, t);
  const edited = await session.api("/api/assets/editAsset.php", { instances_id: t.instanceId, formData: formData({ assets_id: asset, asset_definableFields_1: length }) });
  expect(edited.json, `setting the length to ${length}`).toMatchObject({ result: true });
  const page = await session.page(`/maintenance/barcodePrint.php?ids=${asset}&groups=&barcodeType=CODE_128&numStickers=8cable&lengthMode=1&type=printout`);
  expect(page.status).toBe(200);
  const match = page.body.match(/<td style="\s*background-color:([^;]*);\s*color:([^;]*);[^"]*">([\s\S]*?)<\/td>/);
  return match && { background: match[1], text: match[2], labels: match[3].replace(/&nbsp;/g, " ").trim().split(/\s+/) };
}

async function setColours(session: Session, t: Tenant, colours: Record<string, typeof RED>) {
  const saved = await session.api("/api/instances/editInstance.php", { instances_id: t.instanceId, formData: formData({ instances_cableColours: JSON.stringify(colours) }) });
  expect(saved.json, "saving the cable colours").toMatchObject({ result: true });
}

// Issue #925: only whole number lengths got a colour strip
test("cable stickers have a colour strip for decimal lengths", async ({ asA, tenants: { a } }) => {
  await setColours(asA, a, { "1": RED, "1.5": BLUE, "10": YELLOW });

  expect(await strip(asA, a, "1.5")).toEqual({ ...BLUE, labels: Array(5).fill("1.5m") });
  expect(await strip(asA, a, "1.50")).toMatchObject(BLUE);
  // A length without its own colour gets the closest one's
  expect(await strip(asA, a, "0.5")).toMatchObject(RED);
  expect(await strip(asA, a, "12.25")).toEqual({ ...YELLOW, labels: Array(3).fill("12.25m") });

  for (const notALength of ["1.", "1.5.2", "1.5m", "long"]) expect(await strip(asA, a, notALength), notALength).toBeNull();
});

test("cable stickers repeat whole number lengths to fill the strip", async ({ asA, tenants: { a } }) => {
  await setColours(asA, a, { "1": RED, "10": YELLOW });
  expect(await strip(asA, a, "1")).toEqual({ ...RED, labels: Array(7).fill("1m") });
  expect(await strip(asA, a, "10")).toEqual({ ...YELLOW, labels: Array(6).fill("10m") });
  expect(await strip(asA, a, "100")).toEqual({ ...YELLOW, labels: Array(4).fill("100m") });
});

test("cable stickers use the colour for length 0 when it's the closest", async ({ asA, tenants: { a } }) => {
  await setColours(asA, a, { "0": BLUE, "10": YELLOW });
  expect(await strip(asA, a, "0.5")).toMatchObject(BLUE);
});

uiTest("the barcode settings page saves a colour for a decimal length", async ({ page }) => {
  await page.goto("/instances/configuration/barcodes.php", { waitUntil: "domcontentloaded" });
  await page.locator("#addNewCableColourOption").click();
  await page.locator("#cableColours input[data-type=length]").last().fill("2.75");
  await page.locator("#cableColours input[data-type=colour]").last().evaluate((input: HTMLInputElement) => { input.value = "#0000ff"; });
  const saved = page.waitForResponse((response) => response.url().includes("instances/editInstance.php"));
  await page.locator("#cableColours button[type=submit]").click();
  expect(await (await saved).json()).toMatchObject({ result: true });

  const [{ colours }] = dbQuery<{ colours: string }>(
    "SELECT instances_cableColours colours FROM instances WHERE instances_cableColours LIKE '%\"2.75\"%' ORDER BY instances_id LIMIT 1",
  );
  expect(JSON.parse(colours)["2.75"]).toEqual({ background: "#0000ff", text: "#ffffff" });
  await page.goto("/instances/configuration/barcodes.php", { waitUntil: "domcontentloaded" });
  expect(await page.locator("#cableColours input[data-type=length]").evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))).toContain("2.75");
});

uiTest("the barcode settings page shows saved colours in the browser's colour picker, and saves them unchanged", async ({ page }) => {
  // However a colour was written when it was saved: the old picker took any of these
  const saved = { "1": "#ff0000", "2": "#0F0", "3": "rgb(0, 0, 255)", "7.31": "yellow" };
  const all = () => dbQuery<{ id: number; colours: string | null }>("SELECT instances_id id, instances_cableColours colours FROM instances");
  const before = all();
  const set = await page.request.post("/api/instances/editInstance.php", {
    headers: { "X-CSRF-Token": csrfTokenIn(await page.content())! },
    form: {
      "formData[0][name]": "instances_cableColours",
      "formData[0][value]": JSON.stringify(Object.fromEntries(Object.entries(saved).map(([length, background]) => [length, { background, text: "#000000" }]))),
    },
  });
  expect(await set.json()).toMatchObject({ result: true });
  // The business the super admin's session is in
  const { id } = all().find((row) => row.colours?.includes('"7.31"'))!;
  try {
    await page.goto("/instances/configuration/barcodes.php", { waitUntil: "domcontentloaded" });
    const inputs = page.locator("#cableColours input[data-type=colour]");
    expect(await inputs.evaluateAll((all) => all.map((input) => [(input as HTMLInputElement).type, (input as HTMLInputElement).value]))).toEqual([
      ["color", "#ff0000"],
      ["color", "#00ff00"],
      ["color", "#0000ff"],
      ["color", "#ffff00"],
    ]);
    await page.locator("#addNewCableColourOption").click();
    expect(await inputs.last().evaluate((input: HTMLInputElement) => input.type)).toBe("color");

    const response = page.waitForResponse((r) => r.url().includes("instances/editInstance.php"));
    await page.locator("#cableColours button[type=submit]").click();
    expect(await (await response).json()).toMatchObject({ result: true });
    const [{ colours }] = dbQuery<{ colours: string }>("SELECT instances_cableColours colours FROM instances WHERE instances_id = ?", [id]);
    // The text colours are worked out again from each background. The row that was added has no length, so it isn't saved
    expect(JSON.parse(colours)).toEqual({
      "1": { background: "#ff0000", text: "#000000" },
      "2": { background: "#00ff00", text: "#000000" },
      "3": { background: "#0000ff", text: "#ffffff" },
      "7.31": { background: "#ffff00", text: "#000000" },
    });
  } finally {
    dbQuery("UPDATE instances SET instances_cableColours = ? WHERE instances_id = ?", [before.find((row) => row.id === id)!.colours, id]);
  }
});

