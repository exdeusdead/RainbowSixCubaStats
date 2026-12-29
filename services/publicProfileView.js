function getPublicProfileView(profile) {
  if (!profile || typeof profile !== "object") return null;

  return {
    discordTag: profile.discordTag || null,
    providers: {
      discord: {
        username: profile.providers?.discord?.username || null
      }
    },
    ubisoftName: profile.ubisoftName || null,
    role: profile.role || "N/A",
    region: profile.region || "N/A",
    rank: profile.rank || {},
    recentForm: profile.recentForm || null,
    topOperators: Array.isArray(profile.topOperators) ? profile.topOperators : [],
    bestOperators: Array.isArray(profile.bestOperators) ? profile.bestOperators : [],
    bestMaps: Array.isArray(profile.bestMaps) ? profile.bestMaps : [],
    worstMaps: Array.isArray(profile.worstMaps) ? profile.worstMaps : [],
    metadata: {
      lastSyncedAt: profile.metadata?.lastSyncedAt || null
    }
  };
}

module.exports = { getPublicProfileView };
