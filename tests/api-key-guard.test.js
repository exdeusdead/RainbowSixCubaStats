const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createApiKeyGuard } = require("../services/apiKeyGuard");

function invoke(guard, request = {}) {
  const result = { status: null, body: null, next: false };
  const response = {
    status(code) {
      result.status = code;
      return this;
    },
    json(body) {
      result.body = body;
      return this;
    }
  };

  guard(request, response, () => {
    result.next = true;
  });
  return result;
}

test("missing server key fails closed without running the route", () => {
  const result = invoke(createApiKeyGuard(""), { headers: {} });
  assert.equal(result.status, 503);
  assert.equal(result.body.error, "API key authentication is not configured");
  assert.equal(result.next, false);
});

test("missing or incorrect header is unauthorized", () => {
  const guard = createApiKeyGuard("configured-secret");
  for (const headers of [{}, { "x-api-key": "wrong-secret" }]) {
    const result = invoke(guard, { headers });
    assert.equal(result.status, 401);
    assert.equal(result.next, false);
  }
});

test("only the configured x-api-key header authorizes the route", () => {
  const guard = createApiKeyGuard("configured-secret");
  const bodyOnly = invoke(guard, { headers: {}, body: { apiKey: "configured-secret" } });
  assert.equal(bodyOnly.status, 401);
  assert.equal(bodyOnly.next, false);

  const queryOnly = invoke(guard, { headers: {}, query: { apiKey: "configured-secret" } });
  assert.equal(queryOnly.status, 401);
  assert.equal(queryOnly.next, false);

  const authorized = invoke(guard, { headers: { "x-api-key": " configured-secret " } });
  assert.equal(authorized.status, null);
  assert.equal(authorized.next, true);
});

test("tracker query parameters cannot redirect automatic sync to another API host", () => {
  const contentScript = fs.readFileSync(path.join(__dirname, "../extension/content.js"), "utf8");
  const popupScript = fs.readFileSync(path.join(__dirname, "../extension/popup.js"), "utf8");
  assert.match(contentScript, /https:\/\/r6cuba-api\.coregamingcorporation\.com/);
  assert.doesNotMatch(contentScript, /getQueryParam\(["']apiUrl["']\)/);
  assert.match(popupScript, /https:\/\/r6cuba-api\.coregamingcorporation\.com/);
});
