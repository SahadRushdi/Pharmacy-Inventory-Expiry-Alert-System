import { randomBytes } from "node:crypto";
import * as argon2 from "../src/utils/password.js";
import { z } from "zod";
import { loadEnv } from "../src/config/env.js";
import { createPool } from "../src/config/database.js";
import { roles } from "../src/utils/validation.js";
const env = loadEnv(),
  pool = createPool(env);
try {
  const email = z.email().parse(process.env.ACCOUNT_EMAIL?.toLowerCase()),
    action = process.argv[2];
  if (action === "deactivate") {
    const db = await pool.getConnection();
    try {
      await db.beginTransaction();
      const [result] = await db.execute(
        "UPDATE users SET active=0 WHERE email=?",
        [email],
      );
      if (!result.affectedRows) throw new Error("Account not found");
      await db.execute(
        "UPDATE sessions s JOIN users u ON u.id=s.user_id SET s.revoked_at=UTC_TIMESTAMP(3) WHERE u.email=?",
        [email],
      );
      await db.commit();
      console.log("Account deactivated; sessions revoked");
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  } else if (action === "create") {
    const role = z.enum(roles).parse(process.env.ACCOUNT_ROLE);
    const generated = !process.env.ACCOUNT_PASSWORD;
    const password = z
      .string()
      .min(12)
      .max(256)
      .parse(
        process.env.ACCOUNT_PASSWORD ?? randomBytes(20).toString("base64url"),
      );
    const hash = await argon2.hash(password);
    await pool.execute(
      "INSERT INTO users (email,password_hash,role) VALUES (?,?,?)",
      [email, hash, role],
    );
    console.log(`Created ${role}: ${email}`);
    if (generated) console.log(`Generated password (shown once): ${password}`);
  } else throw new Error("Use create or deactivate");
} catch (error) {
  console.error(
    error.code === "ER_DUP_ENTRY"
      ? "Account already exists; no password was changed"
      : error instanceof z.ZodError
        ? "Set valid ACCOUNT_EMAIL, ACCOUNT_ROLE, and an optional ACCOUNT_PASSWORD of 12–256 characters"
        : error.message,
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
