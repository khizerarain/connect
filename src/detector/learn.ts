import { DEFAULT_MODEL, FEATURE_NAMES, type Features, type Model, predict } from "./score";

const LEARNING_RATE = 0.6;
const MIN_WEIGHT = -2;
const MAX_WEIGHT = 8;
const MIN_BIAS = -8;
const MAX_BIAS = 0;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * One step of online logistic regression. `isAI` is the user's label for a
 * post with the given features. Returns a new model; the input is not mutated.
 */
export function updateModel(model: Model, features: Features, isAI: boolean): Model {
  const error = (isAI ? 1 : 0) - predict(features, model);
  const weights = { ...model.weights };
  for (const name of FEATURE_NAMES) {
    weights[name] = clamp(weights[name] + LEARNING_RATE * error * features[name], MIN_WEIGHT, MAX_WEIGHT);
  }
  const bias = clamp(model.bias + LEARNING_RATE * 0.25 * error, MIN_BIAS, MAX_BIAS);
  return { weights, bias };
}

export function cloneDefaultModel(): Model {
  return { bias: DEFAULT_MODEL.bias, weights: { ...DEFAULT_MODEL.weights } };
}

/** Stable short hash for remembering per-post overrides without storing text. */
export function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
