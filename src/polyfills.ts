import "react-native-get-random-values";
import "react-native-url-polyfill/auto";
import "fast-text-encoding";
import "event-target-polyfill";
import { ReadableStream } from "web-streams-polyfill";

const g = globalThis as Record<string, unknown>;
if (!g.ReadableStream) g.ReadableStream = ReadableStream;
if (!g.CustomEvent) {
  g.CustomEvent = class CustomEvent<T = unknown> extends Event {
    readonly detail: T | null;
    constructor(type: string, init: CustomEventInit<T> = {}) {
      super(type, init);
      this.detail = init.detail ?? null;
    }
  };
}
