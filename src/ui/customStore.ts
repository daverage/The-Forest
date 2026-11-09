/** Saving the player's Custom intensity dials on the device (never sent anywhere). */
import { DEFAULT_CUSTOM, sanitizeCustom, type CustomIntensity } from "../state/intensity";
import type { KeyValueStore } from "./settings";

const KEY = "the-forest.custom.v1";

export function loadCustom(store: KeyValueStore | null): CustomIntensity {
  try {
    const text = store?.getItem(KEY);
    return sanitizeCustom(text ? JSON.parse(text) : null);
  } catch {
    return { ...DEFAULT_CUSTOM };
  }
}

export function saveCustom(store: KeyValueStore | null, c: CustomIntensity): void {
  try {
    store?.setItem(KEY, JSON.stringify(sanitizeCustom(c)));
  } catch {
    /* blocked storage: the dials last for this visit */
  }
}
