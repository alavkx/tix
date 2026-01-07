import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { displayResults } from "./output.js";
import type { ScoreResults, ScoredFlight } from "./score.js";

function makeResults(flights: ScoredFlight[], mismatches: string[] = []): ScoreResults {
  return {
    flights,
    requirements: {
      origin: "SFO",
      destination: "NRT",
      earliestDeparture: null,
      latestReturn: null,
      maxPrice: null,
      passengerCount: 1,
      maxStops: null,
      preferences: [],
    },
    mismatches,
  };
}

describe("displayResults", () => {
  let consoleSpy: ReturnType<typeof vi.spyOn>;
  let output: string[];

  beforeEach(() => {
    output = [];
    consoleSpy = vi.spyOn(console, "log").mockImplementation((...args) => {
      output.push(args.join(" "));
    });
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  it("shows 'No matching flights found' for empty results", () => {
    displayResults(makeResults([], ["Origin: need LAS, available: SFO"]));
    expect(output.some((line) => line.includes("No matching flights found"))).toBe(true);
  });

  it("shows mismatch reasons when no flights match", () => {
    displayResults(makeResults([], ["Origin: need LAS, available: SFO"]));
    const fullOutput = output.join("\n");
    expect(fullOutput).toContain("Reasons");
    expect(fullOutput).toContain("Origin");
    expect(fullOutput).toContain("LAS");
  });

  it("displays table with flight data", () => {
    const results = makeResults([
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
        reasoning: "Great morning flight option",
      },
    ]);

    displayResults(results);
    const fullOutput = output.join("\n");
    expect(fullOutput).toContain("SFO");
    expect(fullOutput).toContain("NRT");
    expect(fullOutput).toContain("485");
  });

  it("shows top match summary", () => {
    const results = makeResults([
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
        reasoning: "Great morning flight option",
      },
    ]);

    displayResults(results);
    const fullOutput = output.join("\n");
    expect(fullOutput).toContain("Top match");
    expect(fullOutput).toContain("United");
    expect(fullOutput).toContain("UA101");
  });

  it("shows direct flights with green indicator", () => {
    const results = makeResults([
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
    ]);

    displayResults(results);
    const fullOutput = output.join("\n");
    expect(fullOutput).toContain("Direct");
  });

  it("shows layover info for connecting flights", () => {
    const results = makeResults([
      {
        flight: {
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
        score: 70,
        reasoning: "Has layover",
      },
    ]);

    displayResults(results);
    const fullOutput = output.join("\n");
    expect(fullOutput).toContain("LAX");
  });

  it("displays parsed requirements", () => {
    const results: ScoreResults = {
      flights: [],
      requirements: {
        origin: "LAS",
        destination: "NRT",
        earliestDeparture: "2026-02-28",
        latestReturn: "2026-05-01",
        maxPrice: 850,
        passengerCount: 3,
        maxStops: 1,
        preferences: ["prefer direct"],
      },
      mismatches: ["Origin: need LAS, available: SFO"],
    };

    displayResults(results);
    const fullOutput = output.join("\n");
    expect(fullOutput).toContain("From: LAS");
    expect(fullOutput).toContain("To: NRT");
    expect(fullOutput).toContain("Max price: $850");
    expect(fullOutput).toContain("Passengers: 3");
  });
});
