const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const {
  SNAPSHOT_TTL_MS,
  createTemporarySnapshot,
  sanitizeTemporaryProfile
} = require("../services/temporaryProfileSnapshot");

const extensionSource = fs.readFileSync(path.join(__dirname, "..", "extension", "content.js"), "utf8");
const temporarySyncStart = extensionSource.indexOf("async function startTemporarySync()");
const autoSyncStart = extensionSource.indexOf("async function startAutoSyncFromDiscordLink()", temporarySyncStart);
const temporarySync = extensionSource.slice(temporarySyncStart, autoSyncStart);

test("temporary snapshot only keeps bounded public rank fields and expires after one day", () => {
  const now = Date.parse("2026-12-29T12:00:00.000Z");
  const result = createTemporarySnapshot("Public.Player", {
    ubisoftName: "Public.Player",
    rank: {
      currentRank: "Gold III",
      currentRp: 3210,
      seasonKd: 1.2,
      seasonWinRate: 55,
      rawText: "private page capture"
    },
    discordId: "must-not-be-stored",
    raw: { overview: { rawText: "must-not-be-stored" } },
    metadata: { trackerUrl: "https://example.test/private" }
  }, now);

  assert.ok(result);
  assert.equal(result.username, "public.player");
  assert.equal(result.expiresAt, new Date(now + SNAPSHOT_TTL_MS).toISOString());
  assert.deepEqual(result.profile, {
    ubisoftName: "Public.Player",
    rank: { currentRank: "Gold III", currentRp: 3210, seasonKd: 1.2, seasonWinRate: 55 },
    metadata: { source: "temporary-companion", capturedAt: new Date(now).toISOString() }
  });
  assert.equal("raw" in result.profile, false);
  assert.equal("discordId" in result.profile, false);
});

test("temporary snapshot rejects mismatched names, malformed IDs and empty stats", () => {
  const profile = { ubisoftName: "PublicPlayer", rank: { currentRp: 1000 } };
  assert.equal(sanitizeTemporaryProfile("DifferentPlayer", profile), null);
  assert.equal(sanitizeTemporaryProfile("../private", profile), null);
  assert.equal(sanitizeTemporaryProfile("PublicPlayer", { ubisoftName: "PublicPlayer", rank: {} }), null);
  assert.equal(sanitizeTemporaryProfile("__proto__", profile), null);
});

test("temporary Companion capture sends parsed public stats, not raw Tracker page content", () => {
  assert.ok(temporarySyncStart >= 0 && autoSyncStart > temporarySyncStart);
  assert.match(temporarySync, /rank:parseTrackerOverview\(captured\.rawText\)/);
  assert.doesNotMatch(temporarySync, /raw\s*:/);
  assert.doesNotMatch(temporarySync, /trackerUrl\s*:/);
});
