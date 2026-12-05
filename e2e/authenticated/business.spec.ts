import { createHmac } from "crypto";
import { test, expect, dbQuery, mentions, seedTenants, succeeded } from "../tenants";

test.afterEach(() => {
  seedTenants();
});

test("api/instances/switch.php only switches to the user's own businesses", async ({ asA, tenants: { a, b } }) => {
  expect(succeeded(await asA.api("/api/instances/switch.php", { instances_id: b.instanceId }))).toBe(false);
  expect(succeeded(await asA.api("/api/instances/switch.php", { instances_id: a.instanceId })), "control: A's own").toBe(true);
  const list = await asA.api("/api/instances/list.php");
  expect(list.json.response).toEqual([expect.objectContaining({ instances_id: a.instanceId, this: true })]);
  expect(mentions(list, b.marker)).toBe(false);
});

test("api/instances/searchUser.php finds a user to add only by their exact email", async ({ asA, tenants: { a, b } }) => {
  // Adding someone from another business by their email address is how businesses share staff
  const exact = await asA.api("/api/instances/searchUser.php", { term: b.users.full.email });
  expect(exact.json.response).toEqual([expect.objectContaining({ users_userid: b.users.full.id })]);
  expect((await asA.api("/api/instances/searchUser.php", { term: "e2e_tenant_b" })).json.response).toEqual([]);
  // Nobody already in the business, and no deleted accounts
  expect((await asA.api("/api/instances/searchUser.php", { term: a.users.limited.email })).json.response).toEqual([]);
  expect((await asA.api("/api/instances/searchUser.php", { term: b.users.deleted.email })).json.response).toEqual([]);
});

test("api/instances/searchUser.php and addUser.php won't add an account that hasn't verified its email", async ({ asA, tenants: { a } }) => {
  // Anyone can sign up with someone else's email, so with verification in force only the email's proven owner can be added
  const email = `e2e-unverified-${Date.now()}@example.com`;
  dbQuery(`INSERT INTO users (users_username, users_name1, users_name2, users_email, users_created, users_salty1, users_password, users_salty2, users_hash, users_emailVerified, users_deleted, users_suspended)
    VALUES (?, 'E2E', 'Unverified', ?, NOW(), 'e2e', 'e2e', 'e2e', 'sha256', 0, 0, 0)`, [`e2eunverified${Date.now()}`, email]);
  const [{ users_userid: id }] = dbQuery<{ users_userid: number }>("SELECT users_userid FROM users WHERE users_email = ?", [email]);
  const memberships = () => dbQuery("SELECT userInstances_id FROM userInstances WHERE users_userid = ? AND userInstances_deleted = 0", [id]).length;
  const add = () => asA.api("/api/instances/addUser.php", { rolegroup: a.positions.limited, rolename: "e2e", users: [id] });
  dbQuery("REPLACE INTO config (config_key, config_value) VALUES ('EMAILS_ENABLED', 'Enabled')");
  try {
    expect((await asA.api("/api/instances/searchUser.php", { term: email })).json.response).toEqual([]);
    expect(succeeded(await add())).toBe(false);
    expect(memberships()).toBe(0);

    // control: once they've verified it they can be found and added
    dbQuery("UPDATE users SET users_emailVerified = 1 WHERE users_userid = ?", [id]);
    expect((await asA.api("/api/instances/searchUser.php", { term: email })).json.response).toEqual([expect.objectContaining({ users_userid: id })]);
    expect(succeeded(await add())).toBe(true);
    expect(memberships()).toBe(1);
  } finally {
    dbQuery("DELETE FROM config WHERE config_key = 'EMAILS_ENABLED'");
    dbQuery("DELETE FROM userInstances WHERE users_userid = ?", [id]);
    dbQuery("DELETE FROM users WHERE users_userid = ?", [id]);
  }
});

test("api/instances/signupCodes/taken.php says whether a code is in use anywhere", async ({ asA }) => {
  // Codes are global, so it has to look at every business's
  expect((await asA.api("/api/instances/signupCodes/taken.php", { signupCode: "e2e-tenant-b-signup" }, "GET")).json.response).toEqual({ taken: true });
  expect((await asA.api("/api/instances/signupCodes/taken.php", { signupCode: `e2e-unused-${Date.now()}` }, "GET")).json.response).toEqual({ taken: false });
});

test("api/instances/calendar-export.php needs the business's calendar key", async ({ request, tenants: { a, b } }) => {
  const calendar = (id: number, key: string) => request.post("/api/instances/calendar-export.php", { form: { id, key } }).then((r) => r.text());
  const own = await calendar(a.instanceId, "e2e-calendar-hash-a");
  expect(own).toContain("BEGIN:VCALENDAR");
  expect(own).toContain(`${a.marker} project`);
  expect(own).not.toContain(b.marker);
  expect(await calendar(b.instanceId, "e2e-calendar-hash-a")).toBe("404");
  expect(await calendar(a.instanceId, "")).toBe("404");
});

test.describe("billing", () => {
  test("only the billing contact can manage a subscription", async ({ asA }) => {
    // The seeded businesses have no billing contact, so nobody gets as far as Stripe
    const response = await asA.api("/api/instances/billing/billingPortal.php");
    expect(response.body).toContain("Sorry, you are not the billing contact for this business");
  });

  test("a suspended business can only use the API to resolve its suspension", async ({ asA, tenants: { a } }) => {
    // Stands in for the Stripe webhook suspending a business whose payment failed
    dbQuery("UPDATE instances SET instances_suspended = 1, instances_suspendedReasonType = 'billing', instances_suspendedReason = 'as payment is required' WHERE instances_id = ?", [a.instanceId]);
    try {
      expect((await asA.page("/index.php")).body, "control: the pages are already blocked").toContain("is suspended");
      const list = await asA.api("/api/projects/list.php");
      expect(list.json).toMatchObject({ result: false, error: { code: "INSTANCE-SUSPENDED" } });
      expect(mentions(list, a.marker)).toBe(false);
      const name = `E2E suspended client ${Date.now()}`;
      expect((await asA.api("/api/clients/new.php", { clients_name: name })).json).toMatchObject({ result: false, error: { code: "INSTANCE-SUSPENDED" } });
      expect(dbQuery("SELECT clients_id FROM clients WHERE clients_name = ?", [name])).toEqual([]);
      // What the suspension page offers still works: billing, switching business and the user's own account
      expect((await asA.api("/api/instances/billing/billingPortal.php")).body).toContain("Sorry, you are not the billing contact for this business");
      expect(succeeded(await asA.api("/api/instances/list.php"))).toBe(true);
      expect(succeeded(await asA.api("/api/instances/switch.php", { instances_id: a.instanceId }))).toBe(true);
      expect(succeeded(await asA.api("/api/account/theme.php"))).toBe(true);
    } finally {
      dbQuery("UPDATE instances SET instances_suspended = 0, instances_suspendedReasonType = NULL, instances_suspendedReason = NULL WHERE instances_id = ?", [a.instanceId]);
    }
  });

  test("a business with no plan can't start one", async ({ asA, request, tenants: { a } }) => {
    // The billing contact used to be offered the plans here, each with a link to a Stripe checkout
    dbQuery("UPDATE instances SET instances_suspended = 1, instances_suspendedReasonType = 'noplan', instances_suspendedReason = '', instances_billingUser = ? WHERE instances_id = ?", [a.users.full.id, a.instanceId]);
    try {
      const page = (await asA.page("/index.php")).body;
      expect(page).toContain("has no plan");
      expect(page).toContain("new plans can no longer be started here");
      expect(page).not.toContain("billing/getPrices.php");
      expect(page).not.toContain("billing/subscribe.php");
      for (const endpoint of ["getPrices.php", "subscribe.php", "postSubscribeDelay.php"]) {
        expect((await request.get(`/api/instances/billing/${endpoint}`)).status(), endpoint).toBe(404);
      }
    } finally {
      dbQuery("UPDATE instances SET instances_suspended = 0, instances_suspendedReasonType = NULL, instances_suspendedReason = NULL, instances_billingUser = NULL WHERE instances_id = ?", [a.instanceId]);
    }
  });

  test("webhooks.php changes nothing without Stripe configured", async ({ request, tenants: { a } }) => {
    const before = dbQuery("SELECT * FROM instances WHERE instances_id = ?", [a.instanceId]);
    const webhook = await request.post("/api/instances/billing/webhooks.php", {
      data: { type: "customer.subscription.updated", data: { object: { status: "active", metadata: { instance_id: a.instanceId } } } },
    });
    expect(await webhook.text()).not.toContain('"result":true');
    expect(dbQuery("SELECT * FROM instances WHERE instances_id = ?", [a.instanceId])).toEqual(before);
  });

  test("webhooks.php rejects an event signed with an empty key when no webhook secret is set", async ({ request, tenants: { a } }) => {
    dbQuery("REPLACE INTO config (config_key, config_value) VALUES ('STRIPE_KEY', 'sk_test_e2e')");
    dbQuery("DELETE FROM config WHERE config_key = 'STRIPE_WEBHOOK_SECRET'");
    try {
      const before = dbQuery("SELECT * FROM instances WHERE instances_id = ?", [a.instanceId]);
      const payload = JSON.stringify({
        id: "evt_forged", object: "event", type: "customer.subscription.updated",
        data: { object: { id: "sub_forged", object: "subscription", status: "canceled", customer: "cus_forged", metadata: { instance_id: String(a.instanceId) }, items: { data: [] } } },
      });
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = createHmac("sha256", "").update(`${timestamp}.${payload}`).digest("hex");
      const response = await request.post("/api/instances/billing/webhooks.php", {
        headers: { "Stripe-Signature": `t=${timestamp},v1=${signature}`, "Content-Type": "application/json" },
        data: payload,
      });
      expect(response.status()).toBe(400);
      expect(dbQuery("SELECT * FROM instances WHERE instances_id = ?", [a.instanceId])).toEqual(before);
    } finally {
      dbQuery("DELETE FROM config WHERE config_key = 'STRIPE_KEY'");
    }
  });

  test("webhooks.php accepts a subscription with no instance_id, made by the new version of AdamRMS, and changes nothing", async ({ request }) => {
    dbQuery("REPLACE INTO config (config_key, config_value) VALUES ('STRIPE_KEY', 'sk_test_e2e')");
    dbQuery("REPLACE INTO config (config_key, config_value) VALUES ('STRIPE_WEBHOOK_SECRET', 'whsec_e2e')");
    try {
      const before = dbQuery("SELECT * FROM instances");
      const payload = JSON.stringify({
        id: "evt_new_version", object: "event", type: "customer.subscription.created",
        data: { object: { id: "sub_new_version", object: "subscription", status: "active", customer: "cus_new_version", metadata: { organisationUuid: "a-new-version-organisation" }, items: { data: [] } } },
      });
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = createHmac("sha256", "whsec_e2e").update(`${timestamp}.${payload}`).digest("hex");
      const response = await request.post("/api/instances/billing/webhooks.php", {
        headers: { "Stripe-Signature": `t=${timestamp},v1=${signature}`, "Content-Type": "application/json" },
        data: payload,
      });
      expect(response.status()).toBe(200);
      // PHP's built-in server answers 200 even after an uncaught exception, so check nothing was printed either
      expect(await response.text()).toBe("");
      expect(dbQuery("SELECT * FROM instances")).toEqual(before);
    } finally {
      dbQuery("DELETE FROM config WHERE config_key IN ('STRIPE_KEY', 'STRIPE_WEBHOOK_SECRET')");
    }
  });
});
