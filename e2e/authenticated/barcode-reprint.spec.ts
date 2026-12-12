import { newAsset } from "../projects";
import { dbQuery, expect, formData, test } from "../tenants";

/** The barcode values maintenance/barcodePrint.php puts on the page */
function printed(body: string) {
  return [...body.matchAll(/api\/assets\/barcodes\/\?barcode=([^&"]*)&/g)].map((match) => decodeURIComponent(match[1]));
}

// Issue #926: the generator kept printing the barcode made from the asset's first tag
test("barcodePrint.php prints a barcode of the asset's current tag after the tag is changed", async ({ asA, tenants: { a } }) => {
  const asset = await newAsset(asA, a);
  const retag = (tag: string) => asA.api("/api/assets/editAsset.php", { instances_id: a.instanceId, formData: formData({ assets_id: asset, assets_tag: tag }) });
  // Tags no other business's asset has: a tag that's already someone's barcode gets a random number instead
  const firstTag = `E2E926A${asset}`;
  const newTag = `E2E926B${asset}`;
  const url = `/maintenance/barcodePrint.php?ids=${asset}&groups=&barcodeType=CODE_128&numStickers=8&mass=1&type=printout`;

  await expect(retag(firstTag)).resolves.toMatchObject({ json: { result: true } });
  const first = await asA.page(url);
  expect(first.status).toBe(200);
  expect(printed(first.body)).toEqual([firstTag]);

  await expect(retag(newTag)).resolves.toMatchObject({ json: { result: true } });

  const second = await asA.page(url);
  expect(printed(second.body)).toEqual([newTag]);
  // Printing again doesn't make another barcode, and stickers already on the kit still scan
  expect(printed((await asA.page(url)).body)).toEqual([newTag]);
  expect(dbQuery("SELECT assetsBarcodes_value value FROM assetsBarcodes WHERE assets_id = ? AND assetsBarcodes_type = 'CODE_128' AND assetsBarcodes_deleted = 0 ORDER BY assetsBarcodes_id", [asset]))
    .toEqual([{ value: firstTag }, { value: newTag }]);
});

test("barcodePrint.php prints the asset's own mass", async ({ asA, tenants: { a } }) => {
  const asset = await newAsset(asA, a);
  await expect(asA.api("/api/assets/editAsset.php", { instances_id: a.instanceId, formData: formData({ assets_id: asset, assets_mass: 42.5 }) }))
    .resolves.toMatchObject({ json: { result: true } });
  const page = await asA.page(`/maintenance/barcodePrint.php?ids=${asset}&groups=&barcodeType=CODE_128&numStickers=8&mass=1&type=printout`);
  expect(page.body).toContain("42.5");
  expect(page.body).not.toContain("Fatal error");
});

test("barcodePrint.php prints the barcode an asset already has when the asset has no tag", async ({ asA, tenants: { a } }) => {
  const asset = await newAsset(asA, a);
  const url = `/maintenance/barcodePrint.php?ids=${asset}&groups=&barcodeType=CODE_128&numStickers=8&mass=1&type=printout`;
  const tag = `E2ENOTAG${asset}`;
  await expect(asA.api("/api/assets/editAsset.php", { instances_id: a.instanceId, formData: formData({ assets_id: asset, assets_tag: tag }) })).resolves.toMatchObject({ json: { result: true } });
  expect(printed((await asA.page(url)).body)).toEqual([tag]);

  dbQuery("UPDATE assets SET assets_tag = NULL WHERE assets_id = ?", [asset]);
  const page = await asA.page(url);
  expect(page.status).toBe(200);
  expect(printed(page.body)).toEqual([tag]);
});
