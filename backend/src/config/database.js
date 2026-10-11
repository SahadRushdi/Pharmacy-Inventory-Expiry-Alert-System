import mysql from "mysql2/promise";
export function createPool(env) {
  return mysql.createPool({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    connectionLimit: env.DB_POOL_LIMIT,
    waitForConnections: true,
    queueLimit: 100,
    timezone: "Z",
    dateStrings: ["DATE"],
    supportBigNumbers: true,
    bigNumberStrings: true,
    charset: "utf8mb4",
    multipleStatements: false,
    connectTimeout: 5000,
  });
}
