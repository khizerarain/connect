import { BULLET_LINE, CONTRAST_PATTERNS, ENGAGEMENT_BAIT, STOCK_PHRASES } from "./phrases";

/**
 * Each feature is normalised to roughly 0..1 so that learned weights stay
 * comparable across features.
 */
export const FEATURE_NAMES = [
  "stockPhrases",
  "hookStructure",
  "shortParagraphs",
  "emoji",
  "hashtags",
  "emDashes",
  "bulletLines",
  "engagementBait",
  "contrast",
] as const;

export type FeatureName = (typeof FEATURE_NAMES)[number];
export type Features = Record<FeatureName, number>;

export interface Model {
  weights: Features;
  bias: number;
}

export interface ScoreResult {
  /** Likelihood the post is AI-generated, 0..1. */
  score: number;
  features: Features;
  /** Human-readable reasons, strongest first. */
  reasons: string[];
  /** Stock phrases that matched, for display. */
  matchedPhrases: string[];
  wordCount: number;
}

export const DEFAULT_MODEL: Model = {
  bias: -3.2,
  weights: {
    stockPhrases: 3.0,
    hookStructure: 1.2,
    shortParagraphs: 1.4,
    emoji: 1.2,
    hashtags: 0.9,
    emDashes: 1.6,
    bulletLines: 1.1,
    engagementBait: 1.6,
    contrast: 1.6,
  },
};

const REASON_LABELS: Record<FeatureName, string> = {
  stockPhrases: "Stock AI phrases",
  hookStructure: "Hook-then-line-break opener",
  shortParagraphs: "One-line paragraph rhythm",
  emoji: "Heavy emoji use",
  hashtags: "Lots of hashtags",
  emDashes: "Many em dashes",
  bulletLines: "Emoji/arrow bullet list",
  engagementBait: "Engagement-bait ending",
  contrast: "\"It's not X, it's Y\" framing",
};

const EMOJI = /\p{Extended_Pictographic}/gu;
const HASHTAG = /(^|\s)#[\p{L}\p{N}_]+/gu;
const EM_DASH = /—|\s–\s|\s--\s/g;
const SENTENCE_END = /[.!?…](\s|$)/g;

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);

function countMatches(text: string, re: RegExp): number {
  re.lastIndex = 0;
  return text.match(re)?.length ?? 0;
}

export function normalise(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractFeatures(raw: string): { features: Features; matchedPhrases: string[]; wordCount: number } {
  const text = normalise(raw);
  const lower = text.toLowerCase();
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  const wordCount = words.length;
  const per100 = (n: number) => (wordCount === 0 ? 0 : (n / wordCount) * 100);

  const matchedPhrases = STOCK_PHRASES.filter((p) => lower.includes(p));

  const lines = text.split("\n").map((l) => l.trim());
  const nonEmpty = lines.filter((l) => l.length > 0);
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  // Hook: a short first line, then a blank line or a short second line.
  const first = nonEmpty[0] ?? "";
  const hasBreakAfterFirst = /^[^\n]+\n\s*\n/.test(text);
  const hookStructure =
    nonEmpty.length >= 4 && first.length > 0 && first.length <= 90 && hasBreakAfterFirst ? 1 : 0;

  // Rhythm: most paragraphs are a single short sentence ("broetry").
  let shortParagraphs = 0;
  if (paragraphs.length >= 4) {
    const oneLiners = paragraphs.filter(
      (p) => !p.includes("\n") && p.length <= 120 && countMatches(p, SENTENCE_END) <= 1,
    ).length;
    shortParagraphs = clamp01((oneLiners / paragraphs.length - 0.4) / 0.5);
  }

  const bulletCount = nonEmpty.filter((l) => BULLET_LINE.test(l)).length;
  const lastLine = nonEmpty[nonEmpty.length - 1] ?? "";
  const tail = nonEmpty.slice(-3).join("\n");
  const engagementBait = ENGAGEMENT_BAIT.some((re) => re.test(lastLine) || re.test(tail)) ? 1 : 0;
  const contrast = CONTRAST_PATTERNS.reduce((n, re) => n + countMatches(text, re), 0);

  const features: Features = {
    stockPhrases: clamp01(matchedPhrases.length / 4),
    hookStructure,
    shortParagraphs,
    emoji: clamp01(per100(countMatches(text, EMOJI)) / 5),
    hashtags: clamp01((countMatches(text, HASHTAG) - 1) / 5),
    emDashes: clamp01(per100(countMatches(text, EM_DASH)) / 1.5),
    bulletLines: clamp01((bulletCount - 1) / 4),
    engagementBait,
    contrast: clamp01(contrast / 2),
  };

  return { features, matchedPhrases, wordCount };
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export function predict(features: Features, model: Model): number {
  let z = model.bias;
  for (const name of FEATURE_NAMES) z += model.weights[name] * features[name];
  return sigmoid(z);
}

/** Very short posts don't carry enough signal; damp their score. */
function lengthDamping(wordCount: number): number {
  if (wordCount >= 30) return 1;
  if (wordCount <= 6) return 0.25;
  return 0.25 + (0.75 * (wordCount - 6)) / 24;
}

export function scorePost(text: string, model: Model = DEFAULT_MODEL): ScoreResult {
  const { features, matchedPhrases, wordCount } = extractFeatures(text);
  const score = predict(features, model) * lengthDamping(wordCount);

  const reasons = FEATURE_NAMES.map((name) => ({ name, impact: model.weights[name] * features[name] }))
    .filter((r) => r.impact > 0.3)
    .sort((a, b) => b.impact - a.impact)
    .map((r) => REASON_LABELS[r.name]);

  return { score, features, reasons, matchedPhrases, wordCount };
}

/**
 * Sensitivity 0..100 maps to a score threshold. Higher sensitivity means
 * more posts get flagged.
 */
export function thresholdFor(sensitivity: number): number {
  const s = clamp01(sensitivity / 100);
  return 0.85 - s * 0.55;
}
