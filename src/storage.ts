import { cloneDefaultModel } from "./detector/learn";
import type { Model } from "./detector/score";

export type Mode = "hide" | "blur";

export interface Settings {
  enabled: boolean;
  /** 0..100, higher flags more posts. */
  sensitivity: number;
  mode: Mode;
  /** Show a small score chip on every post, not just flagged ones. */
  showScores: boolean;
  sites: { linkedin: boolean; x: boolean };
}

export interface Stored {
  settings: Settings;
  model: Model;
  feedbackCount: number;
  totalHidden: number;
  /** Hashes of posts the user explicitly labelled. Value: true = AI, false = not AI. */
  overrides: Record<string, boolean>;
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  sensitivity: 50,
  mode: "hide",
  showScores: false,
  sites: { linkedin: true, x: true },
};

const MAX_OVERRIDES = 2000;

export async function load(): Promise<Stored> {
  const raw = (await chrome.storage.local.get(null)) as Partial<Stored>;
  return {
    settings: { ...DEFAULT_SETTINGS, ...raw.settings, sites: { ...DEFAULT_SETTINGS.sites, ...raw.settings?.sites } },
    model: raw.model ?? cloneDefaultModel(),
    feedbackCount: raw.feedbackCount ?? 0,
    totalHidden: raw.totalHidden ?? 0,
    overrides: raw.overrides ?? {},
  };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ settings });
}

export async function saveFeedback(model: Model, hash: string, isAI: boolean): Promise<void> {
  const { overrides, feedbackCount } = await load();
  overrides[hash] = isAI;
  const keys = Object.keys(overrides);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_OVERRIDES))) delete overrides[k];
  await chrome.storage.local.set({ model, overrides, feedbackCount: feedbackCount + 1 });
}

export async function addHidden(n: number): Promise<void> {
  const { totalHidden } = await load();
  await chrome.storage.local.set({ totalHidden: totalHidden + n });
}

export async function resetLearning(): Promise<void> {
  await chrome.storage.local.set({ model: cloneDefaultModel(), overrides: {}, feedbackCount: 0 });
}
