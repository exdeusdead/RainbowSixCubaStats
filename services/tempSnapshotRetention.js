function clearTemporarySnapshots(snapshotMap) {
  const source = snapshotMap && typeof snapshotMap === "object" && !Array.isArray(snapshotMap)
    ? snapshotMap
    : {};
  return {
    snapshots: {},
    removedCount: Object.keys(source).length
  };
}

module.exports = { clearTemporarySnapshots };
