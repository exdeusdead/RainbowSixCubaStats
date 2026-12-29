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
  assert.ok(route.indexOf('error: "PLAYER_NOT_PUBLIC"') < route.indexOf("getProfileView(existing)"));
});
