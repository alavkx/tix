import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("ai", () => ({
  generateText: vi.fn(),
}));

import { generateText } from "ai";
import { scoreFlights, type Flight } from "./score.js";

describe("scoreFlights", () => {
  const mockFlights: Flight[] = [
    {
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
    {
      id: "AA202",
      airline: "American",
      origin: "SFO",
      destination: "NRT",
      departureTime: "14:15",
      arrivalTime: "21:30+1",
      duration: "12h 15m",
      stops: 1,
      layover: "LAX",
      price: 420,
      date: "2026-01-15",
    },
  ];

  const mockExtractionResponse = JSON.stringify({
    origin: "SFO",
    destination: "NRT",
    earliestDeparture: null,
    latestReturn: null,
    maxPrice: null,
    passengerCount: 1,
    maxStops: null,
    preferences: [],
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("parses valid JSON response", async () => {
    vi.mocked(generateText)
      .mockResolvedValueOnce({ text: mockExtractionResponse } as any)
      .mockResolvedValueOnce({
        text: JSON.stringify([
          { id: "UA101", score: 85, reasoning: "Great flight" },
          { id: "AA202", score: 70, reasoning: "Has layover" },
        ]),
      } as any);

    const results = await scoreFlights(mockFlights, "test criteria");
    expect(results.flights).toHaveLength(2);
    expect(results.flights[0].score).toBe(85);
    expect(results.flights[0].flight.id).toBe("UA101");
  });

  it("handles markdown-wrapped JSON", async () => {
    vi.mocked(generateText)
      .mockResolvedValueOnce({ text: mockExtractionResponse } as any)
      .mockResolvedValueOnce({
        text: '```json\n[{"id": "UA101", "score": 90, "reasoning": "Perfect"}]\n```',
      } as any);

    const results = await scoreFlights(mockFlights, "test");
    expect(results.flights).toHaveLength(1);
    expect(results.flights[0].score).toBe(90);
  });

  it("returns flights sorted by score descending", async () => {
    vi.mocked(generateText)
      .mockResolvedValueOnce({ text: mockExtractionResponse } as any)
      .mockResolvedValueOnce({
        text: JSON.stringify([
          { id: "AA202", score: 95, reasoning: "Best value" },
          { id: "UA101", score: 60, reasoning: "Too expensive" },
        ]),
      } as any);

    const results = await scoreFlights(mockFlights, "test");
    expect(results.flights[0].score).toBe(95);
    expect(results.flights[0].flight.id).toBe("AA202");
    expect(results.flights[1].score).toBe(60);
  });

  it("throws on invalid response", async () => {
    vi.mocked(generateText)
      .mockResolvedValueOnce({ text: mockExtractionResponse } as any)
      .mockResolvedValueOnce({
        text: "This is not valid JSON",
      } as any);

    await expect(scoreFlights(mockFlights, "test")).rejects.toThrow(
      "Invalid response from Claude"
    );
  });

  it("filters out unknown flight IDs", async () => {
    vi.mocked(generateText)
      .mockResolvedValueOnce({ text: mockExtractionResponse } as any)
      .mockResolvedValueOnce({
        text: JSON.stringify([
          { id: "UA101", score: 85, reasoning: "Good" },
          { id: "UNKNOWN", score: 50, reasoning: "Unknown flight" },
        ]),
      } as any);

    const results = await scoreFlights(mockFlights, "test");
    expect(results.flights).toHaveLength(1);
    expect(results.flights[0].flight.id).toBe("UA101");
  });

  it("returns empty flights when no matches after filtering", async () => {
    vi.mocked(generateText).mockResolvedValueOnce({
      text: JSON.stringify({
        origin: "LAS",
        destination: "NRT",
        earliestDeparture: null,
        latestReturn: null,
        maxPrice: null,
        passengerCount: 1,
        maxStops: null,
        preferences: [],
      }),
    } as any);

    const results = await scoreFlights(mockFlights, "from vegas to tokyo");
    expect(results.flights).toHaveLength(0);
    expect(results.mismatches.length).toBeGreaterThan(0);
    expect(results.mismatches[0]).toContain("Origin");
  });
});
