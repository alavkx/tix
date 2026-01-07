import { generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { systemPrompt, buildUserPrompt } from "./prompt.js";
import {
  extractRequirements,
  type ExtractedRequirements,
} from "./extract.js";
import { filterFlights, type FilterResult } from "./filter.js";
import { searchFlights, isAmadeusConfigured } from "./amadeus.js";

export interface Flight {
  id: string;
  airline: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  stops: number;
  layover?: string;
  layoverDuration?: string;
  price: number;
  date: string;
}

export interface ScoredFlight {
  flight: Flight;
  score: number;
  reasoning: string;
}

export interface ScoreResults {
  flights: ScoredFlight[];
  requirements: ExtractedRequirements;
  mismatches: string[];
}

interface ScoreResult {
  id: string;
  score: number;
  reasoning: string;
}

export async function scoreFlights(
  fallbackFlights: Flight[],
  criteria: string
): Promise<ScoreResults> {
  const requirements = await extractRequirements(criteria);

  let flights: Flight[];
  let usingApi = false;

  if (isAmadeusConfigured()) {
    usingApi = true;
    flights = await searchFlights(requirements);
  } else {
    flights = fallbackFlights;
  }

  const filterResult: FilterResult = filterFlights(flights, requirements);

  if (filterResult.flights.length === 0) {
    const mismatches = usingApi
      ? ["No flights found matching your criteria from Amadeus API"]
      : filterResult.mismatches;
    return {
      flights: [],
      requirements,
      mismatches,
    };
  }

  const { text } = await generateText({
    model: anthropic("claude-sonnet-4-20250514"),
    system: systemPrompt,
    prompt: buildUserPrompt(criteria, filterResult.flights),
  });

  let scores: ScoreResult[];
  try {
    const cleaned = text.replace(/```json\n?|\n?```/g, "").trim();
    scores = JSON.parse(cleaned);
  } catch {
    console.error("Failed to parse Claude response:", text);
    throw new Error("Invalid response from Claude");
  }

  const flightMap = new Map(filterResult.flights.map((f) => [f.id, f]));

  const scoredFlights = scores
    .map((result) => {
      const flight = flightMap.get(result.id);
      if (!flight) return null;
      return {
        flight,
        score: result.score,
        reasoning: result.reasoning,
      };
    })
    .filter((r): r is ScoredFlight => r !== null)
    .sort((a, b) => b.score - a.score);

  return {
    flights: scoredFlights,
    requirements,
    mismatches: filterResult.mismatches,
  };
}
