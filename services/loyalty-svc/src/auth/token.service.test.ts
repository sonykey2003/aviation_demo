import { TokenService } from "./token.service";

describe("TokenService", () => {
  const originalSecret = process.env.AUTH_TOKEN_SECRET;

  afterEach(() => {
    process.env.AUTH_TOKEN_SECRET = originalSecret;
  });

  test("signs and verifies claims", () => {
    process.env.AUTH_TOKEN_SECRET = "abcdefghijklmnopqrstuvwxyz0123456789";
    const svc = new TokenService();
    const signed = svc.sign("SM10000001", "navigator");
    const claims = svc.verify(signed.token);
    expect(claims.sub).toBe("SM10000001");
    expect(claims.tier).toBe("navigator");
    expect(new Date(signed.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });
});
