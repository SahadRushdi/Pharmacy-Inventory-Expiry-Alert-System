import { Temporal } from "@js-temporal/polyfill";
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}
export const fail = (status, code, message, details) => {
  throw new AppError(status, code, message, details);
};
export function businessDate(timezone = "Asia/Colombo", now = new Date()) {
  return Temporal.Instant.from(now.toISOString())
    .toZonedDateTimeISO(timezone)
    .toPlainDate()
    .toString();
}
export const addDays = (date, days) =>
  Temporal.PlainDate.from(date).add({ days }).toString();
export const daysBetween = (from, to) =>
  Temporal.PlainDate.from(from).until(Temporal.PlainDate.from(to)).days;
export function validDate(value) {
  try {
    return (
      /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) &&
      Temporal.PlainDate.from(value).toString() === value
    );
  } catch {
    return false;
  }
}
export const cents = (value) => {
  const [whole, fraction = ""] = String(value).split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
};
export const decimal = (value) =>
  `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
export const total = (price, quantity) =>
  decimal(cents(price) * BigInt(quantity));
export const stockStatus = (quantity, reorder) =>
  quantity === 0
    ? "OUT_OF_STOCK"
    : quantity <= reorder
      ? "LOW_STOCK"
      : "IN_STOCK";
export function allocate(batches, quantity, today) {
  const eligible = batches
    .filter((b) => b.expiryDate > today && b.remainingQuantity > 0)
    .sort(
      (a, b) =>
        a.expiryDate.localeCompare(b.expiryDate) ||
        a.receivedDate.localeCompare(b.receivedDate) ||
        (BigInt(a.id) < BigInt(b.id)
          ? -1
          : BigInt(a.id) > BigInt(b.id)
            ? 1
            : 0),
    );
  let remaining = quantity;
  const allocations = [];
  for (const b of eligible) {
    const used = Math.min(remaining, b.remainingQuantity);
    if (used) {
      allocations.push({
        batchId: String(b.id),
        batchNumber: b.batchNumber,
        expiryDate: b.expiryDate,
        quantity: used,
      });
      remaining -= used;
    }
    if (!remaining) break;
  }
  if (remaining)
    fail(
      409,
      "INSUFFICIENT_STOCK",
      "Not enough eligible stock. Refresh availability and try again.",
    );
  return allocations;
}
