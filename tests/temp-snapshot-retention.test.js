const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { createTemporarySnapshot } = require("../services/temporaryProfileSnapshot");
const { pruneExpiredTempSnapshots } = require("../services/tempSnapshotRetention");

function snapshot(username, expiresAt) {
  const now = Date.parse("2026-12-29T10:00:00.000Z");
  return {
    ...createTemporarySnapshot(username, { ubisoftName: username, rank: { currentRp: 900 } }, now),
    expiresAt
  };
}

test("keeps only snapshots whose expiry is strictly after now", () => {
  const result = pruneExpiredTempSnapshots({
    future: snapshot("future", "2026-12-29T10:00:01.000Z"),
    atDeadline: snapshot("atDeadline", "2026-12-29T10:00:00.000Z"),
    expired: snapshot("expired", "2026-12-29T09:59:59.000Z")
  }, Date.parse("2026-12-29T10:00:00.000Z"));

  assert.deepEqual(Object.keys(result.snapshots), ["future"]);
  assert.equal(result.removedCount, 2);
  assert.equal(result.sanitizedCount, 0);
});

test("drops snapshots without a valid expiry and does not mutate the input", () => {
  const input = {
    missing: { profile: { rank: { currentRp: 1 } } },
    invalid: { expiresAt: "not-a-date", profile: { ubisoftName: "invalid", rank: { currentRp: 2 } } },
    future: snapshot("future", "2026-12-29T10:00:01.000Z")
  };
  const before = JSON.parse(JSON.stringify(input));
  const result = pruneExpiredTempSnapshots(input, Date.parse("2026-12-29T10:00:00.000Z"));

  assert.deepEqual(result.snapshots, { future: input.future });
  assert.equal(result.removedCount, 2);
  assert.equal(result.sanitizedCount, 0);
  assert.deepEqual(input, before);
});

test("scrubs legacy raw page captures while retaining only bounded public fields", () => {
  const legacy = snapshot("legacy", "2026-12-29T10:00:01.000Z");
  legacy.profile.raw = { overview: { rawText: "legacy capture" } };
  legacy.profile.discordId = "private-id";
  legacy.profile.rank.extra = "not public";
  const result = pruneExpiredTempSnapshots({ legacy }, Date.parse("2026-12-29T10:00:00.000Z"));

  assert.equal(result.removedCount, 0);
  assert.equal(result.sanitizedCount, 1);
  assert.deepEqual(result.snapshots.legacy.profile, {
    ubisoftName: "legacy",
    rank: { currentRp: 900 },
    metadata: { source: "temporary-companion", capturedAt: "2026-12-29T10:00:00.000Z" }
  });
});

test("drops unsafe prototype keys and preserves valid reserved property names safely", () => {
  const constructorSnapshot = snapshot("constructor", "2026-12-29T10:00:01.000Z");
  const input = JSON.parse('{"__proto__":{"expiresAt":"2026-12-29T10:00:01.000Z","username":"__proto__","profile":{"ubisoftName":"__proto__","rank":{"currentRp":100}}}}');
  Object.defineProperty(input, "constructor", { value: constructorSnapshot, enumerable: true, configurable: true, writable: true });
  const result = pruneExpiredTempSnapshots(input, Date.parse("2026-12-29T10:00:00.000Z"));

  assert.equal(Object.prototype.hasOwnProperty.call(result.snapshots, "__proto__"), false);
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
  const pruneFileStart = source.indexOf("function pruneTempSnapshotsFile(");
  const cleanupFunction = source.slice(cleanupStart, start);
  assert.ok(cleanupStart >= 0 && cleanupStart < start);
  const serverStart = source.slice(start, postStart);
  const postRoute = source.slice(postStart, getStart);
  const lookupRoute = source.slice(getStart, publicStart);
  const pruneFileFunction = source.slice(pruneFileStart, cleanupStart);
  assert.match(serverStart, /startTempSnapshotCleanup\(\)/);
  assert.match(cleanupFunction, /setInterval\(/);
  assert.match(postRoute, /requireApiKey/);
  assert.match(postRoute, /createTemporarySnapshot/);
  assert.match(postRoute, /pruneExpiredTempSnapshots/);
  assert.match(lookupRoute, /sanitizeTemporaryProfile/);
  assert.match(lookupRoute, /isPublicProfileMembership/);
  assert.match(pruneFileFunction, /sanitizedCount/);
});
