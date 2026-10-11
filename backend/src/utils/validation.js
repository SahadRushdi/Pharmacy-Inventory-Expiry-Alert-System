import { z } from "zod";
import { validDate } from "./domain.js";
export const roles = ["PHARMACIST", "STOCK_MANAGER", "BILLING_CASHIER"];
export const id = z.string().regex(/^[1-9]\d{0,18}$/);
export const money = z
  .string()
  .regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/)
  .refine((v) => Number(v) > 0, "Price must be positive");
const text = (max) => z.string().trim().min(1).max(max);
export const medicine = z
  .object({
    code: text(40),
    name: text(150),
    genericName: z.string().trim().max(150).default(""),
    category: text(80),
    dosageForm: text(80),
    strength: text(80),
    stockUnit: text(40),
    sellingPrice: money,
    reorderLevel: z.number().int().min(0).max(100000000),
  })
  .strict();
export const medicinePatch = medicine
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field");
export const date = z.string().refine(validDate, "Use a valid YYYY-MM-DD date");
export const receipt = z
  .object({
    batchNumber: text(80),
    receivedDate: date,
    expiryDate: date,
    quantity: z.number().int().min(1).max(100000000),
  })
  .strict();
export const sale = z
  .object({ medicineId: id, quantity: z.number().int().min(1).max(100000000) })
  .strict();
export const login = z
  .object({
    email: z
      .email()
      .max(254)
      .transform((v) => v.toLowerCase()),
    password: z.string().min(1).max(256),
  })
  .strict();
export const query = z
  .object({
    page: z.coerce.number().int().min(1).max(1000000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(150).default(""),
    category: z.string().trim().max(80).optional(),
    stock: z.enum(["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"]).optional(),
    status: z.enum(["NEAR_EXPIRY", "EXPIRED", "NORMAL", "DEPLETED"]).optional(),
    sort: z
      .enum(["name", "code", "expiryDate", "availableQuantity"])
      .default("name"),
    direction: z.enum(["asc", "desc"]).default("asc"),
    format: z.enum(["json", "csv"]).default("json"),
  })
  .strict();
