import { hashPassword, verifyPassword } from "./password";

describe("password helpers", () => {
  test("hashes and verifies", () => {
    const encoded = hashPassword("Straits2026!");
    expect(encoded.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("Straits2026!", encoded)).toBe(true);
    expect(verifyPassword("wrong-password", encoded)).toBe(false);
  });
});
