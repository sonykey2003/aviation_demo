import { Injectable } from "@nestjs/common";
import { RowDataPacket } from "mysql2";
import { metrics, trace } from "@opentelemetry/api";
import { DbService } from "../db/db.service";
import { ApiError } from "../common/api-error";
import { BookingClient } from "../clients/booking.client";
import { newActivityId, newRedemptionId } from "../common/ids";

type MemberBalanceRow = RowDataPacket & { miles_balance: number; tier: string };
type BookingShape = Record<string, unknown> & {
  pnr?: string;
  milesUsed?: number;
  payment?: { method?: string };
  segments?: Array<{ segmentId?: string; cabin?: string }>;
  passengers?: Array<{ memberId?: string | null }>;
};

const meter = metrics.getMeter("loyalty-svc");
const milesRedeemedCounter = meter.createCounter("loyalty.miles.redeemed");

const UPGRADE_COST: Record<string, number> = {
  premium_economy: 15000,
  business: 35000,
  first: 60000
};

const NEXT_CABIN: Record<string, string> = {
  economy: "premium_economy",
  premium_economy: "business",
  business: "first"
};

@Injectable()
export class RedemptionsService {
  public constructor(
    private readonly db: DbService,
    private readonly bookingClient: BookingClient
  ) {}

  public async redeem(memberId: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
    const type = body.type;
    if (type === "award-flight") {
      return this.redeemAward(memberId, body);
    }
    if (type === "upgrade") {
      return this.redeemUpgrade(memberId, body);
    }
    throw new ApiError(400, "VALIDATION_ERROR", "Unknown redemption type");
  }

  private async redeemAward(memberId: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
    const expectedMiles = Number(body.expectedMiles);
    if (!Number.isFinite(expectedMiles) || expectedMiles <= 0) {
      throw new ApiError(400, "VALIDATION_ERROR", "expectedMiles must be a positive number");
    }

    await this.ensureBalance(memberId, expectedMiles);

    const segments = body.segments;
    const passengers = body.passengers;
    const contact = body.contact;
    if (!Array.isArray(segments) || !Array.isArray(passengers) || !contact) {
      throw new ApiError(400, "VALIDATION_ERROR", "segments, passengers and contact are required");
    }

    const bookingPayload = {
      segments,
      passengers,
      contact,
      payment: { method: "miles", memberId, milesAmount: expectedMiles },
      channel: body.channel ?? "web"
    };

    const booking = await this.bookingClient.createBooking(bookingPayload);
    const milesDebited = Number(booking.milesUsed ?? expectedMiles);
    const pnr = String(booking.pnr ?? "");
    if (!pnr) {
      throw new ApiError(502, "UPSTREAM_ERROR", "booking-svc returned an invalid booking", {
        upstream: "booking-svc"
      });
    }

    const redemptionId = newRedemptionId();
    const activityId = newActivityId();
    const now = new Date();
    const milesBalance = await this.db.transaction(async (conn) => {
      await conn.execute(
        "UPDATE members SET miles_balance = miles_balance - ?, updated_at = ? WHERE member_id = ?",
        [milesDebited, now, memberId]
      );
      await conn.execute(
        `INSERT INTO redemptions(redemption_id, member_id, type, pnr, miles, status, created_at)
         VALUES(?, ?, 'award-flight', ?, ?, 'CONFIRMED', ?)`,
        [redemptionId, memberId, pnr, milesDebited, now]
      );
      await conn.execute(
        `INSERT INTO miles_activity(activity_id, member_id, activity_date, type, description, miles, pnr)
         VALUES(?, ?, ?, 'REDEMPTION', ?, ?, ?)`,
        [
          activityId,
          memberId,
          now,
          `Award flight redemption ${pnr}`,
          -milesDebited,
          pnr
        ]
      );
      const [rows] = await conn.query<RowDataPacket[]>(
        "SELECT miles_balance FROM members WHERE member_id = ?",
        [memberId]
      );
      return Number((rows[0] as MemberBalanceRow).miles_balance);
    });

    milesRedeemedCounter.add(milesDebited);
    this.addSpanAttributes(pnr, milesDebited);

    return {
      redemptionId,
      type: "award-flight",
      status: "CONFIRMED",
      milesDebited,
      milesBalance,
      pnr,
      booking
    };
  }

  private async redeemUpgrade(memberId: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
    const pnr = String(body.pnr ?? "").trim().toUpperCase();
    const toCabin = String(body.toCabin ?? "");
    if (!pnr || !toCabin) {
      throw new ApiError(400, "VALIDATION_ERROR", "pnr and toCabin are required");
    }

    const trips = await this.bookingClient.getTrips(memberId);
    const booking = trips.find((trip) => String(trip.pnr ?? "") === pnr) as BookingShape | undefined;
    if (!booking) {
      throw new ApiError(404, "BOOKING_NOT_FOUND", `No booking found for PNR ${pnr}`);
    }

    if (booking.payment?.method !== "card") {
      throw new ApiError(409, "FARE_CHANGED", "Only card-paid bookings can be upgraded with miles");
    }

    const firstSegment = booking.segments?.find((segment) => segment.segmentId === "S1") ?? booking.segments?.[0];
    const currentCabin = String(firstSegment?.cabin ?? "");
    const expected = NEXT_CABIN[currentCabin];
    if (!expected || expected !== toCabin) {
      throw new ApiError(400, "VALIDATION_ERROR", "toCabin must be the next cabin above current");
    }

    const cost = UPGRADE_COST[toCabin];
    if (!cost) {
      throw new ApiError(400, "VALIDATION_ERROR", "Unsupported upgrade cabin");
    }

    await this.ensureBalance(memberId, cost);
    const updatedBooking = await this.bookingClient.patchBookingCabin(pnr, toCabin);
    const redemptionId = newRedemptionId();
    const activityId = newActivityId();
    const now = new Date();

    const milesBalance = await this.db.transaction(async (conn) => {
      await conn.execute(
        "UPDATE members SET miles_balance = miles_balance - ?, updated_at = ? WHERE member_id = ?",
        [cost, now, memberId]
      );
      await conn.execute(
        `INSERT INTO redemptions(redemption_id, member_id, type, pnr, miles, status, created_at)
         VALUES(?, ?, 'upgrade', ?, ?, 'CONFIRMED', ?)`,
        [redemptionId, memberId, pnr, cost, now]
      );
      await conn.execute(
        `INSERT INTO miles_activity(activity_id, member_id, activity_date, type, description, miles, pnr)
         VALUES(?, ?, ?, 'REDEMPTION', ?, ?, ?)`,
        [activityId, memberId, now, `Upgrade redemption ${pnr} to ${toCabin}`, -cost, pnr]
      );
      const [rows] = await conn.query<RowDataPacket[]>(
        "SELECT miles_balance FROM members WHERE member_id = ?",
        [memberId]
      );
      return Number((rows[0] as MemberBalanceRow).miles_balance);
    });

    milesRedeemedCounter.add(cost);
    this.addSpanAttributes(pnr, cost);

    return {
      redemptionId,
      type: "upgrade",
      status: "CONFIRMED",
      milesDebited: cost,
      milesBalance,
      pnr,
      booking: updatedBooking
    };
  }

  private async ensureBalance(memberId: string, needed: number): Promise<void> {
    const rows = await this.db.query<MemberBalanceRow[]>(
      "SELECT miles_balance, tier FROM members WHERE member_id = ?",
      [memberId]
    );
    if (!rows[0]) {
      throw new ApiError(401, "UNAUTHORIZED", "Member does not exist");
    }
    if (rows[0].miles_balance < needed) {
      throw new ApiError(409, "INSUFFICIENT_MILES", "Insufficient StraitsMiles balance");
    }
  }

  private addSpanAttributes(pnr: string, miles: number): void {
    const span = trace.getActiveSpan();
    span?.setAttribute("booking.pnr", pnr);
    span?.setAttribute("loyalty.miles", miles);
  }
}
