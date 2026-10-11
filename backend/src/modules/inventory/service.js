import { inventorySQL, filters, paged, batchColumns } from "./repository.js";
import { addDays, daysBetween, stockStatus } from "../../utils/domain.js";
export async function inventory(db, today, q, exporting = false) {
  const base = inventorySQL(today),
    filter = filters(q);
  filter.conditions.push("i.active=1");
  if (q.stock === "OUT_OF_STOCK")
    filter.conditions.push("i.availableQuantity=0");
  if (q.stock === "LOW_STOCK")
    filter.conditions.push("i.availableQuantity<=i.reorderLevel");
  if (q.stock === "IN_STOCK")
    filter.conditions.push("i.availableQuantity>i.reorderLevel");
  const sort = {
    name: "i.name",
    code: "i.code",
    availableQuantity: "i.availableQuantity",
    expiryDate: "i.name",
  }[q.sort];
  const result = await paged(
    db,
    `SELECT * FROM (${base.sql}) i WHERE ${filter.conditions.join(" AND ")}`,
    [...base.params, ...filter.params],
    q,
    `${sort} ${q.direction === "desc" ? "DESC" : "ASC"},i.id ASC`,
    exporting,
  );
  result.data = result.data.map((r) => ({
    ...r,
    id: String(r.id),
    physicalQuantity: Number(r.physicalQuantity),
    availableQuantity: Number(r.availableQuantity),
    stockStatus: stockStatus(Number(r.availableQuantity), r.reorderLevel),
  }));
  return result;
}
export async function batchList(
  db,
  today,
  window,
  q,
  { medicineId, exporting = false, alerts = false } = {},
) {
  const where = [],
    params = [today, addDays(today, window)];
  if (medicineId) {
    where.push("b.medicine_id=?");
    params.push(medicineId);
  }
  const base = `SELECT ${batchColumns},m.code,m.name,m.generic_name AS genericName,m.category,m.stock_unit AS stockUnit,CASE WHEN b.remaining_quantity=0 THEN 'DEPLETED' WHEN b.expiry_date<=? THEN 'EXPIRED' WHEN b.expiry_date<=? THEN 'NEAR_EXPIRY' ELSE 'NORMAL' END AS status FROM batches b JOIN medicines m ON m.id=b.medicine_id ${where.length ? "WHERE " + where.join(" AND ") : ""}`;
  const f = filters(q, "i");
  if (q.status) {
    f.conditions.push("i.status=?");
    f.params.push(q.status);
  } else if (alerts) f.conditions.push("i.status IN ('EXPIRED','NEAR_EXPIRY')");
  const result = await paged(
    db,
    `SELECT * FROM (${base}) i ${f.conditions.length ? "WHERE " + f.conditions.join(" AND ") : ""}`,
    [...params, ...f.params],
    q,
    "i.expiryDate ASC,i.receivedDate ASC,i.id ASC",
    exporting,
  );
  result.data = result.data.map((r) => ({
    ...r,
    id: String(r.id),
    medicineId: String(r.medicineId),
    daysUntilExpiry: daysBetween(today, r.expiryDate),
  }));
  return result;
}
