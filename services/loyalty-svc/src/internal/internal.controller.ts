import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { MembersService } from "../members/members.service";
import { AdminTokenGuard } from "./admin-token.guard";
import { ApiError } from "../common/api-error";

@Controller("internal")
export class InternalController {
  public constructor(private readonly membersService: MembersService) {}

  @Post("loyalty/accruals")
  public async accrual(
    @Body()
    body: {
      memberId?: string;
      pnr?: string;
      flightNo?: string;
      origin?: string;
      destination?: string;
      cabin?: string;
      fareFamily?: string;
      miles?: number;
    }
  ): Promise<Record<string, unknown>> {
    const required = [
      body.memberId,
      body.pnr,
      body.flightNo,
      body.origin,
      body.destination,
      body.cabin,
      body.fareFamily
    ];
    if (required.some((value) => !value) || typeof body.miles !== "number" || body.miles <= 0) {
      throw new ApiError(400, "VALIDATION_ERROR", "Invalid accrual payload");
    }
    return this.membersService.accrue({
      memberId: body.memberId!,
      pnr: body.pnr!,
      flightNo: body.flightNo!,
      origin: body.origin!,
      destination: body.destination!,
      cabin: body.cabin!,
      fareFamily: body.fareFamily!,
      miles: body.miles
    });
  }

  @Post("admin/seed")
  @UseGuards(AdminTokenGuard)
  public async seed(
    @Body()
    payload: {
      members?: Array<{
        memberId: string;
        title: string;
        firstName: string;
        lastName: string;
        email: string;
        password: string;
        tier: "explorer" | "voyager" | "navigator" | "meridian";
        milesBalance: number;
        tierMiles: number;
        memberSince: string;
      }>;
      activity?: Array<{
        activityId: string;
        memberId: string;
        date: string;
        type: string;
        description: string;
        miles: number;
        pnr: string | null;
      }>;
    }
  ): Promise<Record<string, unknown>> {
    if (!Array.isArray(payload.members) || !Array.isArray(payload.activity)) {
      throw new ApiError(400, "VALIDATION_ERROR", "members and activity arrays are required");
    }
    return this.membersService.seed({
      members: payload.members,
      activity: payload.activity
    });
  }
}
