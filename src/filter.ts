import type { Flight } from "./score.js";
import type { ExtractedRequirements } from "./extract.js";

export interface FilterResult {
  flights: Flight[];
  mismatches: string[];
}

const CITY_TO_CODE: Record<string, string[]> = {
  "las vegas": ["LAS"],
  vegas: ["LAS"],
  "los angeles": ["LAX"],
  la: ["LAX"],
  "san francisco": ["SFO"],
  sf: ["SFO"],
  "new york": ["JFK", "LGA", "EWR"],
  nyc: ["JFK", "LGA", "EWR"],
  tokyo: ["NRT", "HND"],
  london: ["LHR", "LGW", "STN"],
  paris: ["CDG", "ORY"],
};

function normalizeLocation(input: string | string[]): string[] {
  if (Array.isArray(input)) {
    return input.map((code) => code.toUpperCase());
  }
  const lower = input.toLowerCase().trim();
  if (CITY_TO_CODE[lower]) {
    return CITY_TO_CODE[lower];
  }
  return [input.toUpperCase()];
}

function matchesOrigin(flight: Flight, origin: string | string[] | null): boolean {
  if (!origin) return true;
  const codes = normalizeLocation(origin);
  return codes.includes(flight.origin);
}

function matchesDestination(flight: Flight, destination: string | string[] | null): boolean {
  if (!destination) return true;
  const codes = normalizeLocation(destination);
  return codes.includes(flight.destination);
}

function matchesDateRange(
  flight: Flight,
  earliest: string | null,
  latest: string | null
): boolean {
  const flightDate = new Date(flight.date);

  if (earliest) {
    const earliestDate = new Date(earliest);
    if (flightDate < earliestDate) return false;
  }

  if (latest) {
    const latestDate = new Date(latest);
    if (flightDate > latestDate) return false;
  }

  return true;
}

function matchesPrice(flight: Flight, maxPrice: number | null): boolean {
  if (maxPrice === null) return true;
  return flight.price <= maxPrice;
}

function matchesStops(flight: Flight, maxStops: number | null): boolean {
  if (maxStops === null) return true;
  return flight.stops <= maxStops;
}

export function filterFlights(
  flights: Flight[],
  requirements: ExtractedRequirements
): FilterResult {
  const mismatches: string[] = [];
  const availableOrigins = [...new Set(flights.map((f) => f.origin))];
  const availableDestinations = [...new Set(flights.map((f) => f.destination))];
  const availableDates = [...new Set(flights.map((f) => f.date))].sort();

  if (requirements.origin) {
    const wantedCodes = normalizeLocation(requirements.origin);
    const hasMatchingOrigin = flights.some((f) => wantedCodes.includes(f.origin));
    if (!hasMatchingOrigin) {
      mismatches.push(
        `Origin: need ${wantedCodes.join(" or ")}, available: ${availableOrigins.join(", ")}`
      );
    }
  }

  if (requirements.destination) {
    const wantedCodes = normalizeLocation(requirements.destination);
    const hasMatchingDest = flights.some((f) => wantedCodes.includes(f.destination));
    if (!hasMatchingDest) {
      mismatches.push(
        `Destination: need ${wantedCodes.join(" or ")}, available: ${availableDestinations.join(", ")}`
      );
    }
  }

  if (requirements.earliestDeparture || requirements.latestReturn) {
    const earliest = requirements.earliestDeparture
      ? new Date(requirements.earliestDeparture)
      : null;
    const latest = requirements.latestReturn
      ? new Date(requirements.latestReturn)
      : null;
    const hasMatchingDate = flights.some((f) => {
      const d = new Date(f.date);
      if (earliest && d < earliest) return false;
      if (latest && d > latest) return false;
      return true;
    });
    if (!hasMatchingDate) {
      const range = [];
      if (earliest) range.push(`from ${requirements.earliestDeparture}`);
      if (latest) range.push(`until ${requirements.latestReturn}`);
      mismatches.push(
        `Dates: need ${range.join(" ")}, available: ${availableDates[0]} to ${availableDates[availableDates.length - 1]}`
      );
    }
  }

  const filtered = flights.filter((flight) => {
    if (!matchesOrigin(flight, requirements.origin)) return false;
    if (!matchesDestination(flight, requirements.destination)) return false;
    if (!matchesDateRange(flight, requirements.earliestDeparture, requirements.latestReturn)) return false;
    if (!matchesPrice(flight, requirements.maxPrice)) return false;
    if (!matchesStops(flight, requirements.maxStops)) return false;
    return true;
  });

  return { flights: filtered, mismatches };
}

