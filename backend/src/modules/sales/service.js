import { createHash, randomUUID } from "node:crypto";
import { allocate, businessDate, total, fail } from "../../utils/domain.js";
import { batchColumns } from "../inventory/repository.js";
import { transaction } from "../../utils/transaction.js";
export const saleColumns =
  "s.id,s.receipt_reference AS receiptReference,s.cashier_id AS cashierId,s.medicine_id AS medicineId,s.medicine_code AS medicineCode,s.medicine_name AS medicineName,s.stock_unit AS stockUnit,s.quantity,s.unit_price AS unitPrice,s.amount,s.business_date AS businessDate,s.created_at AS createdAt";
export async function saleDetail(db, id, user) {
  const [rows] = await db.execute(
    `SELECT ${saleColumns} FROM sales s WHERE s.id=? ${user.role === "BILLING_CASHIER" ? "AND s.cashier_id=?" : ""}`,
    [id, ...(user.role === "BILLING_CASHIER" ? [user.id] : [])],
  );
  if (!rows.length) fail(404, "NOT_FOUND", "Sale not found");
  const [allocations] = await db.execute(
    "SELECT a.batch_id AS batchId,b.batch_number AS batchNumber,b.expiry_date AS expiryDate,a.quantity FROM sale_allocations a JOIN batches b ON b.id=a.batch_id WHERE a.sale_id=? ORDER BY b.expiry_date,b.received_date,b.id",
    [id],
  );
  return { ...rows[0], id: String(rows[0].id), allocations };
}
async function existing(db, user, key, hash) {
  const [rows] = await db.execute(
    "SELECT id,request_hash FROM sales WHERE cashier_id=? AND idempotency_key=?",
    [user.id, key],
  );
  if (!rows.length) return null;
  if (rows[0].request_hash !== hash)
    fail(
      409,
      "IDEMPOTENCY_CONFLICT",
      "This submission key was already used for a different sale",
    );
  return saleDetail(db, rows[0].id, user);
}
async function eligible(db, id, today, lock = false) {
  const [rows] = await db.execute(
    `SELECT ${batchColumns} FROM batches b WHERE b.medicine_id=? AND b.expiry_date>? AND b.remaining_quantity>0 ORDER BY b.expiry_date,b.received_date,b.id ${lock ? "FOR UPDATE" : ""}`,
    [id, today],
  );
  return rows;
}
export async function preview(db, env, input, clock = () => new Date()) {
  const today = businessDate(env.PHARMACY_TIMEZONE, clock());
  const [m] = await db.execute(
    "SELECT name,selling_price FROM medicines WHERE id=? AND active=1",
    [input.medicineId],
  );
  if (!m.length) fail(404, "NOT_FOUND", "Active medicine not found");
  return {
    medicineId: input.medicineId,
    medicineName: m[0].name,
    quantity: input.quantity,
    unitPrice: m[0].selling_price,
    amount: total(m[0].selling_price, input.quantity),
    businessDate: today,
    allocations: allocate(
      await eligible(db, input.medicineId, today),
      input.quantity,
      today,
    ),
  };
}
export async function recordSale(
  pool,
  env,
  input,
  user,
  key,
  { clock = () => new Date(), afterAllocation = async () => {} } = {},
) {
  const hash = createHash("sha256")
    .update(
      JSON.stringify({
        medicineId: input.medicineId,
        quantity: input.quantity,
      }),
    )
    .digest("hex");
  const prior = await existing(pool, user, key, hash);
  if (prior) return { sale: prior, replayed: true };
  try {
    return await transaction(pool, async (db) => {
      const [m] = await db.execute(
        "SELECT id,code,name,stock_unit,selling_price,active FROM medicines WHERE id=? FOR UPDATE",
        [input.medicineId],
      );
      // A locking read avoids a stale consistent snapshot after a competing sale commits.
      const [duplicate] = await db.execute(
        "SELECT id,request_hash FROM sales WHERE cashier_id=? AND idempotency_key=? FOR UPDATE",
        [user.id, key],
      );
      if (duplicate.length) {
        if (duplicate[0].request_hash !== hash)
          fail(
            409,
            "IDEMPOTENCY_CONFLICT",
            "This submission key was already used for a different sale",
          );
        return {
          sale: await saleDetail(db, duplicate[0].id, user),
          replayed: true,
        };
      }
      if (!m.length || !m[0].active)
        fail(409, "UNAVAILABLE_MEDICINE", "Medicine is unavailable");
      const today = businessDate(env.PHARMACY_TIMEZONE, clock());
      const batches = await eligible(db, input.medicineId, today, true);
      const allocations = allocate(batches, input.quantity, today);
      const medicine = m[0];
      const [r] = await db.execute(
        "INSERT INTO sales (receipt_reference,cashier_id,medicine_id,quantity,unit_price,amount,medicine_code,medicine_name,stock_unit,business_date,idempotency_key,request_hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        [
          `PF-${randomUUID()}`,
          user.id,
          input.medicineId,
          input.quantity,
          medicine.selling_price,
          total(medicine.selling_price, input.quantity),
          medicine.code,
          medicine.name,
          medicine.stock_unit,
          today,
          key,
          hash,
        ],
      );
      for (const a of allocations) {
        const batch = batches.find((b) => String(b.id) === a.batchId);
        await db.execute(
          "INSERT INTO sale_allocations (sale_id,batch_id,quantity) VALUES (?,?,?)",
          [r.insertId, a.batchId, a.quantity],
        );
        await db.execute(
          "UPDATE batches SET remaining_quantity=remaining_quantity-? WHERE id=?",
          [a.quantity, a.batchId],
        );
        await db.execute(
          "INSERT INTO stock_movements (batch_id,sale_id,kind,quantity,before_balance,after_balance,user_id) VALUES (?,?,'SALE',?,?,?,?)",
          [
            a.batchId,
            r.insertId,
            -a.quantity,
            batch.remainingQuantity,
            batch.remainingQuantity - a.quantity,
            user.id,
          ],
        );
      }
      await afterAllocation(db);
      return { sale: await saleDetail(db, r.insertId, user), replayed: false };
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      const original = await existing(pool, user, key, hash);
      if (original) return { sale: original, replayed: true };
    }
    throw error;
  }
}
