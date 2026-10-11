import "dotenv/config";
import { z } from "zod";
const positive = (fallback, max = 100000) =>
  z.coerce.number().int().min(1).max(max).default(fallback);
const bool = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");
export function loadEnv(input = process.env) {
  const schema = z.object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: positive(5000, 65535),
    APP_ORIGIN: z.string().url(),
    DB_HOST: z.string().min(1),
    DB_PORT: positive(3306, 65535),
    DB_NAME: z.string().regex(/^[a-zA-Z0-9_]+$/),
    DB_USER: z
      .string()
      .min(1)
      .refine(
        (v) => v !== "root" && v !== "replace_me",
        "Use a scoped application user",
      ),
    DB_PASSWORD: z.string().min(1),
    DB_POOL_LIMIT: positive(10, 100),
    JWT_SECRET: z
      .string()
      .min(48)
      .refine(
        (v) => !v.includes("replace_"),
        "Generate a random signing secret",
      ),
    JWT_ISSUER: z.string().min(1).default("pharmflow"),
    JWT_AUDIENCE: z.string().min(1).default("pharmflow-web"),
    SESSION_TTL_HOURS: positive(8, 168),
    SESSION_IDLE_MINUTES: positive(30, 1440),
    COOKIE_SECURE: bool,
    PHARMACY_TIMEZONE: z
      .string()
      .default("Asia/Colombo")
      .refine((v) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: v });
          return true;
        } catch {
          return false;
        }
      }),
    CURRENCY: z.literal("LKR").default("LKR"),
    EXPIRY_ALERT_DAYS: positive(90, 3650),
    ALERT_SCAN_INTERVAL_MINUTES: positive(15, 1440),
    SERVE_FRONTEND: bool,
  });
  const result = schema.safeParse(input);
  if (!result.success)
    throw new Error(
      `Invalid configuration: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
    );
  if (
    result.data.NODE_ENV === "production" &&
    (!result.data.COOKIE_SECURE ||
      !result.data.APP_ORIGIN.startsWith("https://"))
  )
    throw new Error(
      "Production requires HTTPS APP_ORIGIN and COOKIE_SECURE=true",
    );
  return result.data;
}
