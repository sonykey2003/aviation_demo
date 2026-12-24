import { ErrorFeed } from "./errorsFeed";

describe("ErrorFeed", () => {
  test("stores newest first and caps to 200", () => {
    const feed = new ErrorFeed();
    for (let i = 0; i < 205; i += 1) {
      feed.add({
        time: new Date().toISOString(),
        method: "GET",
        path: `/api/${i}`,
        route: "flights",
        status: 500,
        traceId: null,
        service: "gateway",
        latencyMs: 120,
        chaosScenario: null,
        source: "gateway"
      });
    }
    const list = feed.list(999);
    expect(list.length).toBe(200);
    expect(list[0].path).toContain("/api/204");
  });
});
