import { inventorySQL } from "../inventory/repository.js";
import { inventory, batchList } from "../inventory/service.js";
import { addDays } from "../../utils/domain.js";
export async function dashboard(pool, today, window, q) {
  const db = await pool.getConnection();
  try {
    await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await db.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    const base = inventorySQL(today);
    const [rows] = await db.execute(
      `SELECT COUNT(*) AS medicineCount,COALESCE(SUM(i.physicalQuantity),0) AS physicalQuantity,COALESCE(SUM(i.availableQuantity),0) AS availableQuantity,COALESCE(SUM(i.availableQuantity<=i.reorderLevel),0) AS lowStockCount,COALESCE(SUM(i.availableQuantity=0),0) AS outOfStockCount FROM (${base.sql}) i WHERE i.active=1`,
      base.params,
    );
    const [b] = await db.execute(
      "SELECT COALESCE(SUM(expiry_date<=?),0) AS expiredBatchCount,COALESCE(SUM(expiry_date>? AND expiry_date<=?),0) AS nearExpiryBatchCount FROM batches WHERE remaining_quantity>0",
      [today, today, addDays(today, window)],
    );
    const replenishment = await inventory(db, today, {
        ...q,
        stock: "LOW_STOCK",
        pageSize: 5,
      }),
      expiry = await batchList(
        db,
        today,
        window,
        { ...q, pageSize: 5 },
        { alerts: true },
      );
    await db.commit();
    return {
      ...Object.fromEntries(
        Object.entries({ ...rows[0], ...b[0] }).map(([k, v]) => [k, Number(v)]),
      ),
      replenishment: replenishment.data,
      expiry: expiry.data,
      businessDate: today,
    };
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    db.release();
  }
}
