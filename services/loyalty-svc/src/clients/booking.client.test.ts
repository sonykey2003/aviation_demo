import { BookingClient } from "./booking.client";

describe("BookingClient error mapping", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  test("passes through booking-svc 409 FARE_CHANGED", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({ error: { code: "FARE_CHANGED", message: "Fare changed" } })
    } as never);
    const client = new BookingClient();
    await expect(client.createBooking({})).rejects.toMatchObject({
      status: 409,
      code: "FARE_CHANGED"
    });
  });

  test("maps timeout transport errors to 504 UPSTREAM_TIMEOUT", async () => {
    global.fetch = jest.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    const client = new BookingClient();
    await expect(client.getTrips("SM10000001")).rejects.toMatchObject({
      status: 504,
      code: "UPSTREAM_TIMEOUT"
    });
  });
});
