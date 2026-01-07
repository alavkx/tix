import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtemp, rm, readFile, readdir } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import type { ScoredFlight } from "./score.js";

vi.mock("os", async (importOriginal) => {
  const actual = await importOriginal<typeof import("os")>();
  return {
    ...actual,
    homedir: vi.fn(),
  };
});

import { homedir } from "os";
import { saveSearch, listHistory, getHistoryDir } from "./history.js";

describe("history", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "tix-test-"));
    vi.mocked(homedir).mockReturnValue(tempDir);
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  describe("getHistoryDir", () => {
    it("creates history directory if it does not exist", async () => {
      const dir = await getHistoryDir();
      expect(dir).toBe(join(tempDir, ".tix", "history"));
      const files = await readdir(join(tempDir, ".tix"));
      expect(files).toContain("history");
    });
  });

  describe("saveSearch", () => {
    const mockResults: ScoredFlight[] = [
      {
        flight: {
          id: "UA101",
          airline: "United",
          origin: "SFO",
          destination: "NRT",
          departureTime: "08:30",
          arrivalTime: "14:45+1",
          duration: "11h 15m",
          stops: 0,
          price: 485,
          date: "2026-01-15",
        },
        score: 85,
        reasoning: "Good morning flight",
      },
    ];

    it("writes .tix.md with correct frontmatter", async () => {
      await saveSearch("cheap flights", mockResults);
      const dir = await getHistoryDir();
      const files = await readdir(dir);
      const mdFile = files.find((f) => f.endsWith(".tix.md"));
      expect(mdFile).toBeDefined();

      const content = await readFile(join(dir, mdFile!), "utf-8");
      expect(content).toContain("---");
      expect(content).toContain("criteria: cheap flights");
      expect(content).toContain("flightCount: 1");
    });

    it("writes .csv with proper formatting", async () => {
      await saveSearch("cheap flights", mockResults);
      const dir = await getHistoryDir();
      const files = await readdir(dir);
      const csvFile = files.find((f) => f.endsWith(".csv"));
      expect(csvFile).toBeDefined();

      const content = await readFile(join(dir, csvFile!), "utf-8");
      expect(content).toContain("score,id,airline,route,price");
      expect(content).toContain("85,UA101,United,SFO → NRT,$485");
    });
  });

  describe("listHistory", () => {
    it("returns empty array when no history", async () => {
      const entries = await listHistory();
      expect(entries).toEqual([]);
    });

    it("returns entries sorted by date descending", async () => {
      const mockResults: ScoredFlight[] = [
        {
          flight: {
            id: "UA101",
            airline: "United",
            origin: "SFO",
            destination: "NRT",
            departureTime: "08:30",
            arrivalTime: "14:45+1",
            duration: "11h 15m",
            stops: 0,
            price: 485,
            date: "2026-01-15",
          },
          score: 85,
          reasoning: "Test",
        },
      ];

      await saveSearch("first search", mockResults);
      await new Promise((r) => setTimeout(r, 10));
      await saveSearch("second search", mockResults);

      const entries = await listHistory();
      expect(entries.length).toBe(2);
      expect(entries[0].criteria).toBe("second search");
      expect(entries[1].criteria).toBe("first search");
    });
  });
});

