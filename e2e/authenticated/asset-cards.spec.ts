import { blockOtherSites } from "../offline";
import { login } from "../fixtures";
import { dbQuery, expect, test } from "../tenants";
import { newAsset, newProject, assign } from "../projects";

/** The cards on the asset search page */

// Issue #817
test("an asset's card says how many are free on the project's dates", async ({ asA, tenants: { a } }) => {
  const dates = { start: "2036-03-01 09:00:00", end: "2036-03-03 09:00:00" };
  const busy = await newProject(asA, a, a.users.full.id, dates);
  const planning = await newProject(asA, a, a.users.full.id, dates);
  const assetId = await newAsset(asA, a);
  const card = async (query: string) => {
    const { body } = await asA.page(`/assets.php?keyword[]=${encodeURIComponent(name)}${query}`);
    return body.match(/title="Number (?:available|owned)[^>]*>.*?<\/span>\s*([^<]+)<\/li>/)?.[1].trim();
  };
  const [{ name }] = dbQuery<{ name: string }>("SELECT assetTypes_name name FROM assetTypes WHERE assetTypes_id = ?", [a.assetTypeId]);

  const before = (await card(`&project=${planning}`))!.match(/^(\d+) \/ (\d+) available$/)!;
  expect(before, "available / owned").toBeTruthy();
  expect(await card(""), "without dates only the number owned is known").toBe(before[2]);

  expect((await assign(asA, a, busy, assetId)).json).toMatchObject({ result: true });
  expect(await card(`&project=${planning}`)).toBe(`${Number(before[1]) - 1} / ${before[2]} available`);
});

// Issue #766: small and oddly shaped images were left at their own size in the corner
test("asset images fill the space they're given without being stretched", async ({ page, tenants: { a, password } }) => {
  await blockOtherSites(page.context());
  await login(page, a.users.full.email, password);
  await page.goto("/assets.php", { waitUntil: "domcontentloaded" });
  const template = await import("fs").then((fs) => ["assets.twig", "asset.twig"].map((file) => fs.readFileSync(`${__dirname}/../../src/${file}`, "utf8")));
  for (const source of template) {
    const style = source.match(/<img class="img-fluid"[^>]*?style="([^"]+)"/)![1];
    const drawn = await page.evaluate(async (css) => {
      const holder = document.createElement("div");
      holder.style.width = "210px";
      holder.innerHTML = `<img class="img-fluid" style="${css}">`;
      document.body.appendChild(holder);
      const image = holder.querySelector("img")!;
      image.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="30"/>');
      await image.decode();
      const { width } = image.getBoundingClientRect();
      const fit = getComputedStyle(image).objectFit;
      holder.remove();
      return { width, fit };
    }, style);
    expect(drawn).toEqual({ width: 210, fit: "contain" });
  }
});
