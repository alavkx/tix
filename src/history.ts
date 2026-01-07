import { homedir } from "os";
import { join } from "path";
import { mkdir, writeFile, readdir, readFile } from "fs/promises";
import matter from "gray-matter";
import type { ScoredFlight } from "./score.js";

function getHistoryPath(): string {
  return join(homedir(), ".tix", "history");
}

export async function getHistoryDir(): Promise<string> {
  const dir = getHistoryPath();
  await mkdir(dir, { recursive: true });
  return dir;
}

function getTimestamp(): string {
  return new Date().toISOString().replace(/:/g, "-").replace("Z", "");
}

export async function saveSearch(
  criteria: string,
  results: ScoredFlight[]
): Promise<void> {
  const dir = await getHistoryDir();
  const timestamp = getTimestamp();
  const baseName = timestamp;

  const mdContent = matter.stringify(criteria + "\n", {
    timestamp: new Date().toISOString(),
    criteria,
    flightCount: results.length,
  });
  await writeFile(join(dir, `${baseName}.tix.md`), mdContent);

  const csvHeader = "score,id,airline,route,price,departure,duration,stops,reasoning";
  const csvRows = results.map((r) => {
    const route = `${r.flight.origin} → ${r.flight.destination}`;
    const departure = `${r.flight.departureTime} (${r.flight.date})`;
    const reasoning = `"${r.reasoning.replace(/"/g, '""')}"`;
    return [
      r.score,
      r.flight.id,
      r.flight.airline,
      route,
      `$${r.flight.price}`,
      departure,
      r.flight.duration,
      r.flight.stops,
      reasoning,
    ].join(",");
  });
  const csvContent = [csvHeader, ...csvRows].join("\n");
  await writeFile(join(dir, `${baseName}.csv`), csvContent);
}

interface HistoryEntry {
  timestamp: string;
  criteria: string;
  flightCount: number;
  filename: string;
}

export async function listHistory(): Promise<HistoryEntry[]> {
  const dir = await getHistoryDir();
  const files = await readdir(dir);
  const mdFiles = files.filter((f) => f.endsWith(".tix.md"));

  const entries: HistoryEntry[] = [];
  for (const file of mdFiles) {
    const content = await readFile(join(dir, file), "utf-8");
    const { data } = matter(content);
    entries.push({
      timestamp: data.timestamp || "",
      criteria: data.criteria || "",
      flightCount: data.flightCount || 0,
      filename: file.replace(".tix.md", ""),
    });
  }

  return entries.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

