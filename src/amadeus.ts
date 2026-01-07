import type { Flight } from "./score.js";
import type { ExtractedRequirements } from "./extract.js";

interface AmadeusToken {
  access_token: string;
  expires_at: number;
}

interface AmadeusFlightOffer {
  id: string;
  itineraries: Array<{
    duration: string;
    segments: Array<{
      departure: { iataCode: string; at: string };
      arrival: { iataCode: string; at: string };
      carrierCode: string;
      number: string;
      duration: string;
    }>;
  }>;
  price: {
    total: string;
    currency: string;
  };
  validatingAirlineCodes: string[];
}

interface AmadeusSearchResponse {
  data: AmadeusFlightOffer[];
  dictionaries?: {
    carriers?: Record<string, string>;
  };
}

const AMADEUS_BASE_URL = "https://test.api.amadeus.com/v2";
const AMADEUS_AUTH_URL = "https://test.api.amadeus.com/v1/security/oauth2/token";

let cachedToken: AmadeusToken | null = null;

function getCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.AMADEUS_CLIENT_ID;
  const clientSecret = process.env.AMADEUS_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return null;
  }

  return { clientId, clientSecret };
}

async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expires_at > Date.now() + 60000) {
    return cachedToken.access_token;
  }

  const credentials = getCredentials();
  if (!credentials) {
    throw new Error(
      "Amadeus credentials not configured. Run 'tix setup' to configure."
    );
  }

  const response = await fetch(AMADEUS_AUTH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Amadeus authentication failed: ${error}`);
  }

  const data = await response.json();
  cachedToken = {
    access_token: data.access_token,
    expires_at: Date.now() + data.expires_in * 1000,
  };

  return cachedToken.access_token;
}

function formatDuration(isoDuration: string): string {
  const match = isoDuration.match(/PT(?:(\d+)H)?(?:(\d+)M)?/);
  if (!match) return isoDuration;
  const hours = match[1] || "0";
  const minutes = match[2] || "0";
  return `${hours}h ${minutes}m`;
}

function formatTime(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  const hours = date.getHours().toString().padStart(2, "0");
  const minutes = date.getMinutes().toString().padStart(2, "0");
  return `${hours}:${minutes}`;
}

function parseOffer(
  offer: AmadeusFlightOffer,
  carriers: Record<string, string>
): Flight {
  const itinerary = offer.itineraries[0];
  const segments = itinerary.segments;
  const firstSegment = segments[0];
  const lastSegment = segments[segments.length - 1];

  const carrierCode = offer.validatingAirlineCodes[0] || firstSegment.carrierCode;
  const airline = carriers[carrierCode] || carrierCode;

  const departureDate = firstSegment.departure.at.split("T")[0];
  const arrivalDate = lastSegment.arrival.at.split("T")[0];

  let arrivalTimeStr = formatTime(lastSegment.arrival.at);
  if (arrivalDate !== departureDate) {
    const depDate = new Date(departureDate);
    const arrDate = new Date(arrivalDate);
    const dayDiff = Math.round(
      (arrDate.getTime() - depDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    arrivalTimeStr += `+${dayDiff}`;
  }

  const flight: Flight = {
    id: offer.id,
    airline,
    origin: firstSegment.departure.iataCode,
    destination: lastSegment.arrival.iataCode,
    departureTime: formatTime(firstSegment.departure.at),
    arrivalTime: arrivalTimeStr,
    duration: formatDuration(itinerary.duration),
    stops: segments.length - 1,
    price: Math.round(parseFloat(offer.price.total)),
    date: departureDate,
  };

  if (segments.length > 1) {
    flight.layover = segments[0].arrival.iataCode;
    const layoverStart = new Date(segments[0].arrival.at);
    const layoverEnd = new Date(segments[1].departure.at);
    const layoverMs = layoverEnd.getTime() - layoverStart.getTime();
    const layoverHours = Math.floor(layoverMs / (1000 * 60 * 60));
    const layoverMinutes = Math.floor((layoverMs % (1000 * 60 * 60)) / (1000 * 60));
    flight.layoverDuration = `${layoverHours}h ${layoverMinutes.toString().padStart(2, "0")}m`;
  }

  return flight;
}

export async function searchFlights(
  requirements: ExtractedRequirements
): Promise<Flight[]> {
  const credentials = getCredentials();
  if (!credentials) {
    throw new Error(
      "Amadeus credentials not configured. Run 'tix setup' to configure."
    );
  }

  const token = await getAccessToken();

  const origins = Array.isArray(requirements.origin)
    ? requirements.origin
    : requirements.origin
      ? [requirements.origin]
      : [];

  const destinations = Array.isArray(requirements.destination)
    ? requirements.destination
    : requirements.destination
      ? [requirements.destination]
      : [];

  if (origins.length === 0 || destinations.length === 0) {
    throw new Error("Origin and destination are required for flight search");
  }

  const departureDate =
    requirements.earliestDeparture ||
    new Date().toISOString().split("T")[0];

  const allFlights: Flight[] = [];
  const seenIds = new Set<string>();

  for (const origin of origins) {
    for (const destination of destinations) {
      const params = new URLSearchParams({
        originLocationCode: origin,
        destinationLocationCode: destination,
        departureDate,
        adults: String(requirements.passengerCount || 1),
        currencyCode: "USD",
        max: "50",
      });

      if (requirements.maxPrice) {
        params.set("maxPrice", String(requirements.maxPrice));
      }

      if (requirements.maxStops !== null) {
        if (requirements.maxStops === 0) {
          params.set("nonStop", "true");
        }
      }

      const url = `${AMADEUS_BASE_URL}/shopping/flight-offers?${params}`;

      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        if (response.status === 429) {
          throw new Error("Rate limit exceeded. Please try again later.");
        }
        console.error(`Amadeus API error for ${origin}->${destination}: ${errorText}`);
        continue;
      }

      const data: AmadeusSearchResponse = await response.json();
      const carriers = data.dictionaries?.carriers || {};

      for (const offer of data.data || []) {
        const flight = parseOffer(offer, carriers);
        const uniqueKey = `${flight.origin}-${flight.destination}-${flight.date}-${flight.departureTime}-${flight.airline}`;
        if (!seenIds.has(uniqueKey)) {
          seenIds.add(uniqueKey);
          allFlights.push(flight);
        }
      }
    }
  }

  return allFlights;
}

export function isAmadeusConfigured(): boolean {
  return getCredentials() !== null;
}

