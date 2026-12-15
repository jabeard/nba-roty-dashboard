import { apiId, apiObject } from "./balldontlie.ts";
import type { ApiRow } from "./balldontlie.ts";
import type { Injury } from "./models.ts";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Parses "Dec 20" or an ISO date into YYYY-MM-DD; seasons run Oct–Apr so months before August fall in the end year. */
export function parseReturnDate(text: unknown, season: string): string | undefined {
  if (typeof text !== "string") return undefined;
  const iso = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const match = text.trim().match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})$/);
  const month = match ? MONTHS.indexOf(match[1].toLowerCase()) : -1;
  const day = match ? Number(match[2]) : 0;
  const start = Number(season.slice(0, 4));
  if (month < 0 || day < 1 || day > 31 || !Number.isInteger(start)) return undefined;
  const year = month >= 7 ? start : start + 1;
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Maps injury rows to the latest status per player; rows without a usable player or status are ignored. */
export function parseInjuries(rows: ApiRow[], season: string): Map<string, Injury> {
  const result = new Map<string, Injury>();
  for (const row of rows) {
    let id: string;
    try { id = String(apiId(apiObject(row.player).id ?? row.player_id)); } catch { continue; }
    if (typeof row.status !== "string") continue;
    const status = row.status.trim().toLowerCase();
    const out = status === "out" || status.includes("out for") || status.includes("injured reserve");
    if (!out && !status.includes("day")) continue;
    const returnDate = parseReturnDate(row.return_date, season);
    const detail = [row.type, row.detail].filter((part): part is string => typeof part === "string" && Boolean(part.trim())).join(" – ");
    result.set(id, { status: out ? "out" : "day-to-day", ...(returnDate ? { returnDate } : {}), ...(detail ? { detail } : {}) });
  }
  return result;
}
