import { describe, it, expect } from "vitest";
import { systemPrompt, buildUserPrompt } from "./prompt.js";

describe("systemPrompt", () => {
  it("contains scoring rules", () => {
    expect(systemPrompt).toContain("Scoring Rules");
    expect(systemPrompt).toContain("score");
    expect(systemPrompt).toContain("0-100");
  });

  it("specifies JSON response format", () => {
    expect(systemPrompt).toContain("JSON");
    expect(systemPrompt).toContain("reasoning");
  });
});

describe("buildUserPrompt", () => {
  const mockFlights = [
    { id: "UA101", airline: "United", price: 500 },
    { id: "AA202", airline: "American", price: 420 },
  ];

  it("includes criteria in output", () => {
    const criteria = "cheap flights to Tokyo";
    const result = buildUserPrompt(criteria, mockFlights);
    expect(result).toContain(criteria);
  });

  it("includes JSON-stringified flights", () => {
    const result = buildUserPrompt("test", mockFlights);
    expect(result).toContain('"UA101"');
    expect(result).toContain('"United"');
    expect(result).toContain("500");
  });

  it("formats flights with indentation", () => {
    const result = buildUserPrompt("test", mockFlights);
    expect(result).toContain(JSON.stringify(mockFlights, null, 2));
  });
});

