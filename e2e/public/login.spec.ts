import { test, expect } from "@playwright/test";
import { TEST_USER } from "../env";
import { blockOtherSites } from "../offline";

test.beforeEach(async ({ page }) => {
  await blockOtherSites(page.context());
});

// The suite runs with DEV_MODE=true (as the devcontainer does), where headSecure.php
// shows the auth failure and a login link instead of redirecting.
test("unauthenticated visitors are pointed to the login page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /\/login\/$/ }).click();
  await expect(page.locator("#emailInput")).toBeVisible();
});

test("a wrong password shows an error and stays on the login page", async ({ page }) => {
  await page.goto("/login/");
  await page.locator("#emailInput").fill(TEST_USER.email);
  await page.locator("#passwordInput").fill("not-the-password");
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page.locator("#errorMessageBox")).toBeVisible();
  await expect(page).toHaveURL(/\/login\/?/);
});

test("the API rejects requests without a session", async ({ request }) => {
  const response = await request.post("/api/account/basicDetails.php");
  expect(await response.json()).toEqual({
    result: false,
    error: { message: "AUTH FAIL - No token found" },
  });
});

// The app login flow sends a token for the account to the app once the user has
// logged in. A link from anyone else must not be able to choose where that token goes.
test("app login sends the token to the app, not to a host named in the link", async ({ request }) => {
  await request.get("/login/?app-oauth&returnHost=attacker.example");
  const response = await request.post("/api/login/login.php", {
    form: { formInput: TEST_USER.email, password: TEST_USER.password },
  });
  const body = await response.json();
  expect(body.result).toBe(true);
  expect(body.response.redirect).toMatch(/^com\.bstudios\.adamrms:\/\/oauth_callback\?token=/);
});

// headSecure.php remembers the page a logged-out visitor asked for, and login sends them back to it. It used to build
// that address from "http://" and the request's Host header, so a site behind HTTPS sent people to http://, and the
// Host header chose where they went.
test("after logging in, the visitor is sent to the page they asked for on the site's own address", async ({ request, baseURL }) => {
  await request.get("/assets.php?page=2", { headers: { Host: "attacker.example" } });
  const response = await request.post("/api/login/login.php", {
    form: { formInput: TEST_USER.email, password: TEST_USER.password },
  });
  expect((await response.json()).response.redirect).toBe(`${baseURL}/assets.php?page=2`);
});
