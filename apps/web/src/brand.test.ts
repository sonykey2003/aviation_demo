import { describe, expect, it } from "vitest";
import { brand } from "./brand";
import { applyBrandTheme } from "./theme/applyBrandTheme";

describe("applyBrandTheme", () => {
  it("sets CSS variables from brand config", () => {
    applyBrandTheme();
    expect(document.documentElement.style.getPropertyValue("--color-primary")).toBe(
      brand.colors.primary
    );
  });
});
