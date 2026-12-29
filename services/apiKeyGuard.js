function createApiKeyGuard(configuredKey = "") {
  const expected = String(configuredKey || "").trim();

  return function requireApiKey(req, res, next) {
    if (!expected) {
      return res.status(503).json({
        ok: false,
        error: "API key authentication is not configured"
      });
    }

    const provided = typeof req.headers?.["x-api-key"] === "string"
      ? req.headers["x-api-key"].trim()
      : "";

    if (!provided || provided !== expected) {
      return res.status(401).json({ ok: false, error: "Unauthorized" });
    }

    return next();
  };
}

module.exports = { createApiKeyGuard };
