import jwt from "jsonwebtoken";

export function createAccessToken(userId, secret, expiresIn = "7d") {
  return jwt.sign(
    { sub: String(userId), adultProfessionalAttested: true },
    secret,
    {
      expiresIn,
      issuer: "studyprep-api",
      audience: "studyprep-client",
    },
  );
}

export function verifyAccessToken(token, secret) {
  const decoded = jwt.verify(token, secret, {
    issuer: "studyprep-api",
    audience: "studyprep-client",
  });
  if (typeof decoded.sub !== "string") throw new Error("Invalid access token");
  return {
    userId: decoded.sub,
    adultProfessionalAttested: decoded.adultProfessionalAttested === true,
  };
}

export function requireAuth(secret) {
  return (request, response, next) => {
    const header = request.get("authorization") || "";
    const match = /^Bearer ([A-Za-z0-9._~-]+)$/.exec(header);
    if (!match) {
      return response.status(401).json({
        error: {
          code: "AUTH_REQUIRED",
          message: "Sign in to use cloud materials.",
        },
      });
    }
    try {
      request.auth = verifyAccessToken(match[1], secret);
      return next();
    } catch {
      return response.status(401).json({
        error: {
          code: "INVALID_SESSION",
          message: "Your session is invalid or expired. Sign in again.",
        },
      });
    }
  };
}
