const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { pruneExpiredTempSnapshots } = require("../services/tempSnapshotRetention");

test("keeps only snapshots whose expiry is strictly after now", () => {
  const result = pruneExpiredTempSnapshots({
    future: { expiresAt: "2026-12-29T10:00:01.000Z", profile: { rank: 1 } },
    atDeadline: { expiresAt: "2026-12-29T10:00:00.000Z", profile: { rank: 2 } },
    expired: { expiresAt: "2026-12-29T09:59:59.000Z", profile: { rank: 3 } }
  }, Date.parse("2026-12-29T10:00:00.000Z"));

  assert.deepEqual(Object.keys(result.snapshots), ["future"]);
  assert.equal(result.removedCount, 2);
});

test("drops snapshots without a valid expiry and does not mutate the input", () => {
  const input = {
    missing: { profile: { rank: 1 } },
    invalid: { expiresAt: "not-a-date", profile: { rank: 2 } },
    future: { expiresAt: "2026-12-29T10:00:01.000Z", profile: { rank: 3 } }
  };
  const before = JSON.parse(JSON.stringify(input));
  const result = pruneExpiredTempSnapshots(input, Date.parse("2026-12-29T10:00:00.000Z"));

  assert.deepEqual(result.snapshots, { future: input.future });
  assert.equal(result.removedCount, 2);
  assert.deepEqual(input, before);
});

test("preserves unusual username keys without prototype mutation", () => {
  const input = JSON.parse('{"__proto__":{"expiresAt":"2026-12-29T10:00:01.000Z"},"constructor":{"expiresAt":"2026-12-29T10:00:01.000Z"}}');
  const result = pruneExpiredTempSnapshots(input, Date.parse("2026-12-29T10:00:00.000Z"));

  assert.equal(Object.prototype.hasOwnProperty.call(result.snapshots, "__proto__"), true);
  assert.equal(Object.prototype.hasOwnProperty.call(result.snapshots, "constructor"), true);
});

test("startup, interval, POST, and GET paths invoke file cleanup", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "stats.js"), "utf8");
  const start = source.indexOf("function startApiServer()");
  const postStart = source.indexOf('app.post("/api/temp/snapshot"');
  const getStart = source.indexOf('app.get("/api/temp/player/:name"');
  const publicStart = source.indexOf('app.get("/api/public/player/:name"', getStart);
  assert.ok(start >= 0 && postStart > start && getStart > postStart && publicStart > getStart);

  const cleanupStart = source.indexOf("function startTempSnapshotCleanup()");
  const cleanupFunction = source.slice(cleanupStart, start);
  assert.ok(cleanupStart >= 0 && cleanupStart < start);
  const serverStart = source.slice(start, postStart);
  const postRoute = source.slice(postStart, getStart);
  const lookupRoute = source.slice(getStart, publicStart);
  assert.match(serverStart, /startTempSnapshotCleanup\(\)/);
  assert.match(cleanupFunction, /setInterval\(/);
  assert.doesNotMatch(postRoute, /TEMP_SNAPSHOTS_FILE|saveJson\(/);
  assert.doesNotMatch(lookupRoute, /TEMP_SNAPSHOTS_FILE|temp\.profile/);
  assert.match(postRoute, /TEMPORARY_PROFILE_COLLECTION_DISABLED/);
  assert.match(lookupRoute, /TEMPORARY_PROFILE_LOOKUP_DISABLED/);
});
