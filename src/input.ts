import { createInterface, emitKeypressEvents } from "readline";

export interface KeypressEvent {
  name?: string;
  ctrl?: boolean;
  shift?: boolean;
  sequence?: string;
}

export interface KeypressState {
  buffer: string;
  cursorPos: number;
  submitTimeout: ReturnType<typeof setTimeout> | null;
  pendingNewline: boolean;
}

export function createKeypressHandler(
  state: KeypressState,
  onSubmit: (value: string) => void,
  onOutput: (str: string) => void,
  onExit: () => void
) {
  return (str: string | undefined, key: KeypressEvent) => {
    if (state.submitTimeout) {
      clearTimeout(state.submitTimeout);
      state.submitTimeout = null;
      if (state.pendingNewline) {
        state.buffer = state.buffer.slice(0, state.cursorPos) + "\n" + state.buffer.slice(state.cursorPos);
        state.cursorPos++;
        onOutput("\n");
        state.pendingNewline = false;
      }
    }

    if (key.ctrl && key.name === "c") {
      onExit();
      return;
    }

    if (key.name === "return") {
      if (key.shift) {
        state.buffer = state.buffer.slice(0, state.cursorPos) + "\n" + state.buffer.slice(state.cursorPos);
        state.cursorPos++;
        onOutput("\n");
      } else {
        state.pendingNewline = true;
        state.submitTimeout = setTimeout(() => {
          state.pendingNewline = false;
          onSubmit(state.buffer);
        }, 50);
      }
      return;
    }

    if (key.name === "backspace") {
      if (state.cursorPos > 0) {
        const before = state.buffer.slice(0, state.cursorPos - 1);
        const after = state.buffer.slice(state.cursorPos);
        state.buffer = before + after;
        state.cursorPos--;
        onOutput("\b \b");
      }
      return;
    }

    if (key.ctrl && key.name === "u") {
      const lineStart = state.buffer.lastIndexOf("\n", state.cursorPos - 1) + 1;
      state.buffer = state.buffer.slice(0, lineStart) + state.buffer.slice(state.cursorPos);
      state.cursorPos = lineStart;
      onOutput("\r\x1b[K" + state.buffer.slice(lineStart));
      return;
    }

    if (str) {
      state.buffer = state.buffer.slice(0, state.cursorPos) + str + state.buffer.slice(state.cursorPos);
      state.cursorPos += str.length;
      onOutput(str);
    }
  };
}

export async function readMultilineInput(): Promise<string> {
  return new Promise((resolve) => {
    if (!process.stdin.isTTY) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      let data = "";
      rl.on("line", (line) => { data += (data ? "\n" : "") + line; });
      rl.on("close", () => resolve(data));
      return;
    }

    emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();

    const state: KeypressState = {
      buffer: "",
      cursorPos: 0,
      submitTimeout: null,
      pendingNewline: false,
    };

    const cleanup = () => {
      if (state.submitTimeout) clearTimeout(state.submitTimeout);
      process.stdin.setRawMode(false);
      process.stdin.removeAllListeners("keypress");
      process.stdout.write("\n");
    };

    const handler = createKeypressHandler(
      state,
      (value) => { cleanup(); resolve(value); },
      (str) => process.stdout.write(str),
      () => { cleanup(); process.exit(0); }
    );

    process.stdin.on("keypress", handler);
  });
}

