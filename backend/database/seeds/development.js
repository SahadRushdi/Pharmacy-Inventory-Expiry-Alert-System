import { addDays, businessDate } from "../../src/utils/domain.js";
import { transaction } from "../../src/utils/transaction.js";
export async function seed(pool, env) {
  if (env.NODE_ENV !== "development")
    throw new Error("Seeds require NODE_ENV=development");
  const [users] = await pool.execute(
    "SELECT id FROM users WHERE role='STOCK_MANAGER' AND active=1 ORDER BY id LIMIT 1",
  );
  if (!users.length) throw new Error("Create a Stock Manager account first");
  const today = businessDate(env.PHARMACY_TIMEZONE);
  const fixtures = [
    [
      "DEMO-A",
      "Demo medicine A",
      "Analgesics",
      20,
      [
        [30, 120],
        [20, 40],
      ],
    ],
    ["DEMO-B", "Demo medicine B", "Allergy", 10, [[5, 200]]],
    ["DEMO-C", "Demo medicine C", "Digestive", 10, []],
    ["DEMO-D", "Demo medicine D", "Topical", 5, [[12, -2]]],
    [
      "DEMO-E",
      "Demo medicine E",
      "Vitamins",
      5,
      [
        [30, 25],
        [15, 300],
      ],
    ],
  ];
  for (const [code, name, category, reorder, batches] of fixtures)
    await transaction(pool, async (db) => {
      const [prior] = await db.execute(
        "SELECT id FROM medicines WHERE seed_key=? FOR UPDATE",
        [code],
      );
      if (prior.length) return;
      const [m] = await db.execute(
        "INSERT INTO medicines (code,name,generic_name,category,dosage_form,strength,stock_unit,selling_price,reorder_level,seed_key) VALUES (?,?,'Synthetic fixture',?,'Tablet','Demo only','tablet','12.50',?,?)",
        [code, name, category, reorder, code],
      );
      for (const [index, [quantity, days]] of batches.entries()) {
        const [b] = await db.execute(
          "INSERT INTO batches (medicine_id,batch_number,received_date,expiry_date,received_quantity,remaining_quantity,received_by) VALUES (?,?,?,?,?,?,?)",
          [
            m.insertId,
            `${code}-${index + 1}`,
            addDays(today, -180),
            addDays(today, days),
            quantity,
            quantity,
            users[0].id,
          ],
        );
        await db.execute(
          "INSERT INTO stock_movements (batch_id,kind,quantity,before_balance,after_balance,user_id) VALUES (?,'RECEIPT',?,0,?,?)",
          [b.insertId, quantity, quantity, users[0].id],
        );
      }
    });
}
