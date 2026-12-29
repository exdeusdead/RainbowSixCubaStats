const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { clearTemporarySnapshots } = require("../services/tempSnapshotRetention");

test("clears every legacy snapshot and does not mutate the input", () => {
  const input = {
    future: { expiresAt: "2099-12-29T10:00:01.000Z", profile: { raw: "legacy" } },
    expired: { expiresAt: "2020-01-01T00:00:00.000Z", profile: { rank: {} } }
  };
  const before = JSON.parse(JSON.stringify(input));
  const result = clearTemporarySnapshots(input);

  assert.deepEqual(result.snapshots, {});
  assert.equal(result.removedCount, 2);
  assert.deepEqual(input, before);
});

test("startup, interval, POST, and GET paths invoke file cleanup", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "stats.js"), "utf8");
  const start = source.indexOf("function startApiServer()");
  const postStart = source.indexOf('app.post("/api/temp/snapshot"');
  const getStart = source.indexOf('app.get("/api/temp/player/:name"');
  const publicStart = source.indexOf('app.get("/api/public/player/:name"', getStart);
  assert.ok(start >= 0 && postStart > start && getStart > postStart && publicStart > getStart);

  const cleanupStart = source.indexOf("function startTempSnapshotCleanup()");
  const clearFileStart = source.indexOf("function clearTempSnapshotsFile(");
  const cleanupFunction = source.slice(cleanupStart, start);
  assert.ok(cleanupStart >= 0 && cleanupStart < start);
  const serverStart = source.slice(start, postStart);
  const postRoute = source.slice(postStart, getStart);
  const lookupRoute = source.slice(getStart, publicStart);
  const clearFileFunction = source.slice(clearFileStart, cleanupStart);
  assert.match(serverStart, /startTempSnapshotCleanup\(\)/);
  assert.match(cleanupFunction, /setInterval\(/);
  assert.match(postRoute, /requireApiKey/);
  assert.match(postRoute, /TEMPORARY_PROFILE_COLLECTION_DISABLED/);
  assert.match(lookupRoute, /TEMPORARY_PROFILE_LOOKUP_DISABLED/);
  assert.match(lookupRoute, /isPublicProfileMembership/);
  assert.match(clearFileFunction, /clearTemporarySnapshots/);
});
