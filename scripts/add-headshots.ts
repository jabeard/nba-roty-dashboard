import { readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { attachHeadshots } from "../src/lib/headshots.ts";
import { SNAPSHOT_PATH } from "../src/lib/snapshot-provider.ts";
import { validateSnapshot } from "../src/lib/snapshot.ts";

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "rookie-radar-headshots" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
}

async function main() {
  const { values } = parseArgs({ options: { input: { type: "string", default: SNAPSHOT_PATH } } });
  const path = resolve(values.input!);
  // Photos are cosmetic: any failure leaves the validated snapshot untouched.
  try {
    const snapshot = validateSnapshot(JSON.parse(await readFile(path, "utf8")));
    const result = await attachHeadshots(snapshot, getJson);
    validateSnapshot(result.snapshot);
    await writeFile(`${path}.tmp`, `${JSON.stringify(result.snapshot, null, 2)}\n`);
    await rename(`${path}.tmp`, path);
    console.log(`Headshots matched for ${result.matched}/${snapshot.rookies.length} players.`);
    if (result.missing.length) console.log(`No headshot (initials shown): ${result.missing.join(", ")}`);
  } catch (error) {
    console.warn(`Headshots skipped; snapshot unchanged. ${error instanceof Error ? error.message : "Unknown error."}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) void main();
