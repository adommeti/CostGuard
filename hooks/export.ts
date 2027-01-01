import type { DayCost, LedgerRow } from "../types";
import { resultOf } from "./dashboard";

// Files for other tools to read. `schema` rises when a field changes meaning
// or goes away; a new optional field does not raise it.
export const SCHEMA = 1;

/**
 * One CSV cell. Text is always quoted, and text a spreadsheet would run as a
 * formula (a leading = + - @) is led with an apostrophe so it stays text.
 */
function cell(v: string | number | null | undefined): string {
  if (typeof v === "number") return String(v);
  const s = v ?? "";
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
}

const TASK_COLUMNS =
  "at,day,project,kind,size,model,effort,estimate,eighty,limit,actual,result,text,branch,self,win";

export function tasksCsv(rows: readonly LedgerRow[]): string {
  const lines = rows.map((r) =>
    [
      cell(r.at),
      r.day,
      cell(r.project),
      r.kind,
      r.size ?? "",
      cell(r.handed ?? r.tier),
      cell(r.effort),
      r.p50,
      r.p80,
      r.limit ?? "",
      r.actual,
      resultOf(r),
      cell(r.text),
      // Added last, so a reader that takes columns by position still finds the others.
      cell(r.branch),
      r.self ? "yes" : "",
      typeof r.win === "number" ? r.win : "",
    ].join(","),
  );
  return `${[TASK_COLUMNS, ...lines].join("\n")}\n`;
}

export function daysCsv(days: readonly DayCost[]): string {
  return `${["day,usd", ...days.map((d) => `${d.day},${d.usd}`)].join("\n")}\n`;
}

export function exportJson(
  rows: readonly LedgerRow[],
  days: readonly DayCost[],
  basis: string,
  generatedAt: string,
): string {
  return `${JSON.stringify({ schema: SCHEMA, generatedAt, basis, currency: "USD", days, tasks: rows }, null, 2)}\n`;
}
