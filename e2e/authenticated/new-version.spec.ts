import { cacheCdn } from "../cdn";
import { login } from "../fixtures";
import { test, expect } from "../tenants";

test("the dashboard tells those who can migrate the business about the new version", async ({ asA, asLimitedA }) => {
  const dashboard = await asA.page("/");
  expect(dashboard.body).toContain('id="newVersionBanner"');
  expect(dashboard.body).toContain("/instances/newVersion.php");

  expect((await asLimitedA.page("/")).body).not.toContain('id="newVersionBanner"');
});

test("instances/newVersion.php explains the move, and what the user can do for each of their businesses", async ({ asA, asLimitedA, tenants: { a, b } }) => {
  const page = await asA.page("/instances/newVersion.php");
  expect(page.body).toContain('href="https://adam-rms.com/register"');
  expect(page.body).toContain(a.marker);
  expect(page.body).toContain("ask its billing contact to bring it across.");
  expect(page.body).not.toContain(b.marker);

  const limited = await asLimitedA.page("/instances/newVersion.php");
  expect(limited.body).toContain("ask an administrator of the business to move it.");
});

test("instances/newVersion.php draws one line down its steps, not the dashboard theme's as well", async ({ page, tenants: { a, password } }) => {
  await cacheCdn(page.context());
  await login(page, a.users.full.email, password);
  await page.goto("/instances/newVersion.php");

  const steps = page.locator(".nv ol");
  await expect(steps.locator("> li")).toHaveCount(5);
  // The theme styles lists with the class "timeline", drawing a line of its own in ::before
  expect(await steps.evaluate((list) => getComputedStyle(list, "::before").content)).toBe("none");
  // Each step keeps its number, and the page's own line beside it
  const first = steps.locator("> li").first();
  expect(await first.evaluate((step) => getComputedStyle(step, "::before").content)).toBe("counter(step)");
  expect(await first.evaluate((step) => getComputedStyle(step).borderLeftWidth)).toBe("2px");
});
