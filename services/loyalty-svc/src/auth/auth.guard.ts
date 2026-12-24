import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Request } from "express";
import { TokenClaims, TokenService } from "./token.service";
import { ApiError } from "../common/api-error";

type AuthenticatedRequest = Request & { auth?: TokenClaims };

@Injectable()
export class AuthGuard implements CanActivate {
  public constructor(private readonly tokenService: TokenService) {}

  public canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      throw new ApiError(401, "UNAUTHORIZED", "Bearer token is required");
    }

    const claims = this.tokenService.verify(header.slice("Bearer ".length).trim());
    request.auth = claims;
    return true;
  }
}
