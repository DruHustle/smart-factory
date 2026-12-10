import { describe, expect, it } from "vitest";
import { canonicalFactoryOrigin, factoryAppOrigin } from "./appOrigin";

describe("Factory address in account messages", () => {
  it("uses the configured HTTPS dashboard origin", () => {
    expect(
      factoryAppOrigin({ ALLOWED_ORIGIN: "https://factory.example.test" }),
    ).toBe("https://factory.example.test");
    expect(
      factoryAppOrigin({
        PASSWORD_RESET_ORIGIN: "https://reset.example.test/",
        ALLOWED_ORIGIN: "https://factory.example.test",
      }),
    ).toBe("https://reset.example.test");
  });

  it("takes the first usable entry of a comma-separated allowlist", () => {
    expect(
      factoryAppOrigin({
        ALLOWED_ORIGIN:
          "not a url, https://factory.example.test ,https://b.test",
      }),
    ).toBe("https://factory.example.test");
  });

  it("never links to plain HTTP, paths or a missing value", () => {
    for (const ALLOWED_ORIGIN of [
      undefined,
      "",
      "http://factory.example.test",
      "https://factory.example.test/login",
    ])
      expect(factoryAppOrigin({ ALLOWED_ORIGIN })).toBe(canonicalFactoryOrigin);
  });
});
