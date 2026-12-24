import { Injectable } from "@nestjs/common";
import { RowDataPacket } from "mysql2";
import { metrics, trace } from "@opentelemetry/api";
import { DbService } from "../db/db.service";
import { ApiError } from "../common/api-error";
import { TokenService } from "../auth/token.service";
import { verifyPassword, hashPassword } from "../auth/password";
import { BookingClient } from "../clients/booking.client";
import { TIERS, toTierSummary, type TierId } from "./tiers";
import { newActivityId } from "../common/ids";

type MemberRow = RowDataPacket & {
  member_id: string;
  title: string;
  first_name: string;
  last_name: string;
  email: string;
  password_hash: string;
  tier: TierId;
  miles_balance: number;
  tier_miles: number;
  member_since: string;
};

type ActivityRow = RowDataPacket & {
  activity_id: string;
  activity_date: Date | string;
  type: string;
  description: string;
  miles: number;
  pnr: string | null;
};

const meter = metrics.getMeter("loyalty-svc");
const loginCounter = meter.createCounter("loyalty.logins");
const milesAccruedCounter = meter.createCounter("loyalty.miles.accrued");

@Injectable()
export class MembersService {
  public constructor(
    private readonly db: DbService,
    private readonly tokenService: TokenService,
    private readonly bookingClient: BookingClient
  ) {}

  public async login(memberId: string, password: string): Promise<Record<string, unknown>> {
    const member = await this.findMember(memberId);
    if (!member || !verifyPassword(password, member.password_hash)) {
      loginCounter.add(1, { result: "failure" });
      throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid member ID or password");
    }

    const span = trace.getActiveSpan();
    span?.setAttribute("member.id", member.member_id);
    span?.setAttribute("member.tier", member.tier);
    span?.setAttribute("member.email", member.email);

    const token = this.tokenService.sign(member.member_id, member.tier);
    loginCounter.add(1, { result: "success", "member.tier": member.tier });
    return {
      token: token.token,
      expiresAt: token.expiresAt,
      member: this.toMemberDto(member)
    };
  }

  public async getMember(memberId: string): Promise<Record<string, unknown>> {
    const member = await this.findMember(memberId);
    if (!member) {
      throw new ApiError(401, "UNAUTHORIZED", "Member does not exist");
    }

    const span = trace.getActiveSpan();
    span?.setAttribute("member.id", member.member_id);
    span?.setAttribute("member.tier", member.tier);

    return this.toMemberDto(member);
  }

  public async getActivity(memberId: string, limit: number): Promise<Record<string, unknown>> {
    await this.ensureMemberExists(memberId);
    const rows = await this.db.query<ActivityRow[]>(
      `SELECT activity_id, activity_date, type, description, miles, pnr
       FROM miles_activity
       WHERE member_id = ?
       ORDER BY activity_date DESC
       LIMIT ?`,
      [memberId, limit]
    );
    return {
      activity: rows.map((row) => ({
        activityId: row.activity_id,
        date: new Date(row.activity_date).toISOString(),
        type: row.type,
        description: row.description,
        miles: row.miles,
        pnr: row.pnr
      }))
    };
  }

  public async getTrips(memberId: string): Promise<Record<string, unknown>> {
    await this.ensureMemberExists(memberId);
    const trips = await this.bookingClient.getTrips(memberId);
    return { trips };
  }

  public tiers(): Record<string, unknown> {
    return {
      tiers: TIERS.map((tier) => ({ id: tier.id, name: tier.name, threshold: tier.threshold }))
    };
  }

  public async accrue(payload: {
    memberId: string;
    pnr: string;
    flightNo: string;
    origin: string;
    destination: string;
    cabin: string;
    fareFamily: string;
    miles: number;
  }): Promise<Record<string, unknown>> {
    const member = await this.findMember(payload.memberId);
    if (!member) {
      throw new ApiError(404, "MEMBER_NOT_FOUND", `Member ${payload.memberId} was not found`);
    }

    const activityId = newActivityId();
    const now = new Date();
    const description = `Flight ${payload.flightNo} ${payload.origin}-${payload.destination} ${payload.cabin} ${payload.fareFamily}`;
    await this.db.transaction(async (conn) => {
      await conn.execute(
        `UPDATE members
         SET miles_balance = miles_balance + ?, tier_miles = tier_miles + ?, updated_at = ?
         WHERE member_id = ?`,
        [payload.miles, payload.miles, now, payload.memberId]
      );
      await conn.execute(
        `INSERT INTO miles_activity(activity_id, member_id, activity_date, type, description, miles, pnr)
         VALUES(?, ?, ?, 'ACCRUAL', ?, ?, ?)`,
        [activityId, payload.memberId, now, description, payload.miles, payload.pnr]
      );
    });

    milesAccruedCounter.add(payload.miles, { "member.tier": member.tier });

    const updated = await this.findMember(payload.memberId);
    return {
      activityId,
      memberId: payload.memberId,
      milesBalance: updated?.miles_balance ?? member.miles_balance + payload.miles
    };
  }

  public async seed(payload: {
    members: Array<{
      memberId: string;
      title: string;
      firstName: string;
      lastName: string;
      email: string;
      password: string;
      tier: TierId;
      milesBalance: number;
      tierMiles: number;
      memberSince: string;
    }>;
    activity: Array<{
      activityId: string;
      memberId: string;
      date: string;
      type: string;
      description: string;
      miles: number;
      pnr: string | null;
    }>;
  }): Promise<Record<string, number>> {
    const now = new Date();
    const membersById = new Set(payload.members.map((member) => member.memberId));

    await this.db.transaction(async (conn) => {
      for (const member of payload.members) {
        await conn.execute(
          `INSERT INTO members
             (member_id, title, first_name, last_name, email, password_hash, tier, miles_balance, tier_miles, member_since, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             title = VALUES(title),
             first_name = VALUES(first_name),
             last_name = VALUES(last_name),
             email = VALUES(email),
             password_hash = VALUES(password_hash),
             tier = VALUES(tier),
             miles_balance = VALUES(miles_balance),
             tier_miles = VALUES(tier_miles),
             member_since = VALUES(member_since),
             updated_at = VALUES(updated_at)`,
          [
            member.memberId,
            member.title,
            member.firstName,
            member.lastName,
            member.email,
            hashPassword(member.password),
            member.tier,
            member.milesBalance,
            member.tierMiles,
            member.memberSince,
            now,
            now
          ]
        );
      }

      for (const memberId of membersById) {
        await conn.execute("DELETE FROM miles_activity WHERE member_id = ?", [memberId]);
      }

      for (const item of payload.activity) {
        const activityDate = new Date(item.date);
        if (Number.isNaN(activityDate.getTime())) {
          throw new ApiError(400, "VALIDATION_ERROR", `Invalid activity date: ${item.date}`);
        }
        await conn.execute(
          `INSERT INTO miles_activity(activity_id, member_id, activity_date, type, description, miles, pnr)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            item.activityId,
            item.memberId,
            activityDate,
            item.type,
            item.description,
            item.miles,
            item.pnr
          ]
        );
      }
    });

    return { members: payload.members.length, activity: payload.activity.length };
  }

  private async ensureMemberExists(memberId: string): Promise<void> {
    const member = await this.findMember(memberId);
    if (!member) {
      throw new ApiError(401, "UNAUTHORIZED", "Member does not exist");
    }
  }

  private async findMember(memberId: string): Promise<MemberRow | null> {
    const rows = await this.db.query<MemberRow[]>(
      `SELECT member_id, title, first_name, last_name, email, password_hash, tier, miles_balance, tier_miles, member_since
       FROM members WHERE member_id = ?`,
      [memberId]
    );
    return rows[0] ?? null;
  }

  private toMemberDto(row: MemberRow): Record<string, unknown> {
    const tier = toTierSummary(row.tier, row.tier_miles);
    return {
      memberId: row.member_id,
      title: row.title,
      firstName: row.first_name,
      lastName: row.last_name,
      email: row.email,
      tier: row.tier,
      tierName: tier.tierName,
      milesBalance: row.miles_balance,
      tierMiles: row.tier_miles,
      nextTier: tier.nextTier,
      tierMilesToNext: tier.tierMilesToNext,
      memberSince: new Date(row.member_since).toISOString().slice(0, 10)
    };
  }
}
