import type { Transaction } from "sequelize";
import { QueryTypes } from "sequelize";
import { sequelize } from "../../database/sequelize";

export async function nextInvoiceNumber(transaction: Transaction, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Asia/Jakarta", year: "2-digit", month: "2-digit" }).formatToParts(now);
  const yearMonth = `${parts.find((part) => part.type === "year")?.value ?? "00"}${parts.find((part) => part.type === "month")?.value ?? "00"}`;
  const rows = await sequelize.query<{ last_number: number | string }>(
    `INSERT INTO invoice_number_sequence (year_month, last_number) VALUES (:yearMonth, 1)
     ON CONFLICT (year_month) DO UPDATE SET last_number = invoice_number_sequence.last_number + 1
     RETURNING last_number`,
    { replacements: { yearMonth }, transaction, type: QueryTypes.SELECT },
  );
  return `INV-${yearMonth}-${String(rows[0]?.last_number ?? 1).padStart(3, "0")}`;
}
