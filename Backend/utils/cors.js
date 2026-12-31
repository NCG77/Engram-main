const DEV_LOCALHOST_ORIGINS = [
  "http://localhost:5173",
  "http://localhost:3000",
];

function normalizeOrigin(origin) {
  return String(origin || "")
    .trim()
    .replace(/\/+$/, "");
}

function parseOriginList(rawValue) {
  return String(rawValue || "")
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean);
}

function buildAllowedOrigins(env = process.env) {
  const configuredOrigins = [
    ...parseOriginList(env.FRONTEND_URL),
    ...parseOriginList(env.ALLOWED_ORIGINS),
  ];

  const origins =
    env.NODE_ENV === "production"
      ? configuredOrigins
      : [...configuredOrigins, ...DEV_LOCALHOST_ORIGINS];

  return [...new Set(origins)];
}

function createCorsOptions(env = process.env) {
  const allowedOrigins = buildAllowedOrigins(env);

  return {
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  };
}

module.exports = {
  DEV_LOCALHOST_ORIGINS,
  normalizeOrigin,
  parseOriginList,
  buildAllowedOrigins,
  createCorsOptions,
};
