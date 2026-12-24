import { ErrorEvent } from "./types";
import { ApiError } from "./http";
import { randomId } from "./validation";

export class ErrorFeed {
  private readonly events: ErrorEvent[] = [];

  public list(limit: number, since?: string): ErrorEvent[] {
    const parsedLimit = Math.min(Math.max(limit || 50, 1), 200);
    const sinceEpoch = since ? Date.parse(since) : Number.NaN;
    return this.events
      .filter((event) => (Number.isNaN(sinceEpoch) ? true : Date.parse(event.time) >= sinceEpoch))
      .slice(0, parsedLimit);
  }

  public add(event: Omit<ErrorEvent, "id">): ErrorEvent {
    if (JSON.stringify(event).length > 2048) {
      throw new ApiError(400, "VALIDATION_ERROR", "error event payload too large");
    }
    if (!event.method || !event.path || typeof event.status !== "number") {
      throw new ApiError(400, "VALIDATION_ERROR", "invalid error event payload");
    }

    const item: ErrorEvent = {
      ...event,
      id: randomId("err")
    };
    this.events.unshift(item);
    if (this.events.length > 200) {
      this.events.length = 200;
    }
    return item;
  }
}
