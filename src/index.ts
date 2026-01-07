#!/usr/bin/env node
import { program } from "commander";
import { createInterface } from "readline";
import chalk from "chalk";
import { scoreFlights } from "./score.js";
import { displayResults } from "./output.js";
import { saveSearch, listHistory } from "./history.js";
import { applyConfig, saveConfig } from "./config.js";
import { readMultilineInput } from "./input.js";
import { isAmadeusConfigured } from "./amadeus.js";
import flights from "./flights.json" with { type: "json" };

await applyConfig();

program
  .name("tix")
  .description("AI-powered flight ticket finder")
  .version("1.0.0")
  .argument("[criteria]", "Plain English search criteria")
  .action(async (criteria?: string) => {
    if (!criteria) {
      criteria = (await interactivePrompt()) ?? undefined;
    }

    if (!criteria || !criteria.trim()) {
      console.log("No criteria provided. Exiting.");
      process.exit(1);
    }

    const usingApi = isAmadeusConfigured();
    if (usingApi) {
      console.log(chalk.dim("\nSearching Amadeus API for flights...\n"));
    } else {
      console.log(chalk.dim("\nSearching mock data (run 'tix setup' to enable real flights)...\n"));
    }

    try {
      const results = await scoreFlights(flights, criteria);
      displayResults(results);
      await saveSearch(criteria, results.flights);
    } catch (error) {
      if (error instanceof Error) {
        if (error.message.includes("Rate limit")) {
          console.log(chalk.red("\nRate limit exceeded. Please wait a moment and try again."));
        } else if (error.message.includes("authentication")) {
          console.log(chalk.red(`\n${error.message}`));
          console.log(chalk.dim("Check your credentials with 'tix setup'."));
        } else if (error.message.includes("not configured")) {
          console.log(chalk.yellow(`\n${error.message}`));
        } else {
          console.log(chalk.red(`\nError: ${error.message}`));
        }
      } else {
        console.log(chalk.red("\nAn unexpected error occurred."));
      }
      process.exit(1);
    }
  });

program
  .command("history")
  .description("List past searches")
  .action(async () => {
    const entries = await listHistory();
    if (entries.length === 0) {
      console.log(chalk.yellow("No history found."));
      return;
    }
    console.log(chalk.bold("\nSearch History\n"));
    for (const entry of entries) {
      const date = new Date(entry.timestamp).toLocaleString();
      console.log(chalk.cyan(date));
      console.log(`  ${entry.criteria}`);
      console.log(chalk.dim(`  ${entry.flightCount} flights scored\n`));
    }
  });

program
  .command("setup")
  .description("Configure API keys and settings")
  .action(async () => {
    console.log(chalk.bold("\nTix Setup\n"));

    console.log("Enter your Anthropic API key:");
    console.log(chalk.dim("(Get one at https://console.anthropic.com/)\n"));
    const anthropicKey = await readLine();

    console.log("\nEnter your Amadeus Client ID:");
    console.log(chalk.dim("(Get one at https://developers.amadeus.com/)\n"));
    const amadeusClientId = await readLine();

    console.log("\nEnter your Amadeus Client Secret:\n");
    const amadeusClientSecret = await readLine();

    const config: Record<string, string> = {};
    if (anthropicKey.trim()) {
      config.ANTHROPIC_API_KEY = anthropicKey.trim();
    }
    if (amadeusClientId.trim()) {
      config.AMADEUS_CLIENT_ID = amadeusClientId.trim();
    }
    if (amadeusClientSecret.trim()) {
      config.AMADEUS_CLIENT_SECRET = amadeusClientSecret.trim();
    }

    if (Object.keys(config).length === 0) {
      console.log(chalk.yellow("No credentials provided. Setup cancelled."));
      return;
    }

    await saveConfig(config);
    console.log(chalk.green("\n✓ Configuration saved to ~/.tix"));

    if (!config.AMADEUS_CLIENT_ID || !config.AMADEUS_CLIENT_SECRET) {
      console.log(
        chalk.yellow(
          "\nNote: Amadeus credentials not set. Using mock flight data."
        )
      );
      console.log(
        chalk.dim("For real flight search, add Amadeus credentials.")
      );
    }
  });

async function interactivePrompt(): Promise<string | null> {
  console.log("\nExamples:");
  console.log('  "Under $500 to Tokyo, prefer morning flights"');
  console.log('  "Cheapest flight to London, okay with 1 layover"\n');
  console.log(chalk.dim("Enter criteria (Shift+Enter for newline, Enter to submit)"));
  console.log(chalk.dim("Type 'h' to browse history\n"));

  const initial = await readMultilineInput();
  
  if (initial.toLowerCase() === "h") {
    return await browseHistory();
  }
  
  return initial;
}

async function browseHistory(): Promise<string | null> {
  const entries = await listHistory();
  
  if (entries.length === 0) {
    console.log(chalk.yellow("\nNo history found. Enter new criteria:\n"));
    return await readMultilineInput();
  }
  
  const displayEntries = entries.slice(0, 10);
  console.log(chalk.bold("\nRecent searches:\n"));
  
  displayEntries.forEach((entry, i) => {
    const preview = entry.criteria.length > 60 
      ? entry.criteria.slice(0, 60) + "..." 
      : entry.criteria;
    const date = new Date(entry.timestamp).toLocaleDateString();
    console.log(`  ${chalk.cyan(i + 1)}. ${preview} ${chalk.dim(`(${date})`)}`);
  });
  
  console.log(chalk.dim("\nEnter number to select, or type new criteria:\n"));
  
  const selection = await readMultilineInput();
  const num = parseInt(selection, 10);
  
  if (num >= 1 && num <= displayEntries.length) {
    const selected = displayEntries[num - 1];
    console.log(chalk.green(`\nUsing: "${selected.criteria}"\n`));
    console.log(chalk.dim("Press Enter to use as-is, or add more criteria (Shift+Enter for newline):\n"));
    
    const additional = await readMultilineInput();
    if (additional.trim()) {
      return selected.criteria + "\n" + additional;
    }
    return selected.criteria;
  }
  
  return selection;
}

async function readLine(): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    rl.question("", (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

program.parse();

