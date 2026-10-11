import { fail } from "../../utils/domain.js";
export function csvCell(value) {
  let text = String(value ?? "");
  const cleaned = [...text]
    .filter((c) => c.charCodeAt(0) > 31)
    .join("")
    .trimStart();
  if (/^[=+@-]/.test(cleaned) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return `"${text.replace(/"/g, '""')}"`;
}
export function csvReport(result, metadata) {
  if (result.meta.total > 50000)
    fail(
      422,
      "EXPORT_TOO_LARGE",
      "Export exceeds 50,000 rows. Narrow the filters.",
    );
  const fields = result.data.length
    ? Object.keys(result.data[0])
    : ["No matching results"];
  return (
    "\uFEFF" +
    [
      ...Object.entries(metadata).map(([k, v]) =>
        [k, typeof v === "object" ? JSON.stringify(v) : v]
          .map(csvCell)
          .join(","),
      ),
      fields.map(csvCell).join(","),
      ...result.data.map((row) =>
        fields
          .map((k) =>
            csvCell(row[k] instanceof Date ? row[k].toISOString() : row[k]),
          )
          .join(","),
      ),
    ].join("\r\n")
  );
}
