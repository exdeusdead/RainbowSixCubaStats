const { SNAPSHOT_TTL_MS, sanitizeTemporaryProfile } = require("./temporaryProfileSnapshot");

function pruneExpiredTempSnapshots(snapshotMap, nowMs = Date.now()) {
  const source = snapshotMap && typeof snapshotMap === "object" && !Array.isArray(snapshotMap)
    ? snapshotMap
    : {};
  const retained = [];
  let sanitizedCount = 0;
  let removedCount = 0;

  for (const [username, snapshot] of Object.entries(source)) {
    const expiresAt = typeof snapshot?.expiresAt === "string"
      ? Date.parse(snapshot.expiresAt)
      : NaN;
    if (!Number.isFinite(expiresAt) || expiresAt <= nowMs) {
      removedCount++;
      continue;
    }

    const profile = sanitizeTemporaryProfile(snapshot?.username || username, snapshot?.profile);
    if (!profile) {
      removedCount++;
      continue;
    }

    const createdAtMs = Date.parse(snapshot?.createdAt);
    const createdAt = Number.isFinite(createdAtMs)
      ? new Date(createdAtMs).toISOString()
      : new Date(expiresAt - SNAPSHOT_TTL_MS).toISOString();
    const sanitized = {
      username: profile.ubisoftName.toLowerCase(),
      profile: {
        ...profile,
        metadata: { source: "temporary-companion", capturedAt: createdAt }
      },
      temporary: true,
      createdAt,
      expiresAt: new Date(expiresAt).toISOString()
    };
    const key = sanitized.username;
    if (key !== username || JSON.stringify(sanitized) !== JSON.stringify(snapshot)) sanitizedCount++;
    retained.push([key, sanitized]);
  }

  return {
    snapshots: Object.fromEntries(retained),
    removedCount,
    sanitizedCount
  };
}

module.exports = { pruneExpiredTempSnapshots };
