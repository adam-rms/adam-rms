import { blockOtherSites } from "../offline";
import { login } from "../fixtures";
import { dbQuery, expect, test, type Tenant } from "../tenants";

/** What goes in the quote and invoice PDFs, read from the pdfmake definition project/pdf.twig gives the browser */

const url = (t: Tenant, options: string) => `/project/projectInvoice.php?id=${t.projectId}&type=quote&draft=true&${options}`;

test.beforeEach(async ({ page, tenants: { a, password } }) => {
  await blockOtherSites(page.context());
  await login(page, a.users.full.email, password);
});

/** Every piece of text in the document, in the order it's printed */
async function printed(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const found: string[] = [];
    const walk = (node: any) => {
      if (typeof node === "string") found.push(node);
      else if (Array.isArray(node)) node.forEach(walk);
      else if (node && typeof node === "object") [node.text, node.stack, node.columns, node.table?.body].forEach(walk);
    };
    walk((window as any).docDefinition.content);
    return found;
  });
}

// Issue #1054: Sales and Staff were printed below the totals, each ending with a "Total" of its own
test("the grand total is the last amount on a quote", async ({ page, tenants: { a } }) => {
  dbQuery(
    `INSERT INTO payments (projects_id, payments_amount, payments_quantity, payments_type, payments_date, payments_comment, payments_deleted)
     VALUES (?, 1234, 1, 2, NOW(), 'Documents test sale', 0), (?, 4321, 1, 4, NOW(), 'Documents test crew', 0)`,
    [a.projectId, a.projectId],
  );
  try {
    await page.goto(url(a, "finance=on&prices=on&sales=on&staff=on&assets=on"), { waitUntil: "domcontentloaded" });
    const text = await printed(page);
    expect(text).toContain("Documents test sale");
    expect(text).toContain("Documents test crew");
    const grandTotal = text.indexOf("Grand Total");
    expect(grandTotal).toBeGreaterThan(text.indexOf("Documents test crew"));
    expect(text.slice(grandTotal + 2), "nothing after the grand total's amount").toEqual([]);
  } finally {
    dbQuery("DELETE FROM payments WHERE payments_comment IN ('Documents test sale', 'Documents test crew')");
  }
});

// Issue #848: custom fields can hold notes that clients shouldn't see
test("an asset's custom fields can be left off a quote", async ({ page, tenants: { a } }) => {
  const [type] = dbQuery<{ fields: string | null }>("SELECT assetTypes_definableFields fields FROM assetTypes WHERE assetTypes_id = ?", [a.assetTypeId]);
  const [asset] = dbQuery<{ value: string | null }>("SELECT asset_definableFields_1 value FROM assets WHERE assets_id = ?", [a.assetId]);
  dbQuery("UPDATE assetTypes SET assetTypes_definableFields = 'Internal note,,,,,,,,,' WHERE assetTypes_id = ?", [a.assetTypeId]);
  dbQuery("UPDATE assets SET asset_definableFields_1 = 'Not for clients' WHERE assets_id = ?", [a.assetId]);
  try {
    await page.goto(`/project/?id=${a.projectId}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator('#pdfGenerate input[name="definableFields"]'), "included unless it's unticked").toBeChecked();

    // With and without the comments column, as each combination lays the row out differently
    for (const comments of ["", "&comments=on"]) {
      await page.goto(url(a, `assets=on&showAll=on&definableFields=on${comments}`), { waitUntil: "domcontentloaded" });
      expect(await printed(page)).toContain("Internal note: Not for clients");

      await page.goto(url(a, `assets=on&showAll=on${comments}`), { waitUntil: "domcontentloaded" });
      expect((await printed(page)).join("\n")).not.toContain("Not for clients");
      // pdfmake refuses to draw a table whose rows have different numbers of cells
      const pages = await page.evaluate(() => new Promise<number>((done) => (window as any).pdfMake.createPdf((window as any).docDefinition).getBuffer((file: Uint8Array) => done(file.length))));
      expect(pages).toBeGreaterThan(0);
    }
  } finally {
    dbQuery("UPDATE assetTypes SET assetTypes_definableFields = ? WHERE assetTypes_id = ?", [type.fields, a.assetTypeId]);
    dbQuery("UPDATE assets SET asset_definableFields_1 = ? WHERE assets_id = ?", [asset.value, a.assetId]);
  }
});
