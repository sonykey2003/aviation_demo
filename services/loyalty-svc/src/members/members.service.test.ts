import { MembersService } from "./members.service";

describe("MembersService seed activity dates", () => {
  test("converts ISO-8601 Z timestamps to Date for MySQL DATETIME insert", async () => {
    const execute = jest.fn().mockResolvedValue(undefined);
    const db = {
      query: jest.fn().mockResolvedValue([]),
      transaction: jest.fn(async (work: (conn: { execute: typeof execute }) => Promise<void>) =>
        work({ execute })
      )
    };
    const tokenService = { sign: jest.fn() };
    const bookingClient = { getTrips: jest.fn() };
    const service = new MembersService(db as never, tokenService as never, bookingClient as never);

    await service.seed({
      members: [
        {
          memberId: "SM10000001",
          title: "MS",
          firstName: "Mei Ling",
          lastName: "Tan",
          email: "mei.tan@example.com",
          password: "Straits2026!",
          tier: "navigator",
          milesBalance: 128450,
          tierMiles: 62000,
          memberSince: "2019-03-01"
        }
      ],
      activity: [
        {
          activityId: "A0000000000000000000000001",
          memberId: "SM10000001",
          date: "2026-11-02T10:00:00.000Z",
          type: "ACCRUAL",
          description: "Flight SX856 SIN-HKG Economy Standard",
          miles: 1410,
          pnr: null
        }
      ]
    });

    const activityInsert = execute.mock.calls.find((call) =>
      typeof call[0] === "string" && call[0].includes("INSERT INTO miles_activity")
    );
    expect(activityInsert).toBeDefined();
    expect(activityInsert?.[1][2]).toBeInstanceOf(Date);
    expect((activityInsert?.[1][2] as Date).toISOString()).toBe("2026-11-02T10:00:00.000Z");
  });
});
