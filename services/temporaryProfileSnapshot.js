const SNAPSHOT_TTL_MS = 24 * 60 * 60 * 1000;
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,19}$/i;

const NUMERIC_LIMITS = {
  currentRp: 100000,
  lifetimeLevel: 100000,
  lifetimeRankedMatches: 10000000,
  lifetimeRankedWinRate: 100,
  lifetimeRankedKd: 100,
  lifetimeOverallWinRate: 100,
  lifetimeOverallKd: 100,
  lifetimeOverallHeadshotRate: 100,
  seasonRankedMatches: 10000000,
  seasonKd: 100,
  seasonWinRate: 100
};

function sanitizeTemporaryProfile(usernameValue, profile) {
  const username = String(usernameValue || "").trim();
  if (!USERNAME_PATTERN.test(username) || !profile || typeof profile !== "object" || Array.isArray(profile)) {
    return null;
  }

  const ubisoftName = String(profile.ubisoftName || "").trim();
  if (!USERNAME_PATTERN.test(ubisoftName) || ubisoftName.toLowerCase() !== username.toLowerCase()) {
    return null;
  }

  const sourceRank = profile.rank && typeof profile.rank === "object" && !Array.isArray(profile.rank)
    ? profile.rank
    : {};
  const rank = {};

  if (typeof sourceRank.currentRank === "string") {
    const currentRank = sourceRank.currentRank.trim();
    if (currentRank.length > 0 && currentRank.length <= 40 && /^[\p{L}\p{N} .'-]+$/u.test(currentRank)) {
      rank.currentRank = currentRank;
    }
  }

  for (const [field, maximum] of Object.entries(NUMERIC_LIMITS)) {
    const value = sourceRank[field];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= maximum) {
      rank[field] = value;
    }
  }

  if (Object.keys(rank).length === 0) return null;

  return { ubisoftName, rank };
}

function createTemporarySnapshot(username, profile, nowMs = Date.now()) {
  const cleanProfile = sanitizeTemporaryProfile(username, profile);
  if (!cleanProfile || !Number.isFinite(nowMs)) return null;

  const createdAt = new Date(nowMs).toISOString();
  return {
    username: cleanProfile.ubisoftName.toLowerCase(),
    profile: {
      ...cleanProfile,
      metadata: {
        source: "temporary-companion",
        capturedAt: createdAt
      }
    },
    temporary: true,
    createdAt,
    expiresAt: new Date(nowMs + SNAPSHOT_TTL_MS).toISOString()
  };
}

module.exports = {
  SNAPSHOT_TTL_MS,
  createTemporarySnapshot,
  sanitizeTemporaryProfile
};
