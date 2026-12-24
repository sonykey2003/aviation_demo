import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import { ApiError } from "../common/api-error";
import { config } from "../config";

@Injectable()
export class AdminTokenGuard implements CanActivate {
  public canActivate(context: ExecutionContext): boolean {
    if (!config.internalAdminToken) {
      throw new ApiError(
        503,
        "ADMIN_TOKEN_NOT_CONFIGURED",
        "Admin endpoints are disabled because INTERNAL_ADMIN_TOKEN is not set"
      );
    }

    const request = context.switchToHttp().getRequest<{ headers: Record<string, string | undefined> }>();
    const token = request.headers["x-admin-token"];
    if (!token) {
      throw new ApiError(401, "UNAUTHORIZED", "X-Admin-Token is required");
    }

    const expected = Buffer.from(config.internalAdminToken);
    const actual = Buffer.from(token);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw new ApiError(401, "UNAUTHORIZED", "X-Admin-Token is invalid");
    }
    return true;
  }
}
