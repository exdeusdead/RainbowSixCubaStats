const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { isPublicProfileMembership } = require("../services/profileAccess");

const source = fs.readFileSync(path.join(__dirname, "..", "stats.js"), "utf8");
const start = source.indexOf('app.get("/api/temp/player/:name"');
const end = source.indexOf('app.get("/api/public/player/:name"', start);
const route = source.slice(start, end);

test("only active memberships with public stats qualify for stored profile lookup", () => {
  assert.equal(isPublicProfileMembership({ status: "active", stats: { public: true } }), true);
  assert.equal(isPublicProfileMembership({ status: "pending", stats: { public: true } }), false);
  assert.equal(isPublicProfileMembership({ status: "active", stats: { public: false } }), false);
  assert.equal(isPublicProfileMembership(null), false);
});

test("temporary lookup gates stored profiles before returning profile data", () => {
  assert.ok(start >= 0 && end > start, "temporary and public player routes are present");
  assert.match(route, /const memberships = loadJson\(path\.join\(DATA_DIR, "r6_memberships\.json"\)\)/);
  assert.match(route, /isPublicProfileMembership\(membership\)/);
  assert.ok(route.indexOf('error: "PLAYER_NOT_FOUND"') < route.indexOf("getProfileView(existing)"));
  assert.match(route, /getPublicProfileView\(getProfileView\(existing\)\)/);
  assert.doesNotMatch(route, /TEMP_SNAPSHOTS_FILE/);
});
const snapshotStart = source.indexOf('app.post("/api/temp/snapshot"');
const lookupStart = source.indexOf('app.get("/api/temp/player/:name"');
const publicStart = source.indexOf('app.get("/api/public/player/:name"', lookupStart);
const profileApiStart = source.indexOf('app.get("/api/profile/:discordId"', publicStart);
const snapshotRoute = source.slice(snapshotStart, lookupStart);
const lookupRoute = source.slice(lookupStart, publicStart);
const publicPlayerRoute = source.slice(publicStart, profileApiStart);

test("temporary snapshot collection fails closed before writing profile data", () => {
  assert.ok(snapshotStart >= 0 && lookupStart > snapshotStart);
  assert.match(snapshotRoute, /app\.post\("\/api\/temp\/snapshot", requireApiKey/);
  assert.match(snapshotRoute, /status\(410\)/);
  assert.match(snapshotRoute, /TEMPORARY_PROFILE_COLLECTION_DISABLED/);
  assert.doesNotMatch(snapshotRoute, /TEMP_SNAPSHOTS_FILE|saveJson\(/);
});

test("temporary lookup serves only public memberships and never reads snapshot storage", () => {
  assert.ok(lookupStart >= 0 && publicStart > lookupStart);
  assert.match(lookupRoute, /isPublicProfileMembership\(membership\)/);
  assert.match(lookupRoute, /getPublicProfileView\(getProfileView\(existing\)\)/);
  assert.doesNotMatch(lookupRoute, /TEMP_SNAPSHOTS_FILE|temporary:\s*true/);
  assert.match(lookupRoute, /status\(404\)/);
});

test("public player lookup does not accept internal user IDs or reveal private profile existence", () => {
  assert.ok(publicStart >= 0 && profileApiStart > publicStart);
  assert.doesNotMatch(publicPlayerRoute, /String\(p\.userId/);
  assert.match(publicPlayerRoute, /error: "PLAYER_NOT_FOUND"/);
  assert.doesNotMatch(publicPlayerRoute, /status\(403\)/);
  assert.match(publicPlayerRoute, /getPublicProfileView\(getProfileView\(profile\)\)/);
});
