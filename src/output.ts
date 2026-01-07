import chalk from "chalk";
import Table from "cli-table3";
import type { Flight, ScoredFlight, ScoreResults } from "./score.js";
import type { ExtractedRequirements } from "./extract.js";

function buildFlightLink(flight: Flight): string {
  const url = `https://www.google.com/travel/flights?q=flights+from+${flight.origin}+to+${flight.destination}+on+${flight.date}`;
  return `\u001b]8;;${url}\u0007${flight.id}\u001b]8;;\u0007`;
}

function formatStops(flight: Flight): string {
  if (flight.stops === 0) {
    return chalk.green("Direct");
  }
  const layoverInfo = flight.layover || "";
  const durationInfo = flight.layoverDuration ? ` ${flight.layoverDuration}` : "";
  return chalk.yellow(`${flight.stops} (${layoverInfo}${durationInfo})`);
}

function formatLocation(loc: string | string[]): string {
  return Array.isArray(loc) ? loc.join(" or ") : loc;
}

function formatRequirements(req: ExtractedRequirements): string {
  const parts: string[] = [];

  if (req.origin) parts.push(`From: ${formatLocation(req.origin)}`);
  if (req.destination) parts.push(`To: ${formatLocation(req.destination)}`);
  if (req.earliestDeparture) parts.push(`Depart after: ${req.earliestDeparture}`);
  if (req.latestReturn) parts.push(`Return by: ${req.latestReturn}`);
  if (req.maxPrice) parts.push(`Max price: $${req.maxPrice}/person`);
  if (req.passengerCount > 1) parts.push(`Passengers: ${req.passengerCount}`);
  if (req.maxStops !== null) parts.push(`Max stops: ${req.maxStops}`);
  if (req.preferences.length > 0) {
    parts.push(`Preferences: ${req.preferences.join(", ")}`);
  }

  return parts.join(" | ");
}

export function displayResults(results: ScoreResults): void {
  console.log(chalk.dim("Parsed requirements: " + formatRequirements(results.requirements)));
  console.log();

  if (results.flights.length === 0) {
    console.log(chalk.yellow.bold("No matching flights found.\n"));

    if (results.mismatches.length > 0) {
      console.log(chalk.red("Reasons:"));
      for (const mismatch of results.mismatches) {
        console.log(chalk.red(`  • ${mismatch}`));
      }
      console.log();
    }

    console.log(chalk.dim("Try adjusting your search criteria or check available flights."));
    return;
  }

  const table = new Table({
    head: [
      chalk.cyan("Score"),
      chalk.cyan("Route"),
      chalk.cyan("Price"),
      chalk.cyan("Departure"),
      chalk.cyan("Duration"),
      chalk.cyan("Stops"),
      chalk.cyan("Link"),
    ],
    style: {
      head: [],
      border: [],
    },
  });

  for (const { flight, score } of results.flights) {
    const scoreColor =
      score >= 80 ? chalk.green : score >= 50 ? chalk.yellow : chalk.red;

    table.push([
      scoreColor(score.toString()),
      `${flight.origin} → ${flight.destination}`,
      chalk.white(`$${flight.price}`),
      `${flight.departureTime} (${flight.date})`,
      flight.duration,
      formatStops(flight),
      buildFlightLink(flight),
    ]);
  }

  console.log(table.toString());

  const top = results.flights[0];
  if (top) {
    console.log(
      `\n${chalk.bold.cyan("Top match:")} ${top.flight.airline} ${top.flight.id}`
    );
    console.log(chalk.dim(top.reasoning));
  }

  if (results.flights.length > 1) {
    console.log(`\n${chalk.dim(`Showing ${results.flights.length} results`)}`);
  }
}
