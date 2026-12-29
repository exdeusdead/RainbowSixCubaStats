const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { getPublicProfileView } = require("../services/publicProfileView");

const source = fs.readFileSync(path.join(__dirname, "..", "stats.js"), "utf8");

test("public profile view keeps fields consumed by the public site and drops account identifiers", () => {
  const view = getPublicProfileView({
    userId: "private-user-id",
    discordId: "private-discord-id",
    providers: {
      discord: { id: "private-provider-id", username: "PublicHandle", email: "private@example.test" },
      ubisoft: { id: "private-ubi-id", username: "PublicUbiName", token: "must-not-escape" }
    },
    discordTag: "PublicHandle",
    ubisoftName: "PublicUbiName",
    rank: { currentRank: "Gold", currentRp: 3100 },
    recentForm: { wins: 8, losses: 2 },
    topOperators: [{ name: "Ace" }],
    bestOperators: [{ name: "Ace" }],
    bestMaps: [{ name: "Bank" }],
    worstMaps: [{ name: "Consulate" }],
    metadata: { lastSyncedAt: "2026-12-29T00:00:00.000Z", snapshotsAvailable: ["overview"] }
  });

  assert.equal(view.discordTag, "PublicHandle");
  assert.equal(view.providers.discord.username, "PublicHandle");
  assert.equal(view.ubisoftName, "PublicUbiName");
  assert.deepEqual(view.rank, { currentRank: "Gold", currentRp: 3100 });
  assert.deepEqual(view.recentForm, { wins: 8, losses: 2 });
  assert.deepEqual(view.metadata, { lastSyncedAt: "2026-12-29T00:00:00.000Z" });
  assert.equal("userId" in view, false);
  assert.equal("discordId" in view, false);
  assert.deepEqual(Object.keys(view.providers.discord), ["username"]);
  assert.equal("ubisoft" in view.providers, false);
  assert.equal("snapshotsAvailable" in view.metadata, false);
});

test("all public profile routes use the allowlisted view", () => {
  const routeStarts = [
    source.indexOf('app.get("/api/public/players"'),
    source.indexOf('app.get("/api/temp/player/:name"'),
    source.indexOf('app.get("/api/public/player/:name"')
  ];

  assert.ok(routeStarts.every(start => start >= 0));
  assert.equal((source.match(/getPublicProfileView\(getProfileView\(/g) || []).length, 3);
});
