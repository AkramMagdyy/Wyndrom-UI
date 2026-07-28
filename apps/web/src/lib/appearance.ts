export const APPEARANCE_STORAGE_KEY = "wyndrom-ui.appearance";
export const APPEARANCE_MEDIA_QUERY = "(prefers-color-scheme: dark)";

export type Appearance = "light" | "dark";

export interface AppearanceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const isAppearance = (value: string | null | undefined): value is Appearance =>
  value === "light" || value === "dark";

export const readStoredAppearance = (
  storage: AppearanceStorage
): Appearance | null => {
  const value = storage.getItem(APPEARANCE_STORAGE_KEY);
  return isAppearance(value) ? value : null;
};

export const resolveAppearance = (input: {
  storedAppearance?: Appearance | null;
  prefersDark: boolean;
}): Appearance => {
  if (input.storedAppearance) {
    return input.storedAppearance;
  }

  return input.prefersDark ? "dark" : "light";
};

export const toggleAppearance = (value: Appearance): Appearance =>
  value === "dark" ? "light" : "dark";

export const writeStoredAppearance = (
  storage: AppearanceStorage,
  appearance: Appearance
): void => {
  storage.setItem(APPEARANCE_STORAGE_KEY, appearance);
};
