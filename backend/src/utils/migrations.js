import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const directory = new URL("../../database/migrations/", import.meta.url);
export async function migrationFiles() {
  const names = (await readdir(directory))
    .filter((n) => n.endsWith(".sql"))
    .sort();
  return Promise.all(
    names.map(async (name) => {
      const sql = await readFile(new URL(name, directory), "utf8");
      return {
        name,
        sql,
        checksum: createHash("sha256").update(sql).digest("hex"),
      };
    }),
  );
}
export async function checkMigrations(pool) {
  const files = await migrationFiles();
  const [rows] = await pool.query(
    "SELECT name,checksum FROM schema_migrations",
  );
  if (
    rows.length !== files.length ||
    files.some(
      (f) => !rows.find((r) => r.name === f.name && r.checksum === f.checksum),
    )
  )
    throw new Error("Database migrations are pending or checksums differ");
}
export async function migrate(pool) {
  const db = await pool.getConnection();
  let locked = false;
  try {
    const [lock] = await db.query(
      "SELECT GET_LOCK(CONCAT(DATABASE(),':migrate'),10) AS acquired",
    );
    if (!lock[0].acquired)
      throw new Error("Another migration runner holds the lock");
    locked = true;
    await db.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(255) PRIMARY KEY, checksum CHAR(64) NOT NULL, applied_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3))) ENGINE=InnoDB",
    );
    const [applied] = await db.query(
      "SELECT name,checksum FROM schema_migrations",
    );
    for (const file of await migrationFiles()) {
      const prior = applied.find((r) => r.name === file.name);
      if (prior) {
        if (prior.checksum !== file.checksum)
          throw new Error(`Migration checksum changed: ${file.name}`);
        continue;
      }
      for (const statement of file.sql
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean))
        await db.query(statement);
      await db.execute(
        "INSERT INTO schema_migrations (name,checksum) VALUES (?,?)",
        [file.name, file.checksum],
      );
      console.log(`Applied ${file.name}`);
    }
  } finally {
    if (locked)
      await db
        .query("SELECT RELEASE_LOCK(CONCAT(DATABASE(),':migrate'))")
        .catch(() => {});
    db.release();
  }
}
