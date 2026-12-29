const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "extension/manifest.json"), "utf8"));

function loadPopup(permissionRequest = () => Promise.resolve(true), fetchImpl = fetch) {
  const elements = new Map();
  const document = {
    addEventListener() {},
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, { value: "", textContent: "", onclick: null });
      return elements.get(id);
    }
  };
  const context = {
    URL,
    document,
    chrome: { permissions: { request: permissionRequest } },
    setTimeout,
    clearTimeout,
    fetch: fetchImpl
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, "extension/popup.js"), "utf8"), context);
  return context;
}

test("manifest requires only Tracker access and leaves API hosts optional", () => {
  assert.deepEqual(manifest.host_permissions, ["https://r6.tracker.network/*"]);
  assert.ok(manifest.optional_host_permissions.includes("https://*/*"));
  assert.ok(manifest.optional_host_permissions.includes("http://localhost/*"));
  assert.ok(!manifest.host_permissions.some((origin) => origin === "https://*/*" || origin === "http://*/*"));
  assert.ok(!manifest.host_permissions.some((origin) => origin.includes("87.99.138.202")));
});

test("API permission request is scoped to the configured HTTPS host", async () => {
  const requested = [];
  const popup = loadPopup((options) => {
    requested.push(options);
    return Promise.resolve(true);
  });

  assert.equal(await popup.requestApiHostPermission("https://api.example.test:8443/base"), true);
  assert.deepEqual(JSON.parse(JSON.stringify(requested)), [{ origins: ["https://api.example.test/*"] }]);
});

test("local HTTP is limited to localhost and insecure remote APIs are rejected", () => {
  const popup = loadPopup();

  assert.equal(popup.getApiHostPermissionPattern("http://localhost:3007"), "http://localhost/*");
  assert.throws(() => popup.getApiHostPermissionPattern("http://87.99.138.202:3007"), /HTTPS/);
  assert.throws(() => popup.getApiHostPermissionPattern("file:///tmp/api"), /HTTPS/);
  assert.throws(() => popup.getApiHostPermissionPattern("https://user:secret@api.example.test"), /credenciales/);
});

test("API key requests refuse redirects", async () => {
  const calls = [];
  const popup = loadPopup(undefined, async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ ok: true }) };
  });

  await popup.postJson("https://api.example.test/api/snapshot", "test-key", { value: 1 });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.redirect, "error");
  assert.equal(calls[0].options.headers["x-api-key"], "test-key");
});
