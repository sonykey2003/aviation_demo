import { Injectable } from "@nestjs/common";
import jwt, { JwtPayload } from "jsonwebtoken";
import { config } from "../config";
import { ApiError } from "../common/api-error";

export type TokenClaims = JwtPayload & {
  sub: string;
  tier: string;
  iss: "straits-air-loyalty";
};

@Injectable()
export class TokenService {
  private secret(): string {
    return process.env.AUTH_TOKEN_SECRET ?? config.authTokenSecret;
  }

  public sign(memberId: string, tier: string): { token: string; expiresAt: string } {
    const secret = this.secret();
    if (!secret || secret.length < 32) {
      throw new ApiError(503, "SERVICE_UNAVAILABLE", "Authentication is not configured");
    }

    const expiresIn = config.authTokenTtlSeconds;
    const token = jwt.sign(
      { sub: memberId, tier, iss: "straits-air-loyalty" },
      secret,
      { algorithm: "HS256", expiresIn }
    );
    const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
    return { token, expiresAt };
  }

  public verify(token: string): TokenClaims {
    const secret = this.secret();
    if (!secret || secret.length < 32) {
      throw new ApiError(503, "SERVICE_UNAVAILABLE", "Authentication is not configured");
    }

    try {
      return jwt.verify(token, secret, {
        algorithms: ["HS256"],
        issuer: "straits-air-loyalty"
      }) as TokenClaims;
    } catch {
      throw new ApiError(401, "UNAUTHORIZED", "Bearer token is invalid or expired");
    }
  }
}
