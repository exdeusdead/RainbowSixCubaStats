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
  assert.match(route, /sanitizeTemporaryProfile\(temporary\.username, temporary\.profile\)/);
});
const snapshotStart = source.indexOf('app.post("/api/temp/snapshot"');
const lookupStart = source.indexOf('app.get("/api/temp/player/:name"');
const publicStart = source.indexOf('app.get("/api/public/player/:name"', lookupStart);
const snapshotRoute = source.slice(snapshotStart, lookupStart);
const lookupRoute = source.slice(lookupStart, publicStart);

test("temporary snapshot collection requires the API key and stores only sanitized data", () => {
  assert.ok(snapshotStart >= 0 && lookupStart > snapshotStart);
  assert.match(snapshotRoute, /app\.post\("\/api\/temp\/snapshot", requireApiKey/);
  assert.match(snapshotRoute, /createTemporarySnapshot\(req\.body\?\.username, req\.body\?\.profile\)/);
  assert.match(snapshotRoute, /pruneExpiredTempSnapshots\(current\)/);
  assert.match(snapshotRoute, /saveJson\(TEMP_SNAPSHOTS_FILE, retained\)/);
});

test("temporary lookup returns validated snapshots and hides missing/private players", () => {
  assert.ok(lookupStart >= 0 && publicStart > lookupStart);
  assert.match(lookupRoute, /isPublicProfileMembership\(membership\)/);
  assert.match(lookupRoute, /pruneExpiredTempSnapshots\(loadJson\(TEMP_SNAPSHOTS_FILE\)\)/);
  assert.match(lookupRoute, /sanitizeTemporaryProfile\(temporary\.username, temporary\.profile\)/);
  assert.match(lookupRoute, /temporary:\s*true/);
  assert.match(lookupRoute, /status\(404\)/);
});
