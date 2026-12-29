function isPublicProfileMembership(membership) {
  return Boolean(
    membership &&
    membership.status === "active" &&
    membership.stats?.public === true
  );
}

module.exports = { isPublicProfileMembership };
