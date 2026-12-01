import bcrypt from "bcryptjs";
import { createHmac, randomInt } from "node:crypto";
import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { AiProviderError, generateQuizFromSelectedText } from "./ai.js";
import { createAccessToken, requireAuth } from "./auth.js";
import {
  isPasswordResetEmailConfigured,
  sendPasswordResetCode,
} from "./email.js";
import { Material, User } from "./models.js";
import {
  aiRequestSchema,
  formatZodIssues,
  loginSchema,
  materialSchema,
  passwordResetRequestSchema,
  passwordResetSchema,
  registerSchema,
  renameSchema,
} from "./validation.js";

function responseError(response, status, code, message, details) {
  return response.status(status).json({
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  });
}

function toMaterialJson(document) {
  if (!document) return null;
  const record =
    typeof document.toObject === "function" ? document.toObject() : document;
  return {
    id: String(record.materialId),
    kind: record.kind,
    ...(record.noteType === undefined ? {} : { noteType: record.noteType }),
    title: record.title,
    ...(record.notes === undefined ? {} : { notes: record.notes }),
    ...(record.cards === undefined ? {} : { cards: record.cards }),
    ...(record.questions === undefined ? {} : { questions: record.questions }),
    ...(record.updatedAt
      ? { updatedAt: new Date(record.updatedAt).toISOString() }
      : {}),
  };
}

function isDuplicateKey(error) {
  return error?.code === 11000;
}

const PASSWORD_RESET_CODE_TTL_MS = 15 * 60 * 1000;
const PASSWORD_RESET_RESEND_COOLDOWN_MS = 60 * 1000;

export function parseTrustProxyHops(value) {
  if (
    value === undefined ||
    value === null ||
    value === "" ||
    value === false ||
    (typeof value === "string" && ["false", "off", "0"].includes(value.toLowerCase()))
  ) {
    return false;
  }
  if (
    value === true ||
    (typeof value === "string" && value.trim().toLowerCase() === "true")
  ) {
    throw new Error("TRUST_PROXY must be a hop count, not true.");
  }
  const hops = Number(value);
  if (!Number.isInteger(hops) || hops < 0 || hops > 10) {
    throw new Error("TRUST_PROXY must be a whole number from 0 to 10.");
  }
  return hops || false;
}

function rateLimitHandler(scope, windowMs) {
  return (request, response) => {
    const resetTime = request.rateLimit?.resetTime?.getTime();
    const retryAfterSeconds = Number.isFinite(resetTime)
      ? Math.max(1, Math.ceil((resetTime - Date.now()) / 1000))
      : Math.ceil(windowMs / 1000);
    response.setHeader("Retry-After", String(retryAfterSeconds));
    return responseError(
      response,
      429,
      "RATE_LIMITED",
      `Too many ${scope} requests. Try again in about ${retryAfterSeconds} seconds.`,
    );
  };
}
const PASSWORD_RESET_GENERIC_MESSAGE =
  "If an account exists for that email, a reset code will be sent. Check your inbox and spam folder; the code expires in 15 minutes.";

function hashPasswordResetCode(secret, email, code) {
  return createHmac("sha256", secret)
    .update(JSON.stringify([email, code]))
    .digest("hex");
}

export function createApp({
  jwtSecret = process.env.JWT_SECRET ||
    "local-test-secret-please-change-000000000000",
  jwtTtl = process.env.JWT_TTL || "7d",
  UserModel = User,
  MaterialModel = Material,
  aiGenerator = generateQuizFromSelectedText,
  passwordResetEmailConfigured = isPasswordResetEmailConfigured,
  passwordResetEmailSender = sendPasswordResetCode,
  trustProxy = process.env.TRUST_PROXY,
  clientOrigins = (
    process.env.CLIENT_ORIGINS || "http://localhost:8081,http://127.0.0.1:8081"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  enableRateLimits = true,
} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", parseTrustProxyHops(trustProxy));
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Native clients generally do not send Origin; JWT auth still applies.
        if (
          !origin ||
          clientOrigins.includes("*") ||
          clientOrigins.includes(origin)
        ) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: "512kb", strict: true }));

  const authLimiter = enableRateLimits
    ? rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 8,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        handler: rateLimitHandler("authentication", 15 * 60 * 1000),
      })
    : (_request, _response, next) => next();
  const passwordResetLimiter = enableRateLimits
    ? rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 6,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        handler: rateLimitHandler("password-reset", 15 * 60 * 1000),
      })
    : (_request, _response, next) => next();
  const aiLimiter = enableRateLimits
    ? rateLimit({
        windowMs: 60 * 60 * 1000,
        limit: 5,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        handler: rateLimitHandler("AI", 60 * 60 * 1000),
      })
    : (_request, _response, next) => next();

  app.get("/api/health", (_request, response) => {
    response.json({ status: "ok", service: "studyprep-api" });
  });

  app.post(
    "/api/auth/register",
    authLimiter,
    async (request, response, next) => {
      try {
        const parsed = registerSchema.safeParse(request.body);
        if (!parsed.success) {
          return responseError(
            response,
            400,
            "VALIDATION_ERROR",
            "Check the account fields. An adult professional-use attestation is required for an account.",
            formatZodIssues(parsed.error),
          );
        }
        const email = parsed.data.email.toLowerCase();
        const existing = await UserModel.findOne({ email });
        if (existing) {
          return responseError(
            response,
            409,
            "ACCOUNT_EXISTS",
            "An account with this email already exists. Sign in instead.",
          );
        }
        const passwordHash = await bcrypt.hash(parsed.data.password, 12);
        let user;
        try {
          user = await UserModel.create({
            email,
            passwordHash,
            adultProfessionalAttested: true,
          });
        } catch (error) {
          if (isDuplicateKey(error)) {
            return responseError(
              response,
              409,
              "ACCOUNT_EXISTS",
              "An account with this email already exists. Sign in instead.",
            );
          }
          throw error;
        }
        const userId = String(user._id || user.id);
        const token = createAccessToken(
          userId,
          jwtSecret,
          jwtTtl,
          user.sessionVersion || 0,
        );
        return response.status(201).json({
          token,
          user: {
            id: userId,
            email: user.email,
            adultProfessionalAttested: true,
          },
        });
      } catch (error) {
        return next(error);
      }
    },
  );

  app.post("/api/auth/login", authLimiter, async (request, response, next) => {
    try {
      const parsed = loginSchema.safeParse(request.body);
      if (!parsed.success) {
        return responseError(
          response,
          400,
          "VALIDATION_ERROR",
          "Enter a valid email address and password.",
          formatZodIssues(parsed.error),
        );
      }
      const userQuery = UserModel.findOne({
        email: parsed.data.email.toLowerCase(),
      });
      // Mongoose hides the password hash by default; in-memory route tests return a normal promise.
      const resolvedUser = await (typeof userQuery?.select === "function"
        ? userQuery.select("+passwordHash +sessionVersion")
        : userQuery);
      if (
        !resolvedUser ||
        !resolvedUser.passwordHash ||
        !(await bcrypt.compare(parsed.data.password, resolvedUser.passwordHash))
      ) {
        return responseError(
          response,
          401,
          "INVALID_CREDENTIALS",
          "Email or password is incorrect.",
        );
      }
      if (resolvedUser.adultProfessionalAttested !== true) {
        return responseError(
          response,
          403,
          "ACCOUNT_NOT_ELIGIBLE",
          "This account is not enabled for cloud or AI features.",
        );
      }
      const userId = String(resolvedUser._id || resolvedUser.id);
      const token = createAccessToken(
        userId,
        jwtSecret,
        jwtTtl,
        resolvedUser.sessionVersion || 0,
      );
      return response.json({
        token,
        user: {
          id: userId,
          email: resolvedUser.email,
          adultProfessionalAttested: true,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  app.post(
    "/api/auth/password/forgot",
    passwordResetLimiter,
    async (request, response, next) => {
      const parsed = passwordResetRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return responseError(
          response,
          400,
          "VALIDATION_ERROR",
          "Enter a valid email address.",
          formatZodIssues(parsed.error),
        );
      }
      if (!passwordResetEmailConfigured()) {
        return responseError(
          response,
          503,
          "PASSWORD_RESET_UNAVAILABLE",
          "Email password reset is not configured on this server. Contact the project administrator.",
        );
      }

      const email = parsed.data.email.toLowerCase();
      const now = new Date();
      try {
        const userQuery = UserModel.findOne({ email });
        const resetUser = await (typeof userQuery?.select === "function"
          ? userQuery.select("+passwordResetSentAt")
          : userQuery);
        const previousSentAt = resetUser?.passwordResetSentAt
          ? new Date(resetUser.passwordResetSentAt).getTime()
          : 0;
        const canSend =
          resetUser &&
          (!previousSentAt ||
            now.getTime() - previousSentAt >= PASSWORD_RESET_RESEND_COOLDOWN_MS);

        if (canSend) {
          const code = randomInt(100_000_000_000, 1_000_000_000_000).toString();
          const codeHash = hashPasswordResetCode(jwtSecret, email, code);
          const resetFields = {
            passwordResetCodeHash: codeHash,
            passwordResetExpiresAt: new Date(
              now.getTime() + PASSWORD_RESET_CODE_TTL_MS,
            ),
            passwordResetSentAt: now,
          };
          if (typeof resetUser.save === "function") {
            Object.assign(resetUser, resetFields);
            await resetUser.save();
          } else {
            await UserModel.findOneAndUpdate(
              { email },
              { $set: resetFields },
              { new: true },
            );
          }

          // Send asynchronously so SMTP latency does not reveal whether an address exists.
          // There is no durable mail queue in this prototype; monitor the redacted failure log.
          void Promise.resolve()
            .then(() => passwordResetEmailSender({ to: email, code }))
            .catch(() => {
              console.error(
                "[studyprep-api] Password reset email delivery failed; details redacted.",
              );
            });
        }

        return response.status(202).json({
          message: PASSWORD_RESET_GENERIC_MESSAGE,
        });
      } catch (error) {
        return next(error);
      }
    },
  );

  app.post(
    "/api/auth/password/reset",
    passwordResetLimiter,
    async (request, response, next) => {
      const parsed = passwordResetSchema.safeParse(request.body);
      if (!parsed.success) {
        return responseError(
          response,
          400,
          "VALIDATION_ERROR",
          "Check the reset code and new password. Use a 12-digit code and a 12–128 character password.",
          formatZodIssues(parsed.error),
        );
      }

      const email = parsed.data.email.toLowerCase();
      const codeHash = hashPasswordResetCode(
        jwtSecret,
        email,
        parsed.data.code,
      );
      try {
        const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
        const updatedUser = await UserModel.findOneAndUpdate(
          {
            email,
            passwordResetCodeHash: codeHash,
            passwordResetExpiresAt: { $gt: new Date() },
          },
          {
            $set: { passwordHash },
            $inc: { sessionVersion: 1 },
            $unset: {
              passwordResetCodeHash: 1,
              passwordResetExpiresAt: 1,
              passwordResetSentAt: 1,
            },
          },
          { new: true, runValidators: true },
        );
        if (!updatedUser) {
          return responseError(
            response,
            400,
            "INVALID_RESET_CODE",
            "That reset code is invalid or expired. Request a new code and try again.",
          );
        }
        return response.json({
          message: "Password reset complete. Sign in with your new password.",
        });
      } catch (error) {
        return next(error);
      }
    },
  );

  const authenticate = requireAuth(jwtSecret, UserModel);

  app.get("/api/auth/me", authenticate, (request, response) => {
    response.json({
      user: {
        id: request.auth.userId,
        adultProfessionalAttested: request.auth.adultProfessionalAttested,
      },
    });
  });

  app.get("/api/materials", authenticate, async (request, response, next) => {
    try {
      const documents = await MaterialModel.find({
        ownerId: request.auth.userId,
      });
      const materials = Array.from(documents, toMaterialJson).sort(
        (left, right) =>
          (right.updatedAt || "").localeCompare(left.updatedAt || ""),
      );
      return response.json(materials);
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/materials", authenticate, async (request, response, next) => {
    try {
      const parsed = materialSchema.safeParse(request.body);
      if (!parsed.success) {
        return responseError(
          response,
          400,
          "VALIDATION_ERROR",
          "The material did not pass validation.",
          formatZodIssues(parsed.error),
        );
      }
      const record = {
        ownerId: request.auth.userId,
        materialId: parsed.data.id,
        ...parsed.data,
      };
      try {
        const created = await MaterialModel.create(record);
        return response.status(201).json(toMaterialJson(created));
      } catch (error) {
        if (isDuplicateKey(error)) {
          return responseError(
            response,
            409,
            "MATERIAL_EXISTS",
            "A material with this ID already exists in your account.",
          );
        }
        throw error;
      }
    } catch (error) {
      return next(error);
    }
  });

  app.get(
    "/api/materials/:id",
    authenticate,
    async (request, response, next) => {
      try {
        const record = await MaterialModel.findOne({
          ownerId: request.auth.userId,
          materialId: request.params.id,
        });
        if (!record)
          return responseError(
            response,
            404,
            "NOT_FOUND",
            "Material not found.",
          );
        return response.json(toMaterialJson(record));
      } catch (error) {
        return next(error);
      }
    },
  );

  app.put(
    "/api/materials/:id",
    authenticate,
    async (request, response, next) => {
      try {
        const parsed = materialSchema.safeParse(request.body);
        if (!parsed.success || parsed.data?.id !== request.params.id) {
          return responseError(
            response,
            400,
            "VALIDATION_ERROR",
            "The material ID and fields must be valid and match the URL.",
            parsed.success ? undefined : formatZodIssues(parsed.error),
          );
        }
        const fields = { ...parsed.data, materialId: parsed.data.id };
        delete fields.id;
        try {
          const saved = await MaterialModel.findOneAndUpdate(
            { ownerId: request.auth.userId, materialId: request.params.id },
            { $set: fields },
            {
              upsert: true,
              new: true,
              runValidators: true,
              setDefaultsOnInsert: true,
            },
          );
          return response.json(toMaterialJson(saved));
        } catch (error) {
          if (isDuplicateKey(error)) {
            return responseError(
              response,
              409,
              "MATERIAL_EXISTS",
              "A material with this ID already exists.",
            );
          }
          throw error;
        }
      } catch (error) {
        return next(error);
      }
    },
  );

  app.patch(
    "/api/materials/:id",
    authenticate,
    async (request, response, next) => {
      try {
        const parsed = renameSchema.safeParse(request.body);
        if (!parsed.success) {
          return responseError(
            response,
            400,
            "VALIDATION_ERROR",
            "Enter a valid material title.",
            formatZodIssues(parsed.error),
          );
        }
        const updated = await MaterialModel.findOneAndUpdate(
          { ownerId: request.auth.userId, materialId: request.params.id },
          { $set: { title: parsed.data.title } },
          { new: true, runValidators: true },
        );
        if (!updated)
          return responseError(
            response,
            404,
            "NOT_FOUND",
            "Material not found.",
          );
        return response.json(toMaterialJson(updated));
      } catch (error) {
        return next(error);
      }
    },
  );

  app.delete(
    "/api/materials/:id",
    authenticate,
    async (request, response, next) => {
      try {
        const removed = await MaterialModel.findOneAndDelete({
          ownerId: request.auth.userId,
          materialId: request.params.id,
        });
        if (!removed)
          return responseError(
            response,
            404,
            "NOT_FOUND",
            "Material not found.",
          );
        return response.status(204).end();
      } catch (error) {
        return next(error);
      }
    },
  );

  app.post(
    "/api/ai/quiz",
    authenticate,
    aiLimiter,
    async (request, response, next) => {
      if (request.auth.adultProfessionalAttested !== true) {
        return responseError(
          response,
          403,
          "AI_AGE_OR_USE_RESTRICTED",
          "Gemini generation is available only to accounts attesting they are at least 18 and using it for professional or business learning.",
        );
      }
      const parsed = aiRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return responseError(
          response,
          400,
          "VALIDATION_ERROR",
          "Only an explicitly selected text passage (80–8,000 characters) and per-request free-tier consent are accepted. Images, PDFs, and other fields are not accepted.",
          formatZodIssues(parsed.error),
        );
      }
      try {
        const quiz = await aiGenerator(parsed.data.selectedText);
        return response.json({
          quiz,
          provider: "Google Gemini API",
          model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
          inputPolicy: "only-selected-text",
        });
      } catch (error) {
        if (error instanceof AiProviderError) {
          return responseError(
            response,
            error.status,
            error.code,
            error.message,
          );
        }
        return next(error);
      }
    },
  );

  app.use((_request, response) => {
    responseError(response, 404, "NOT_FOUND", "API route not found.");
  });

  app.use((error, _request, response, _next) => {
    if (
      error instanceof SyntaxError &&
      Object.prototype.hasOwnProperty.call(error, "body")
    ) {
      return responseError(
        response,
        400,
        "INVALID_JSON",
        "Request body must be valid JSON.",
      );
    }
    if (error?.type === "entity.too.large") {
      return responseError(
        response,
        413,
        "REQUEST_TOO_LARGE",
        "Request is too large. Submit only a short selected text passage.",
      );
    }
    // Deliberately log no request body, note text, credentials, or provider response.
    console.error(
      `[studyprep-api] ${error?.name || "Error"} on request; details redacted.`,
    );
    return responseError(
      response,
      500,
      "INTERNAL_ERROR",
      "The server could not complete the request. Your local materials remain available.",
    );
  });

  return app;
}
