function pruneExpiredTempSnapshots(snapshotMap, nowMs = Date.now()) {
  const source = snapshotMap && typeof snapshotMap === "object" && !Array.isArray(snapshotMap)
    ? snapshotMap
    : {};
  const retained = [];

  for (const [username, snapshot] of Object.entries(source)) {
    const expiresAt = typeof snapshot?.expiresAt === "string"
      ? Date.parse(snapshot.expiresAt)
      : NaN;
    if (Number.isFinite(expiresAt) && expiresAt > nowMs) {
      retained.push([username, snapshot]);
    }
  }

  return {
    snapshots: Object.fromEntries(retained),
    removedCount: Object.keys(source).length - retained.length
  };
}

module.exports = { pruneExpiredTempSnapshots };
