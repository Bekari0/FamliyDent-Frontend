import { Router } from "express";
import { z } from "zod";
import type { Models } from "../../models/index.js";
import type { AppConfig } from "../../config/env.js";
import type { AuthService, AuthIdentity } from "./service.js";
import { persistentLimiter } from "../../middleware/rate-limit.js";
const loginInput = z.object({
  email: z.string().trim().email().max(200).toLowerCase(),
  password: z.string().min(1).max(200),
}).strict();

export function authRoutes(
  models: Models,
  config: AppConfig,
  auth: AuthService,
) {
  const router = Router();
  const limit = persistentLimiter(
    models,
    config.SESSION_SECRET,
    "auth",
    15,
    15 * 60_000,
  );
  router.post("/login", limit, async (request, response) => {
    const input = loginInput.parse(request.body);
    const user = await auth.authenticate(input.email, input.password);
    const csrfToken = await auth.createSession(
      user._id,
      response,
      response.locals.auth ? request.cookies?.[auth.cookieName] : undefined,
      user.sessionVersion,
    );
    response.json({
      ok: true,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
      },
      csrfToken,
    });
  });
  router.get("/me", (_request, response) => {
    const identity = response.locals.auth as AuthIdentity | undefined;
    response.set("Cache-Control", "no-store");
    response.json(
      identity
        ? {
            user: {
              id: identity.userId,
              name: identity.name,
              email: identity.email,
              role: identity.role,
            },
            csrfToken: identity.csrfToken,
          }
        : { user: null, csrfToken: null },
    );
  });
  router.post("/logout", auth.requireUser, async (request, response) => {
    await auth.logout(request, response);
    response.json({ ok: true });
  });
  router.post("/logout-all", auth.requireUser, async (_request, response) => {
    await auth.revokeAllSessions(response.locals.auth.userId);
    auth.clearSessionCookie(response);
    response.json({ ok: true });
  });
  router.post(
    "/password",
    auth.requireUser,
    limit,
    async (request, response) => {
      const input = z
        .object({
          currentPassword: z.string().min(1).max(200),
          newPassword: z.string().min(12).max(200),
        })
        .strict()
        .parse(request.body);
      const version = await auth.changePassword(
        response.locals.auth.userId,
        input.currentPassword,
        input.newPassword,
      );
      const csrfToken = await auth.createSession(
        response.locals.auth.userId,
        response,
        undefined,
        version,
      );
      response.json({ ok: true, csrfToken });
    },
  );
  return router;
}
