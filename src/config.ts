import { readFile, writeFile, mkdir } from "fs/promises";
import { homedir } from "os";
import { join } from "path";

const TIX_DIR = join(homedir(), ".tix");
const CONFIG_PATH = join(TIX_DIR, "config");

interface Config {
  ANTHROPIC_API_KEY?: string;
  AMADEUS_CLIENT_ID?: string;
  AMADEUS_CLIENT_SECRET?: string;
}

export async function loadConfig(): Promise<Config> {
  try {
    const content = await readFile(CONFIG_PATH, "utf-8");
    const config: Config = {};
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIndex = trimmed.indexOf("=");
      if (eqIndex === -1) continue;
      const key = trimmed.slice(0, eqIndex).trim();
      const value = trimmed.slice(eqIndex + 1).trim();
      if (key === "ANTHROPIC_API_KEY") {
        config.ANTHROPIC_API_KEY = value;
      } else if (key === "AMADEUS_CLIENT_ID") {
        config.AMADEUS_CLIENT_ID = value;
      } else if (key === "AMADEUS_CLIENT_SECRET") {
        config.AMADEUS_CLIENT_SECRET = value;
      }
    }
    return config;
  } catch {
    return {};
  }
}

export async function saveConfig(config: Config): Promise<void> {
  const existing = await loadConfig();
  const merged = { ...existing, ...config };
  const lines: string[] = [];
  if (merged.ANTHROPIC_API_KEY) {
    lines.push(`ANTHROPIC_API_KEY=${merged.ANTHROPIC_API_KEY}`);
  }
  if (merged.AMADEUS_CLIENT_ID) {
    lines.push(`AMADEUS_CLIENT_ID=${merged.AMADEUS_CLIENT_ID}`);
  }
  if (merged.AMADEUS_CLIENT_SECRET) {
    lines.push(`AMADEUS_CLIENT_SECRET=${merged.AMADEUS_CLIENT_SECRET}`);
  }
  await mkdir(TIX_DIR, { recursive: true });
  await writeFile(CONFIG_PATH, lines.join("\n") + "\n", { mode: 0o600 });
}

export async function applyConfig(): Promise<void> {
  const config = await loadConfig();
  if (config.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_API_KEY) {
    process.env.ANTHROPIC_API_KEY = config.ANTHROPIC_API_KEY;
  }
  if (config.AMADEUS_CLIENT_ID && !process.env.AMADEUS_CLIENT_ID) {
    process.env.AMADEUS_CLIENT_ID = config.AMADEUS_CLIENT_ID;
  }
  if (config.AMADEUS_CLIENT_SECRET && !process.env.AMADEUS_CLIENT_SECRET) {
    process.env.AMADEUS_CLIENT_SECRET = config.AMADEUS_CLIENT_SECRET;
  }
}

