import { Body, Controller, Get, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { MembersService } from "./members.service";
import { AuthGuard } from "../auth/auth.guard";
import { ApiError } from "../common/api-error";

type AuthRequest = Request & { auth?: { sub: string } };

@Controller("api/loyalty")
export class MembersController {
  public constructor(private readonly membersService: MembersService) {}

  @Post("auth/login")
  public async login(
    @Body() body: { memberId?: string; password?: string }
  ): Promise<Record<string, unknown>> {
    if (!body.memberId || !body.password) {
      throw new ApiError(400, "VALIDATION_ERROR", "memberId and password are required");
    }
    return this.membersService.login(body.memberId, body.password);
  }

  @UseGuards(AuthGuard)
  @Get("me")
  public async me(@Req() req: AuthRequest): Promise<Record<string, unknown>> {
    return this.membersService.getMember(req.auth!.sub);
  }

  @UseGuards(AuthGuard)
  @Get("me/activity")
  public async activity(
    @Req() req: AuthRequest,
    @Query("limit") limitRaw?: string
  ): Promise<Record<string, unknown>> {
    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 20;
    if (!Number.isFinite(limit) || limit < 1 || limit > 100) {
      throw new ApiError(400, "VALIDATION_ERROR", "limit must be between 1 and 100");
    }
    return this.membersService.getActivity(req.auth!.sub, limit);
  }

  @UseGuards(AuthGuard)
  @Get("me/trips")
  public async trips(@Req() req: AuthRequest): Promise<Record<string, unknown>> {
    return this.membersService.getTrips(req.auth!.sub);
  }

  @Get("tiers")
  public tiers(): Record<string, unknown> {
    return this.membersService.tiers();
  }
}
