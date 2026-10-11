import { fail, businessDate } from "../../utils/domain.js";
import { transaction } from "../../utils/transaction.js";
import { inventorySQL } from "../inventory/repository.js";
const fields = {
  code: "code",
  name: "name",
  genericName: "generic_name",
  category: "category",
  dosageForm: "dosage_form",
  strength: "strength",
  stockUnit: "stock_unit",
  sellingPrice: "selling_price",
  reorderLevel: "reorder_level",
};
export async function detail(db, id, today) {
  const q = inventorySQL(today);
  const [rows] = await db.execute(`${q.sql} WHERE m.id=?`, [...q.params, id]);
  if (!rows.length) fail(404, "NOT_FOUND", "Medicine not found");
  const r = rows[0];
  return {
    ...r,
    id: String(r.id),
    physicalQuantity: Number(r.physicalQuantity),
    availableQuantity: Number(r.availableQuantity),
  };
}
export async function createMedicine(pool, input) {
  const entries = Object.entries(input);
  const [r] = await pool.execute(
    `INSERT INTO medicines (${entries.map(([k]) => fields[k]).join(",")}) VALUES (${entries.map(() => "?").join(",")})`,
    entries.map(([, v]) => v),
  );
  return String(r.insertId);
}
export async function updateMedicine(pool, id, input) {
  await transaction(pool, async (db) => {
    const [rows] = await db.execute(
      "SELECT stock_unit FROM medicines WHERE id=? FOR UPDATE",
      [id],
    );
    if (!rows.length) fail(404, "NOT_FOUND", "Medicine not found");
    if (input.stockUnit && input.stockUnit !== rows[0].stock_unit) {
      const [used] = await db.execute(
        "SELECT EXISTS(SELECT 1 FROM batches WHERE medicine_id=?) OR EXISTS(SELECT 1 FROM sales WHERE medicine_id=?) AS used",
        [id, id],
      );
      if (used[0].used)
        fail(
          409,
          "STOCK_UNIT_LOCKED",
          "Stock unit cannot change after batches or sales exist",
        );
    }
    const entries = Object.entries(input);
    await db.execute(
      `UPDATE medicines SET ${entries.map(([k]) => `${fields[k]}=?`).join(",")},updated_at=UTC_TIMESTAMP(3) WHERE id=?`,
      [...entries.map(([, v]) => v), id],
    );
  });
}
export async function receiveBatch(
  pool,
  env,
  id,
  input,
  userId,
  clock = () => new Date(),
) {
  return transaction(pool, async (db) => {
    const [m] = await db.execute(
      "SELECT id FROM medicines WHERE id=? AND active=1 FOR UPDATE",
      [id],
    );
    if (!m.length) fail(404, "NOT_FOUND", "Active medicine not found");
    const today = businessDate(env.PHARMACY_TIMEZONE, clock());
    if (
      input.expiryDate <= today ||
      input.receivedDate > today ||
      input.receivedDate >= input.expiryDate
    )
      fail(
        422,
        "INVALID_DATES",
        "Expiry must be after today and receipt; receipt cannot be in the future",
      );
    const [r] = await db.execute(
      "INSERT INTO batches (medicine_id,batch_number,received_date,expiry_date,received_quantity,remaining_quantity,received_by) VALUES (?,?,?,?,?,?,?)",
      [
        id,
        input.batchNumber,
        input.receivedDate,
        input.expiryDate,
        input.quantity,
        input.quantity,
        userId,
      ],
    );
    await db.execute(
      "INSERT INTO stock_movements (batch_id,kind,quantity,before_balance,after_balance,user_id) VALUES (?,'RECEIPT',?,0,?,?)",
      [r.insertId, input.quantity, input.quantity, userId],
    );
    return {
      id: String(r.insertId),
      ...input,
      remainingQuantity: input.quantity,
    };
  });
}
