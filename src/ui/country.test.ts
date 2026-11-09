import { describe, expect, it } from "vitest";
import { countryFromLocale, detectCountry } from "./country";
import helplines from "./helplines.json";

const known = helplines.countries;

describe("country detection", () => {
  it("reads the region from a language tag, only for countries that have help", () => {
    expect(countryFromLocale("en-GB", known)).toBe("GB");
    expect(countryFromLocale("en_AU", known)).toBe("AU");
    expect(countryFromLocale("fr-CA", known)).toBe("CA");
    expect(countryFromLocale("en-ZA", known)).toBeNull();
    expect(countryFromLocale("en", known)).toBeNull();
    expect(countryFromLocale(undefined, known)).toBeNull();
    expect(countryFromLocale("", known)).toBeNull();
  });

  it("prefers the time zone, falls back to the language, and gives null when unsure", () => {
    expect(detectCountry(["en-US"], "Europe/London", known)).toBe("GB"); // an American-English browser in London
    expect(detectCountry(["en"], "Pacific/Auckland", known)).toBe("NZ");
    expect(detectCountry(["en-IE", "en"], "Europe/Paris", known)).toBe("IE");
    expect(detectCountry(["de-DE"], "Europe/Berlin", known)).toBeNull();
    expect(detectCountry([], undefined, known)).toBeNull();
  });

  it("never names a country that has no entry in helplines.json", () => {
    const only = { GB: { name: "United Kingdom" } };
    expect(detectCountry(["en-AU"], "Australia/Sydney", only)).toBeNull();
  });

  it("every listed country has a verified date, an emergency number and at least one place to talk now", () => {
    for (const [code, c] of Object.entries(known) as Array<[string, { lastVerified: string; emergency: string; talkNow: unknown[] }]>) {
      expect(c.lastVerified, code).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(c.emergency.length, code).toBeGreaterThan(1);
      expect(c.talkNow.length, code).toBeGreaterThan(0);
    }
  });
});
