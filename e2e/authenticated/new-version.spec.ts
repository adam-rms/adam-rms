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
