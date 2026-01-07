import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createKeypressHandler, KeypressState } from "./input.js";

describe("createKeypressHandler", () => {
  let state: KeypressState;
  let onSubmit: ReturnType<typeof vi.fn>;
  let onOutput: ReturnType<typeof vi.fn>;
  let onExit: ReturnType<typeof vi.fn>;
  let handler: ReturnType<typeof createKeypressHandler>;

  beforeEach(() => {
    vi.useFakeTimers();
    state = {
      buffer: "",
      cursorPos: 0,
      submitTimeout: null,
      pendingNewline: false,
    };
    onSubmit = vi.fn();
    onOutput = vi.fn();
    onExit = vi.fn();
    handler = createKeypressHandler(state, onSubmit, onOutput, onExit);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("basic typing", () => {
    it("appends characters to buffer", () => {
      handler("h", { name: "h" });
      handler("i", { name: "i" });

      expect(state.buffer).toBe("hi");
      expect(state.cursorPos).toBe(2);
      expect(onOutput).toHaveBeenCalledWith("h");
      expect(onOutput).toHaveBeenCalledWith("i");
    });

    it("handles backspace", () => {
      handler("a", { name: "a" });
      handler("b", { name: "b" });
      handler(undefined, { name: "backspace" });

      expect(state.buffer).toBe("a");
      expect(state.cursorPos).toBe(1);
    });

    it("backspace does nothing on empty buffer", () => {
      handler(undefined, { name: "backspace" });

      expect(state.buffer).toBe("");
      expect(state.cursorPos).toBe(0);
    });
  });

  describe("enter to submit", () => {
    it("submits after timeout when Enter pressed", () => {
      handler("t", { name: "t" });
      handler("e", { name: "e" });
      handler("s", { name: "s" });
      handler("t", { name: "t" });
      handler(undefined, { name: "return" });

      expect(onSubmit).not.toHaveBeenCalled();

      vi.advanceTimersByTime(50);

      expect(onSubmit).toHaveBeenCalledWith("test");
    });

    it("shift+enter adds newline without submitting", () => {
      handler("l", { name: "l" });
      handler("i", { name: "i" });
      handler("n", { name: "n" });
      handler("e", { name: "e" });
      handler("1", { name: "1" });
      handler(undefined, { name: "return", shift: true });
      handler("l", { name: "l" });
      handler("i", { name: "i" });
      handler("n", { name: "n" });
      handler("e", { name: "e" });
      handler("2", { name: "2" });

      expect(state.buffer).toBe("line1\nline2");
      expect(onSubmit).not.toHaveBeenCalled();

      handler(undefined, { name: "return" });
      vi.advanceTimersByTime(50);

      expect(onSubmit).toHaveBeenCalledWith("line1\nline2");
    });
  });

  describe("multiline paste detection", () => {
    it("detects paste when characters arrive rapidly after Enter", () => {
      handler("l", { name: "l" });
      handler("i", { name: "i" });
      handler("n", { name: "n" });
      handler("e", { name: "e" });
      handler("1", { name: "1" });
      handler(undefined, { name: "return" });

      vi.advanceTimersByTime(10);
      handler("l", { name: "l" });
      handler("i", { name: "i" });
      handler("n", { name: "n" });
      handler("e", { name: "e" });
      handler("2", { name: "2" });

      expect(state.buffer).toBe("line1\nline2");
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it("handles multiple newlines in pasted content", () => {
      handler("a", { name: "a" });
      handler(undefined, { name: "return" });
      vi.advanceTimersByTime(5);
      handler("b", { name: "b" });
      handler(undefined, { name: "return" });
      vi.advanceTimersByTime(5);
      handler("c", { name: "c" });

      expect(state.buffer).toBe("a\nb\nc");
    });

    it("submits if no characters arrive within timeout", () => {
      handler("s", { name: "s" });
      handler("i", { name: "i" });
      handler("n", { name: "n" });
      handler("g", { name: "g" });
      handler("l", { name: "l" });
      handler("e", { name: "e" });
      handler(undefined, { name: "return" });

      vi.advanceTimersByTime(49);
      expect(onSubmit).not.toHaveBeenCalled();

      vi.advanceTimersByTime(2);
      expect(onSubmit).toHaveBeenCalledWith("single");
    });
  });

  describe("ctrl+c exit", () => {
    it("calls onExit when ctrl+c pressed", () => {
      handler("t", { name: "t" });
      handler(undefined, { name: "c", ctrl: true });

      expect(onExit).toHaveBeenCalled();
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });

  describe("ctrl+u clear line", () => {
    it("clears current line content", () => {
      handler("h", { name: "h" });
      handler("e", { name: "e" });
      handler("l", { name: "l" });
      handler("l", { name: "l" });
      handler("o", { name: "o" });
      handler(undefined, { name: "u", ctrl: true });

      expect(state.buffer).toBe("");
      expect(state.cursorPos).toBe(0);
    });
  });
});

