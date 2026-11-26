import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

import {
  stdin,
  stdout,
} from "node:process";

export function createTerminalPrompt() {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error(
      "An interactive terminal is required.",
    );
  }

  let muted = false;

  const abortController = new AbortController();

  const output = new Writable({
    write(chunk, encoding, callback) {
      if (!muted) {
        stdout.write(chunk, encoding);
      }

      callback();
    },
  });

  const terminal = createInterface({
    input: stdin,
    output,
    terminal: true,
  });

  terminal.on("SIGINT", () => {
    abortController.abort();
  });

  async function ask(
    question: string,
  ): Promise<string> {
    return terminal.question(question, {
      signal: abortController.signal,
    });
  }

  async function askSecret(
    question: string,
  ): Promise<string> {
    stdout.write(question);

    muted = true;

    try {
      return await terminal.question("", {
        signal: abortController.signal,
      });
    } finally {
      muted = false;

      stdout.write("\n");
    }
  }

  function close(): void {
    terminal.close();
  }

  return {
    ask,
    askSecret,
    close,
  };
}