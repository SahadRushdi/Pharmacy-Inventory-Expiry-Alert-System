export const medicineColumns = `m.id, m.code, m.name, m.generic_name AS genericName, m.category, m.dosage_form AS dosageForm, m.strength, m.stock_unit AS stockUnit, m.selling_price AS sellingPrice, m.reorder_level AS reorderLevel, m.active, m.created_at AS createdAt, m.updated_at AS updatedAt`;
export const batchColumns = `b.id,b.medicine_id AS medicineId,b.batch_number AS batchNumber,b.received_date AS receivedDate,b.expiry_date AS expiryDate,b.received_quantity AS receivedQuantity,b.remaining_quantity AS remainingQuantity,b.received_by AS receivedBy`;
export function inventorySQL(today) {
  return {
    sql: `SELECT ${medicineColumns},COALESCE(s.physicalQuantity,0) AS physicalQuantity,COALESCE(s.availableQuantity,0) AS availableQuantity FROM medicines m LEFT JOIN (SELECT medicine_id,SUM(remaining_quantity) AS physicalQuantity,SUM(CASE WHEN expiry_date>? THEN remaining_quantity ELSE 0 END) AS availableQuantity FROM batches GROUP BY medicine_id) s ON s.medicine_id=m.id`,
    params: [today],
  };
}
export function filters(q, alias = "i") {
  const conditions = [],
    params = [];
  if (q.search) {
    conditions.push(
      `(${alias}.code LIKE ? OR ${alias}.name LIKE ? OR ${alias}.genericName LIKE ?)`,
    );
    const escaped = q.search.replace(/[!%_]/g, "!$&");
    conditions[conditions.length - 1] = conditions
      .at(-1)
      .replace(/LIKE \?/g, "LIKE ? ESCAPE '!'");
    params.push(...Array(3).fill(`%${escaped}%`));
  }
  if (q.category) {
    conditions.push(`${alias}.category=?`);
    params.push(q.category);
  }
  return { conditions, params };
}
export async function paged(db, sql, params, q, order, exporting = false) {
  const [count] = await db.execute(
    `SELECT COUNT(*) AS total FROM (${sql}) counted`,
    params,
  );
  const total = Number(count[0].total);
  const limit = exporting ? 50001 : q.pageSize,
    offset = exporting ? 0 : (q.page - 1) * q.pageSize;
  const [rows] = await db.query(`${sql} ORDER BY ${order} LIMIT ? OFFSET ?`, [
    ...params,
    limit,
    offset,
  ]);
  return {
    data: rows,
    meta: { page: exporting ? 1 : q.page, pageSize: limit, total },
  };
}
