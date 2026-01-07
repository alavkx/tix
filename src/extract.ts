import { generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";

export interface ExtractedRequirements {
  origin: string | string[] | null;
  destination: string | string[] | null;
  earliestDeparture: string | null;
  latestReturn: string | null;
  maxPrice: number | null;
  passengerCount: number;
  maxStops: number | null;
  preferences: string[];
}

const extractionPrompt = `You are a flight search parser. Extract structured requirements from the user's natural language query.

Return ONLY a valid JSON object with these fields:
- origin: Airport code (e.g., "LAS"), or an array of codes if the city has multiple major airports. null if not specified.
- destination: Airport code, or an array of codes if the city has multiple major airports. null if not specified.
- earliestDeparture: Earliest acceptable departure date in ISO format (YYYY-MM-DD). null if not specified.
- latestReturn: Latest acceptable return date in ISO format (YYYY-MM-DD). null if not specified.
- maxPrice: Maximum price per person as a number. null if not specified.
- passengerCount: Number of passengers (default 1 if not specified).
- maxStops: Maximum number of stops allowed. null if not specified (means any). 0 means direct only.
- preferences: Array of soft preferences as strings (things the user wants but aren't hard requirements).

Cities with multiple airports (use array when city name is given):
- Tokyo: ["NRT", "HND"] (Narita and Haneda)
- New York: ["JFK", "EWR", "LGA"] (JFK, Newark, LaGuardia)
- London: ["LHR", "LGW", "STN"] (Heathrow, Gatwick, Stansted)
- Los Angeles: ["LAX", "BUR", "SNA"] (LAX, Burbank, Orange County)
- San Francisco Bay Area: ["SFO", "OAK", "SJC"] (SFO, Oakland, San Jose)
- Chicago: ["ORD", "MDW"] (O'Hare, Midway)
- Washington DC: ["DCA", "IAD", "BWI"] (Reagan, Dulles, Baltimore)
- Paris: ["CDG", "ORY"] (Charles de Gaulle, Orly)

Single airport cities:
- Las Vegas: LAS

For dates, use the current year (2026) if not specified. Today is January 6, 2026.

Example input: "from vegas to tokyo, max $850 per person, prefer direct, no more than 1 stop, 3 people, earliest feb 28th, latest return may 1st"
Example output:
{
  "origin": "LAS",
  "destination": ["NRT", "HND"],
  "earliestDeparture": "2026-02-28",
  "latestReturn": "2026-05-01",
  "maxPrice": 850,
  "passengerCount": 3,
  "maxStops": 1,
  "preferences": ["prefer direct flight", "prefer short layover", "prefer seated together"]
}`;

export async function extractRequirements(
  criteria: string
): Promise<ExtractedRequirements> {
  const { text } = await generateText({
    model: anthropic("claude-sonnet-4-20250514"),
    system: extractionPrompt,
    prompt: criteria,
  });

  try {
    const cleaned = text.replace(/```json\n?|\n?```/g, "").trim();
    const parsed = JSON.parse(cleaned);

    return {
      origin: parsed.origin ?? null,
      destination: parsed.destination ?? null,
      earliestDeparture: parsed.earliestDeparture ?? null,
      latestReturn: parsed.latestReturn ?? null,
      maxPrice: parsed.maxPrice ?? null,
      passengerCount: parsed.passengerCount ?? 1,
      maxStops: parsed.maxStops ?? null,
      preferences: parsed.preferences ?? [],
    };
  } catch {
    console.error("Failed to parse extraction response:", text);
    return {
      origin: null,
      destination: null,
      earliestDeparture: null,
      latestReturn: null,
      maxPrice: null,
      passengerCount: 1,
      maxStops: null,
      preferences: [],
    };
  }
}

