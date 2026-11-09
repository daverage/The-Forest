/**
 * Which country's help to show (GDD: Responsible design → Afterwards). Pure: it only maps what the browser reports
 * (its language and time zone) to a country that has an entry in `helplines.json`. It is a starting point the player
 * can change in a picker, never a certainty, and it is never sent anywhere.
 */
export interface HelpCountries {
  [code: string]: { name: string };
}

/** Time zones that clearly belong to one of the listed countries, for browsers whose language has no region (such as plain "en"). */
const ZONE_TO_COUNTRY: Record<string, string> = {
  "Europe/London": "GB",
  "Europe/Dublin": "IE",
  "Australia/Sydney": "AU",
  "Australia/Melbourne": "AU",
  "Australia/Brisbane": "AU",
  "Australia/Perth": "AU",
  "Australia/Adelaide": "AU",
  "Australia/Hobart": "AU",
  "Australia/Darwin": "AU",
  "Pacific/Auckland": "NZ",
  "America/Toronto": "CA",
  "America/Vancouver": "CA",
  "America/Edmonton": "CA",
  "America/Winnipeg": "CA",
  "America/Halifax": "CA",
  "America/St_Johns": "CA",
  "America/New_York": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Los_Angeles": "US",
  "America/Phoenix": "US",
  "America/Anchorage": "US",
  "Pacific/Honolulu": "US",
};

/** The country code from a language tag like "en-GB" (the region part), if it is one we have help for. */
export function countryFromLocale(locale: string | undefined, known: HelpCountries): string | null {
  const m = /^[a-z]{2,3}[-_]([A-Za-z]{2})\b/.exec(locale ?? "");
  const code = m?.[1].toUpperCase();
  return code && known[code] ? code : null;
}

/** The best guess: the time zone first (it says where the person is, not what language they chose), then the language region. */
export function detectCountry(locales: readonly string[], timeZone: string | undefined, known: HelpCountries): string | null {
  const byZone = timeZone ? ZONE_TO_COUNTRY[timeZone] : undefined;
  if (byZone && known[byZone]) return byZone;
  for (const l of locales) {
    const c = countryFromLocale(l, known);
    if (c) return c;
  }
  return null;
}
