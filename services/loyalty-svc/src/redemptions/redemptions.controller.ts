import { Body, Controller, Post, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { AuthGuard } from "../auth/auth.guard";
import { RedemptionsService } from "./redemptions.service";

type AuthRequest = Request & { auth?: { sub: string } };

@Controller("api/loyalty/me")
@UseGuards(AuthGuard)
export class RedemptionsController {
  public constructor(private readonly redemptionsService: RedemptionsService) {}

  @Post("redemptions")
  public async redeem(
    @Req() req: AuthRequest,
    @Body() body: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    return this.redemptionsService.redeem(req.auth!.sub, body);
  }
}
