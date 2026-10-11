import { randomUUID, randomBytes, timingSafeEqual } from "node:crypto";
import * as argon2 from "../../utils/password.js";
import jwt from "jsonwebtoken";
import { fail } from "../../utils/domain.js";
export const cookieName = "pharmflow_session";
export const cookieOptions = (env) => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: "strict",
  path: "/",
});
const safeUser = (row) => ({
  id: String(row.user_id ?? row.id),
  email: row.email,
  role: row.role,
});
export function authService(pool, env) {
  const dummyHash = argon2.hash(randomBytes(32));
  return {
    async login(input, res) {
      const [rows] = await pool.execute(
        "SELECT id,email,role,password_hash,active FROM users WHERE email=?",
        [input.email],
      );
      const user = rows[0];
      const correct = await argon2.verify(
        user?.password_hash ?? (await dummyHash),
        input.password,
      );
      if (!user || !correct || !user.active)
        fail(401, "INVALID_CREDENTIALS", "Invalid email or password");
      const sessionId = randomUUID(),
        csrfToken = randomBytes(32).toString("hex"),
        now = new Date(),
        expires = new Date(now.getTime() + env.SESSION_TTL_HOURS * 3600000);
      await pool.execute(
        "INSERT INTO sessions (id,user_id,csrf_token,expires_at,last_activity_at) VALUES (?,?,?,?,?)",
        [sessionId, user.id, csrfToken, expires, now],
      );
      const token = jwt.sign({}, env.JWT_SECRET, {
        algorithm: "HS256",
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
        subject: String(user.id),
        jwtid: sessionId,
        expiresIn: env.SESSION_TTL_HOURS * 3600,
      });
      res.cookie(cookieName, token, {
        ...cookieOptions(env),
        maxAge: env.SESSION_TTL_HOURS * 3600000,
      });
      return { user: safeUser(user), csrfToken };
    },
    async authenticate(req, _res, next) {
      const token = req.cookies[cookieName];
      if (!token) fail(401, "UNAUTHENTICATED", "Please sign in");
      let claims;
      try {
        claims = jwt.verify(token, env.JWT_SECRET, {
          algorithms: ["HS256"],
          issuer: env.JWT_ISSUER,
          audience: env.JWT_AUDIENCE,
        });
      } catch {
        fail(
          401,
          "SESSION_EXPIRED",
          "Your session has expired. Please sign in again.",
        );
      }
      if (typeof claims.jti !== "string" || typeof claims.sub !== "string")
        fail(401, "UNAUTHENTICATED", "Invalid session");
      const [rows] = await pool.execute(
        "SELECT s.*,u.email,u.role,u.active FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.user_id=?",
        [claims.jti, claims.sub],
      );
      const session = rows[0],
        now = Date.now();
      if (
        !session ||
        !session.active ||
        session.revoked_at ||
        new Date(session.expires_at).getTime() <= now ||
        new Date(session.last_activity_at).getTime() +
          env.SESSION_IDLE_MINUTES * 60000 <=
          now
      )
        fail(
          401,
          "SESSION_EXPIRED",
          "Your session has expired. Please sign in again.",
        );
      req.user = safeUser(session);
      req.session = session;
      next();
    },
    csrf(req, _res, next) {
      const actual = req.get("X-CSRF-Token") ?? "",
        expected = req.session.csrf_token;
      if (
        !/^[a-f0-9]{64}$/.test(actual) ||
        !timingSafeEqual(Buffer.from(actual), Buffer.from(expected))
      )
        fail(403, "INVALID_CSRF", "Refresh the page and try again");
      next();
    },
    async logout(req, res) {
      await pool.execute(
        "UPDATE sessions SET revoked_at=UTC_TIMESTAMP(3) WHERE id=?",
        [req.session.id],
      );
      res.clearCookie(cookieName, cookieOptions(env));
    },
    async activity(req) {
      await pool.execute(
        "UPDATE sessions SET last_activity_at=UTC_TIMESTAMP(3) WHERE id=? AND revoked_at IS NULL",
        [req.session.id],
      );
    },
  };
}
export const permit =
  (...roles) =>
  (req, _res, next) => {
    if (!roles.includes(req.user.role))
      fail(403, "FORBIDDEN", "Your role cannot perform this action");
    next();
  };
