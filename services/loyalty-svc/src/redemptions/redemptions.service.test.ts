import { ApiError } from "../common/api-error";
import { RedemptionsService } from "./redemptions.service";

type MockConn = {
  execute: jest.Mock<Promise<unknown>, unknown[]>;
  query: jest.Mock<Promise<[Array<{ miles_balance: number }>]>, unknown[]>;
};

function createService(options?: {
  balance?: number;
  trips?: Array<Record<string, unknown>>;
  bookingResponse?: Record<string, unknown>;
  createBookingError?: Error;
}) {
  const conn: MockConn = {
    execute: jest.fn().mockResolvedValue(undefined),
    query: jest.fn().mockResolvedValue([[{ miles_balance: 36050 }]])
  };
  const db = {
    query: jest
      .fn()
      .mockResolvedValue([{ miles_balance: options?.balance ?? 100000, tier: "navigator" }]),
    transaction: jest.fn(async (work: (c: MockConn) => Promise<number>) => work(conn))
  };
  const bookingClient = {
    getTrips: jest.fn().mockResolvedValue(options?.trips ?? []),
    createBooking: options?.createBookingError
      ? jest.fn().mockRejectedValue(options.createBookingError)
      : jest
          .fn()
          .mockResolvedValue(options?.bookingResponse ?? { pnr: "Q4M8ZT", milesUsed: 92400 }),
    patchBookingCabin: jest.fn().mockResolvedValue({ pnr: "K7Q2XZ" })
  };
  return {
    service: new RedemptionsService(db as never, bookingClient as never),
    db,
    bookingClient
  };
}

describe("RedemptionsService", () => {
  test("does not call booking when miles are insufficient", async () => {
    const { service, bookingClient } = createService({ balance: 1000 });
    await expect(
      service.redeem("SM10000001", {
        type: "award-flight",
        expectedMiles: 92400,
        segments: [{ flightNo: "SX318" }],
        passengers: [{ type: "adult" }],
        contact: { email: "mei@example.com" }
      })
    ).rejects.toMatchObject({ code: "INSUFFICIENT_MILES" });
    expect(bookingClient.createBooking).not.toHaveBeenCalled();
  });

  test("debits miles after successful award booking", async () => {
    const { service, bookingClient } = createService({
      balance: 128450,
      bookingResponse: { pnr: "Q4M8ZT", milesUsed: 92400 }
    });
    const result = await service.redeem("SM10000001", {
      type: "award-flight",
      expectedMiles: 92400,
      segments: [{ flightNo: "SX318" }],
      passengers: [{ type: "adult" }],
      contact: { email: "mei@example.com", phone: "+65 8000 0001" },
      channel: "web"
    });
    expect(result).toMatchObject({
      type: "award-flight",
      status: "CONFIRMED",
      pnr: "Q4M8ZT",
      milesDebited: 92400
    });
    expect(bookingClient.createBooking).toHaveBeenCalledTimes(1);
  });

  test("passes through booking fare mismatch", async () => {
    const { service } = createService({
      balance: 128450,
      createBookingError: new ApiError(409, "FARE_CHANGED", "Fare changed")
    });
    await expect(
      service.redeem("SM10000001", {
        type: "award-flight",
        expectedMiles: 92400,
        segments: [{ flightNo: "SX318" }],
        passengers: [{ type: "adult" }],
        contact: { email: "mei@example.com" }
      })
    ).rejects.toMatchObject({ code: "FARE_CHANGED" });
  });

  test("enforces next-cabin rule and upgrade cost", async () => {
    const { service, bookingClient } = createService({
      balance: 50000,
      trips: [
        {
          pnr: "K7Q2XZ",
          payment: { method: "card" },
          segments: [{ segmentId: "S1", cabin: "economy" }]
        }
      ]
    });
    const result = await service.redeem("SM10000001", {
      type: "upgrade",
      pnr: "K7Q2XZ",
      toCabin: "premium_economy"
    });
    expect(result).toMatchObject({
      type: "upgrade",
      milesDebited: 15000,
      pnr: "K7Q2XZ"
    });
    expect(bookingClient.patchBookingCabin).toHaveBeenCalledWith("K7Q2XZ", "premium_economy");
  });
});
