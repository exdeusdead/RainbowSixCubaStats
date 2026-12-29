import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../stats.js", import.meta.url), "utf8");
const start = source.indexOf('app.get("/api/temp/player/:name"');
const end = source.indexOf('app.get("/api/public/player/:name"', start);
const route = source.slice(start, end);

test("temporary lookup does not expose a stored profile without public membership", () => {
  assert.ok(start >= 0 && end > start, "temporary and public player routes are present");
  assert.match(route, /const memberships = loadJson\(path\.join\(DATA_DIR, "r6_memberships\.json"\)\)/);
  assert.match(route, /membership\.status !== "active"/);
  assert.match(route, /!membership\.stats\?\.public/);
  assert.ok(route.indexOf('error: "PLAYER_NOT_PUBLIC"') < route.indexOf("getProfileView(existing)"));
});
