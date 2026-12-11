import { test, expect, dbQuery, mentions } from "../tenants";

test("404.php shows the not found page", async ({ asA }) => {
  expect(mentions(await asA.page("/404.php"), "Oops! Page not found.")).toBe(true);
});

test("api/icons/getIcons.php searches the icon list", async ({ asA }) => {
  const response = await asA.api("/api/icons/getIcons.php", { search: "camera" });
  expect(response.json.result).toBe(true);
  const icons = Object.values(response.json.response) as { code: string }[];
  expect(icons.length).toBeGreaterThan(0);
  expect(icons.length).toBeLessThanOrEqual(20);
  for (const icon of icons) expect(icon.code).toContain("camera");
});

test("api/file/avatarGen.php draws a user's initials on a colour picked from their name", async ({ asA, tenants: { a } }) => {
  const userId = a.users.full.id;
  const [original] = dbQuery<{ users_name1: string; users_name2: string }>("SELECT users_name1, users_name2 FROM users WHERE users_userid = ?", [userId]);
  const avatar = async (name1: string, name2: string) => {
    dbQuery("UPDATE users SET users_name1 = ?, users_name2 = ? WHERE users_userid = ?", [name1, name2, userId]);
    return (await asA.api("/api/file/avatarGen.php", { users_userid: userId }, "GET")).body;
  };
  try {
    // The colours are the ones lasserafn/php-initial-avatar-generator gave these names, so avatars didn't change when it was removed
    expect(await avatar("Ada", "Lovelace")).toBe(
      '<?xml version="1.0" encoding="utf-8"?><svg width="96" height="96" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="0" y="0" width="96" height="96" style="fill: #42f06e" />' +
        '<text x="50%" y="50%" dy=".1em" fill="#000000" font-size="48" text-anchor="middle" dominant-baseline="middle" style="font-family: Arial, Helvetica, sans-serif; line-height: 1">AL</text></svg>',
    );
    const dark = await avatar("Jean-Luc", "Picard");
    expect(dark).toContain('style="fill: #b942f0"');
    expect(dark).toContain('fill="#FFFFFF"');
    expect(dark).toContain(">JP</text>");
    // A single name gives its first two letters, and the initials are escaped
    expect(await avatar("madonna", "")).toContain(">MA</text>");
    expect(await avatar("<b>", "&co")).toContain(">&lt;&amp;</text>");
  } finally {
    dbQuery("UPDATE users SET users_name1 = ?, users_name2 = ? WHERE users_userid = ?", [original.users_name1, original.users_name2, userId]);
  }
});
