import { unstable_cache } from "next/cache";
import { getSettings } from "./settings";

export const SETTINGS_TAG = "settings";

/** Settings for rendering pages (cached; revalidated when staff save settings). */
export const getCachedSettings = unstable_cache(getSettings, ["store-settings"], { tags: [SETTINGS_TAG], revalidate: 600 });
