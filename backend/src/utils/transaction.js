export async function transaction(pool, work) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const result = await work(connection);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback().catch(() => {});
      if (
        !["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(error.code) ||
        attempt === 2
      )
        throw error;
    } finally {
      connection.release();
    }
    await new Promise((resolve) =>
      setTimeout(resolve, 30 + Math.random() * 80),
    );
  }
}
