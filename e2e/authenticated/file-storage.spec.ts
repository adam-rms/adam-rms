import { execFileSync } from "child_process";
import { createHash, createHmac } from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import type { APIRequestContext } from "@playwright/test";
import { test, expect, dbQuery, seedTenants, succeeded, Session } from "../tenants";
import { blockOtherSites } from "../offline";
import { login } from "../fixtures";
import { APP_ENV, BASE_URL, PHP_BINARY } from "../env";

/**
 * The Local file storage driver (src/common/libs/FileStorage/FileStorage.php): files are uploaded through the
 * server (api/s3files/appUploader.php), kept in a folder (FILES_LOCAL_PATH), and served by api/file/local.php from
 * signed links that bCMS::s3URL hands out. No S3 is configured in the tests, so this is the only driver whose files
 * can actually be uploaded and read back.
 */

/** A 1x1 PNG */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");
/** Seeded by e2e/setup/seed.php */
const JWT_KEY = "e2eTestJwtKey000".repeat(4);
const CONFIG_KEYS = ["FILES_ENABLED", "FILES_STORAGE_DRIVER", "FILES_LOCAL_PATH"];

let folder: string;

test.beforeAll(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "adamrms-e2e-files-"));
  const values = { FILES_ENABLED: "Enabled", FILES_STORAGE_DRIVER: "Local", FILES_LOCAL_PATH: folder };
  for (const [key, value] of Object.entries(values)) dbQuery("REPLACE INTO config (config_key, config_value) VALUES (?, ?)", [key, value]);
});

test.afterAll(() => {
  dbQuery(`DELETE FROM config WHERE config_key IN (${CONFIG_KEYS.map(() => "?").join(",")})`, CONFIG_KEYS);
  dbQuery("UPDATE users SET users_thumbnail = NULL WHERE users_thumbnail IN (SELECT s3files_id FROM s3files WHERE s3files_storage = 'Local')");
  dbQuery("UPDATE instances SET instances_logo = NULL WHERE instances_logo IN (SELECT s3files_id FROM s3files WHERE s3files_storage = 'Local')");
  dbQuery("DELETE FROM s3files WHERE s3files_storage = 'Local'");
  fs.rmSync(folder, { recursive: true, force: true });
});

type Upload = { name: string; mimeType: string; buffer: Buffer };
async function upload(session: Session, fields: Record<string, string | number>, file: Upload = { name: "Rider.png", mimeType: "image/png", buffer: PNG }) {
  const multipart: Record<string, string | Upload> = { file };
  for (const [key, value] of Object.entries(fields)) multipart[key] = String(value);
  const response = await session.request.post("/api/s3files/appUploader.php", { multipart, headers: session.headers });
  const body = await response.text();
  let json: any;
  try {
    json = JSON.parse(body);
  } catch {
    // die("404") and friends return plain text
  }
  return { status: response.status(), body, json };
}

type FileRow = { s3files_id: number; s3files_path: string; s3files_filename: string; s3files_extension: string; s3files_storage: string; s3files_meta_size: number; s3files_name: string; s3files_original_name: string; instances_id: number };
function fileRow(id: number) {
  return dbQuery<FileRow>("SELECT * FROM s3files WHERE s3files_id = ?", [id])[0];
}
const onDisk = (file: FileRow) => path.join(folder, file.s3files_path, `${file.s3files_filename}.${file.s3files_extension}`);

/** A link to the file as api/file/local.php would accept it, signed the way LocalFileStorage::signature does */
function signedLink(id: number, expires: number, download = 0) {
  const key = createHash("sha256").update(`AdamRMS local file storage|${JWT_KEY}`).digest("hex");
  const signature = createHmac("sha256", key).update(`${id}|${expires}|${download}`).digest("hex");
  return `/api/file/local.php?f=${id}&expires=${expires}&d=${download}&signature=${signature}`;
}

async function linkFor(session: Session, id: number, extra: Record<string, string | number> = {}) {
  const response = await session.api("/api/file/index.php", { f: id, ...extra });
  expect(succeeded(response), response.body.slice(0, 500)).toBe(true);
  return response.json.response.url as string;
}

async function anonymously<T>(playwright: { request: { newContext: (options: { baseURL: string }) => Promise<APIRequestContext> } }, run: (request: APIRequestContext) => Promise<T>) {
  const request = await playwright.request.newContext({ baseURL: BASE_URL });
  try {
    return await run(request);
  } finally {
    await request.dispose();
  }
}

test.describe("Local file storage", () => {
  test("an upload is stored in the folder and served from a signed link", async ({ playwright, asA, tenants: { a } }) => {
    const uploaded = await upload(asA, { typeid: 3, subtype: a.assetTypeId, filename: "Rider.png", typename: "ASSET-TYPE-FILE", public: 0 });
    expect(succeeded(uploaded), uploaded.body.slice(0, 500)).toBe(true);
    const file = fileRow(uploaded.json.response.id);
    expect(file).toMatchObject({
      s3files_storage: "Local", s3files_path: "uploads/ASSET-TYPE-FILE", s3files_extension: "png", s3files_meta_size: PNG.length,
      s3files_name: "Rider", s3files_original_name: "Rider.png", instances_id: a.instanceId,
    });
    expect(fs.readFileSync(onDisk(file)).equals(PNG)).toBe(true);

    const link = await linkFor(asA, file.s3files_id);
    expect(link.startsWith(`${BASE_URL}/api/file/local.php?`)).toBe(true);
    await anonymously(playwright, async (request) => {
      const response = await request.get(link);
      expect(response.status()).toBe(200);
      expect((await response.body()).equals(PNG)).toBe(true);
      expect(response.headers()).toMatchObject({
        "content-type": "image/png",
        "content-disposition": 'inline; filename="Rider.png"',
        "x-content-type-options": "nosniff",
      });

      // d forces a download
      const download = await request.get(await linkFor(asA, file.s3files_id, { d: 1 }));
      expect(download.headers()["content-disposition"]).toBe('attachment; filename="Rider.png"');

      // A byte range, which browsers ask for to play audio and video
      const range = await request.get(link, { headers: { Range: "bytes=0-9" } });
      expect(range.status()).toBe(206);
      expect(range.headers()["content-range"]).toBe(`bytes 0-9/${PNG.length}`);
      expect((await range.body()).equals(PNG.subarray(0, 10))).toBe(true);
      const unsatisfiable = await request.get(link, { headers: { Range: `bytes=${PNG.length}-` } });
      expect(unsatisfiable.status()).toBe(416);
    });

    // r redirects to the link, as the s3URL Twig filter uses for <img> tags
    const redirect = await asA.request.get(`/api/file/index.php?r&f=${file.s3files_id}`, { maxRedirects: 0 });
    expect(redirect.headers()["location"]).toContain("/api/file/local.php?");
  });

  test("links can't be forged, altered or used after they expire or the file is deleted", async ({ playwright, asA, tenants: { a } }) => {
    const uploaded = await upload(asA, { typeid: 3, subtype: a.assetTypeId, filename: "Secret.png", typename: "ASSET-TYPE-FILE", public: 0 });
    expect(succeeded(uploaded), uploaded.body.slice(0, 500)).toBe(true);
    const id = uploaded.json.response.id as number;
    const link = await linkFor(asA, id);
    const params = new URL(link).searchParams;
    const expires = Number(params.get("expires"));
    expect(expires).toBeGreaterThan(Date.now() / 1000);

    await anonymously(playwright, async (request) => {
      expect((await request.get(link)).status()).toBe(200);
      // The link's own expiry and signature, but another file
      expect((await request.get(link.replace(`f=${id}`, `f=${a.fileId}`))).status()).toBe(403);
      // A longer life than it was signed for
      expect((await request.get(link.replace(`expires=${expires}`, `expires=${expires + 3600}`))).status()).toBe(403);
      // A download it wasn't signed for
      expect((await request.get(link.replace("d=0", "d=1"))).status()).toBe(403);
      expect((await request.get(`/api/file/local.php?f=${id}&expires=${expires}&d=0&signature=${"0".repeat(64)}`)).status()).toBe(403);
      expect((await request.get(`/api/file/local.php?f=${id}`)).status()).toBe(404);
      // Correctly signed, but expired
      expect((await request.get(signedLink(id, Math.floor(Date.now() / 1000) - 60))).status()).toBe(403);
      // Correctly signed, but for a file that isn't stored locally (the seeded file is an S3 row)
      expect((await request.get(signedLink(a.fileId, Math.floor(Date.now() / 1000) + 60))).status()).toBe(404);

      const deleted = await asA.api("/api/file/delete.php", { s3files_id: id });
      expect(succeeded(deleted), deleted.body.slice(0, 500)).toBe(true);
      expect((await request.get(link)).status()).toBe(404);
    });
  });

  test("uploads can't go to another business's records or outside the folder", async ({ asA, tenants: { a, b } }) => {
    const before = dbQuery("SELECT s3files_id FROM s3files WHERE s3files_storage = 'Local'").length;
    const other = await upload(asA, { typeid: 3, subtype: b.assetTypeId, filename: "Rider.png", typename: "ASSET-TYPE-FILE", public: 0 });
    expect(succeeded(other), other.body.slice(0, 500)).toBe(false);
    expect(dbQuery("SELECT s3files_id FROM s3files WHERE s3files_storage = 'Local'")).toHaveLength(before);

    // The folder and name it's kept under are made by the server, whatever the request says
    const steered = await upload(
      asA,
      { typeid: 3, subtype: a.assetTypeId, filename: "../../evil.php", typename: "../../../outside" },
      { name: "../../evil.php", mimeType: "text/plain", buffer: Buffer.from("<?php echo 'ran';") },
    );
    expect(succeeded(steered), steered.body.slice(0, 500)).toBe(true);
    const file = fileRow(steered.json.response.id);
    expect(file.s3files_path).toBe("uploads/outside");
    expect(file.s3files_filename).toMatch(/^\d+-\d+$/);
    expect(path.resolve(onDisk(file)).startsWith(folder + path.sep)).toBe(true);
    expect(fs.existsSync(onDisk(file))).toBe(true);

    // It's handed back as a download, never run or shown as a page
    const served = await asA.request.get(await linkFor(asA, file.s3files_id));
    expect(served.status()).toBe(200);
    expect(await served.text()).toBe("<?php echo 'ran';");
    expect(served.headers()["content-type"]).toBe("application/octet-stream");
    expect(served.headers()["content-disposition"]).toMatch(/^attachment;/);
  });

  test("HTML and SVG files can't run scripts on AdamRMS's domain", async ({ asA, tenants: { a } }) => {
    for (const [name, mimeType, disposition] of [["page.html", "text/html", "attachment"], ["drawing.svg", "image/svg+xml", "inline"]]) {
      const uploaded = await upload(asA, { typeid: 3, subtype: a.assetTypeId, filename: name, typename: "ASSET-TYPE-FILE" }, { name, mimeType, buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>") });
      expect(succeeded(uploaded), uploaded.body.slice(0, 500)).toBe(true);
      const served = await asA.request.get(await linkFor(asA, uploaded.json.response.id));
      expect(served.headers()["content-type"]).toContain(mimeType); // PHP adds a charset to text types
      expect(served.headers()["content-disposition"]).toMatch(new RegExp(`^${disposition};`));
      expect(served.headers()["content-security-policy"]).toContain("sandbox");
      expect(served.headers()["content-security-policy"]).toContain("default-src 'none'");
    }
  });

  test("uploads straight to S3 are refused while the Local driver is in use", async ({ asA, tenants: { a } }) => {
    for (const endpoint of ["/api/s3files/uploadSuccess.php", "/api/s3files/generateSignatureUppy.php"]) {
      const response = await asA.api(endpoint, { name: "uploads/e2e/e2e-local.pdf", filename: "uploads/e2e/e2e-local.pdf", contentType: "application/pdf", size: 1, typeid: 3, subtype: a.assetTypeId, originalName: "e2e.pdf", public: 0 });
      expect(succeeded(response), `${endpoint}\n${response.body.slice(0, 300)}`).toBe(false);
      expect(response.body).not.toContain("amazonaws");
    }
    expect(dbQuery("SELECT s3files_id FROM s3files WHERE s3files_filename = 'e2e-local'")).toHaveLength(0);
  });

  test("the browser uploader sends files through the server", async ({ page, tenants }) => {
    const { a } = tenants;
    await blockOtherSites(page.context());
    await login(page, a.users.full.email, tenants.password);
    try {
      await page.goto("/user.php", { waitUntil: "domcontentloaded" });
      await page.getByRole("link", { name: "Profile Picture" }).click();
      await page.locator("#profilepicture .uppy-Dashboard-input").first().setInputFiles({ name: "Me.png", mimeType: "image/png", buffer: PNG });
      const uploaded = page.waitForResponse((response) => response.url().includes("/api/s3files/appUploader.php"));
      await page.locator("#profilepicture .uppy-StatusBar-actionBtn--upload").click();
      expect(await (await uploaded).json()).toMatchObject({ result: true });
      // The thumbnail is saved and the page reloads, showing it from local storage
      await expect.poll(() => dbQuery<{ users_thumbnail: number | null }>("SELECT users_thumbnail FROM users WHERE users_userid = ?", [a.users.full.id])[0].users_thumbnail).not.toBeNull();
      const [{ users_thumbnail: thumbnail }] = dbQuery<{ users_thumbnail: number }>("SELECT users_thumbnail FROM users WHERE users_userid = ?", [a.users.full.id]);
      expect(fileRow(thumbnail)).toMatchObject({ s3files_storage: "Local", s3files_meta_type: 9, s3files_original_name: "Me.png" });
      await page.goto("/user.php", { waitUntil: "load" });
      await page.getByRole("link", { name: "Profile Picture" }).click();
      const image = page.locator(`img[src*="f=${thumbnail}"]`).first();
      await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth)).toBe(1);
    } finally {
      dbQuery("UPDATE users SET users_thumbnail = NULL WHERE users_userid = ?", [a.users.full.id]);
    }
  });

  test("generated PDFs read the business's logo from the folder", async ({ asA, tenants: { a } }) => {
    const uploaded = await upload(asA, { typeid: 5, subtype: a.instanceId, filename: "Logo.png", typename: "INSTANCE-THUMBNAIL", public: 1 });
    expect(succeeded(uploaded), uploaded.body.slice(0, 500)).toBe(true);
    dbQuery("UPDATE instances SET instances_logo = ? WHERE instances_id = ?", [uploaded.json.response.id, a.instanceId]);
    try {
      const page = await asA.page(`/project/projectInvoice.php?id=${a.projectId}&instancelogo=1`);
      const image = page.body.match(/image: "([^"]*)"/)?.[1];
      expect(image, page.body.slice(0, 500)).toBeDefined();
      expect(JSON.parse(`"${image}"`)).toBe(`data: image/png;base64,${PNG.toString("base64")}`);
    } finally {
      dbQuery("UPDATE instances SET instances_logo = NULL WHERE instances_id = ?", [a.instanceId]);
    }
  });

  test("a driver setting that isn't spelt exactly is still used everywhere", async ({ asA, tenants: { a } }) => {
    // Values from environment variables aren't validated, so "local" must mean Local to the uploader, the page and the endpoints alike
    dbQuery("REPLACE INTO config (config_key, config_value) VALUES ('FILES_STORAGE_DRIVER', 'local')");
    try {
      const uploaded = await upload(asA, { typeid: 3, subtype: a.assetTypeId, filename: "Rider.png", typename: "ASSET-TYPE-FILE" });
      expect(succeeded(uploaded), uploaded.body.slice(0, 500)).toBe(true);
      expect(fileRow(uploaded.json.response.id).s3files_storage).toBe("Local");
      const profile = await asA.page("/user.php");
      expect(profile.body).toContain("Uppy.XHRUpload");
      expect(profile.body).not.toContain("Uppy.AwsS3");
    } finally {
      dbQuery("REPLACE INTO config (config_key, config_value) VALUES ('FILES_STORAGE_DRIVER', 'Local')");
    }
  });

  test("a file is only public when the upload says so", async ({ asA, tenants: { a } }) => {
    for (const [value, expected] of [["false", 0], ["0", 0], ["", 0], ["true", 1], ["1", 1]] as const) {
      const uploaded = await upload(asA, { typeid: 3, subtype: a.assetTypeId, filename: "Rider.png", typename: "ASSET-TYPE-FILE", public: value });
      expect(succeeded(uploaded), uploaded.body.slice(0, 500)).toBe(true);
      expect(dbQuery<{ s3files_meta_public: number }>("SELECT s3files_meta_public FROM s3files WHERE s3files_id = ?", [uploaded.json.response.id])[0].s3files_meta_public, `public=${value}`).toBe(expected);
    }
  });

  test("a storage folder that isn't an absolute path is refused", async ({ asA, tenants: { a } }) => {
    // One from an environment variable isn't validated, and a relative one would mean a different folder to each script
    dbQuery("REPLACE INTO config (config_key, config_value) VALUES ('FILES_LOCAL_PATH', 'relative-e2e-storage')");
    try {
      const uploaded = await upload(asA, { typeid: 3, subtype: a.assetTypeId, filename: "Rider.png", typename: "ASSET-TYPE-FILE" });
      expect(succeeded(uploaded), uploaded.body.slice(0, 500)).toBe(false);
      expect(uploaded.json?.error?.message).toBe("Could not store the file");
      expect(fs.existsSync(path.resolve(__dirname, "../../src/api/s3files/relative-e2e-storage"))).toBe(false);
    } finally {
      dbQuery("REPLACE INTO config (config_key, config_value) VALUES ('FILES_LOCAL_PATH', ?)", [folder]);
    }
  });

  test("the storage folder setting accepts absolute paths only", () => {
    const verify = (value: string) => JSON.parse(execFileSync(PHP_BINARY, ["-r", `require "src/common/libs/Config/configStructureArray.php"; echo json_encode($configStructureArray["FILES_LOCAL_PATH"]["form"]["verifyMatch"]($argv[1], []));`, value], { cwd: path.resolve(__dirname, "../.."), encoding: "utf8" }));
    expect(verify(folder + "/")).toEqual({ valid: true, value: folder, error: "" });
    expect(verify("relative-e2e-storage")).toMatchObject({ valid: false, error: "The folder must be an absolute path" });
  });

  test("a file too large for PHP to accept says so", async ({ asA, tenants: { a } }) => {
    // Over post_max_size (8M by default, 64M in the Docker image) PHP drops the whole request body, fields and all
    const uploaded = await upload(asA, { typeid: 3, subtype: a.assetTypeId, filename: "Big.bin", typename: "ASSET-TYPE-FILE" }, { name: "Big.bin", mimeType: "application/octet-stream", buffer: Buffer.alloc(9 * 1024 * 1024) });
    expect(uploaded.json?.result, uploaded.body.slice(0, 500)).toBe(false);
    expect(uploaded.json.error.message).toBe("The file is too large to upload");
  });

  test("files are cached only briefly, however long the link lasts", async ({ asA, tenants: { a } }) => {
    const uploaded = await upload(asA, { typeid: 3, subtype: a.assetTypeId, filename: "Rider.png", typename: "ASSET-TYPE-FILE" });
    expect(succeeded(uploaded), uploaded.body.slice(0, 500)).toBe(true);
    const served = await asA.request.get(await linkFor(asA, uploaded.json.response.id, { e: "+1 day" }));
    expect(served.status()).toBe(200);
    const maxAge = Number(served.headers()["cache-control"].match(/max-age=(\d+)/)?.[1]);
    expect(maxAge).toBeLessThanOrEqual(300);
  });

  test("bin/file-storage.php reports, checks and purges locally stored files", async ({ asA, tenants: { a } }) => {
    const cli = (...args: string[]) => {
      try {
        return { status: 0, output: execFileSync(PHP_BINARY, ["bin/file-storage.php", ...args], { cwd: path.resolve(__dirname, "../.."), env: { ...process.env, ...APP_ENV }, encoding: "utf8" }) };
      } catch (error: any) {
        return { status: error.status as number, output: `${error.stdout}${error.stderr}` };
      }
    };
    const uploaded = await upload(asA, { typeid: 3, subtype: a.assetTypeId, filename: "Old.png", typename: "ASSET-TYPE-FILE" });
    expect(succeeded(uploaded), uploaded.body.slice(0, 500)).toBe(true);
    const file = fileRow(uploaded.json.response.id);

    const status = cli("status");
    expect(status.status, status.output).toBe(0);
    expect(status.output).toContain("New uploads go to:     Local");
    expect(status.output).toContain(`${folder} (writable)`);
    expect(status.output).toMatch(/Local: [1-9]\d* files/);

    expect(cli("verify", "--driver=Local")).toMatchObject({ status: 0 });
    fs.renameSync(onDisk(file), `${onDisk(file)}.moved`);
    const missing = cli("verify", "--driver=Local");
    expect(missing.status, missing.output).toBe(1);
    expect(missing.output).toContain(`Missing: file ${file.s3files_id} (Local: ${file.s3files_path}/${file.s3files_filename}.png)`);
    fs.renameSync(`${onDisk(file)}.moved`, onDisk(file));

    // S3 files are listed for a move without contacting S3
    const dryRun = cli("migrate", "--to=Local", "--dry-run");
    expect(dryRun.status, dryRun.output).toBe(0);
    expect(dryRun.output).toContain(`Would move file ${a.fileId}: e2e/e2e-tenant-a-file.pdf`);
    expect(fileRow(a.fileId).s3files_storage).toBe("S3");

    // Deleted 40 days ago: removed by a 30 day purge, but not a 60 day one, and not by a dry run
    dbQuery("UPDATE s3files SET s3files_meta_deleteOn = NOW() - INTERVAL 40 DAY WHERE s3files_id = ?", [file.s3files_id]);
    expect(cli("purge", "--days=60").output).not.toContain(`file ${file.s3files_id}:`);
    expect(cli("purge", "--dry-run").output).toContain(`Would remove file ${file.s3files_id}:`);
    expect(fs.existsSync(onDisk(file))).toBe(true);
    const purge = cli("purge");
    expect(purge.status, purge.output).toBe(0);
    expect(purge.output).toContain(`Removed file ${file.s3files_id}:`);
    expect(fs.existsSync(onDisk(file))).toBe(false);
    expect(dbQuery("SELECT s3files_meta_physicallyStored FROM s3files WHERE s3files_id = ?", [file.s3files_id])).toEqual([{ s3files_meta_physicallyStored: 0 }]);

    expect(cli("migrate").status).toBe(2);
    expect(cli("migrate", "--to=FTP").status).toBe(2);
  });
});

test.afterAll(() => seedTenants());
