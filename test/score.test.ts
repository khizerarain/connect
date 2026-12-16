import { describe, expect, it } from "vitest";
import { cloneDefaultModel, hashText, updateModel } from "../src/detector/learn";
import { extractFeatures, scorePost, thresholdFor } from "../src/detector/score";

const AI_LINKEDIN = `I got rejected from 47 jobs.

Then I changed one thing.

The result? 5 offers in 2 weeks.

Here's what I learned:

→ Your resume isn't a biography — it's a sales page.
→ Networking isn't about asking — it's about giving.
→ Consistency beats talent — every single time.

It's not about working harder. It's about working smarter.

Let that sink in.

Agree? ♻️ Repost to help someone in your network.

#careers #jobsearch #growth #mindset #leadership`;

const AI_X_THREAD = `In today's fast-paced world, AI is a game-changer. 🚀

Most people don't realize how to harness the power of these tools.

Here's how to unlock your potential in 5 steps 🧵👇`;

const HUMAN_LINKEDIN = `We shipped the new billing export today. It took longer than planned because the
old CSV code assumed every invoice had exactly one currency, which stopped being true
when we launched in Canada last spring. Thanks to Priya and Tom for untangling that, and
to the support team for collecting the edge cases. If you use the export, the column
order changed slightly, so check any scripts that parse it by position.`;

const HUMAN_TWEET = `anyone know why my sourdough keeps coming out flat? starter is bubbly, I'm doing a 12h cold proof, oven at 250C with a dutch oven. losing my mind here`;

describe("scorePost", () => {
  it("flags a formulaic LinkedIn post", () => {
    const r = scorePost(AI_LINKEDIN);
    expect(r.score).toBeGreaterThan(0.85);
    expect(r.reasons.length).toBeGreaterThan(3);
    expect(r.matchedPhrases).toContain("let that sink in");
  });

  it("flags buzzword-heavy X posts", () => {
    expect(scorePost(AI_X_THREAD).score).toBeGreaterThan(thresholdFor(50));
  });

  it("leaves ordinary human posts alone", () => {
    expect(scorePost(HUMAN_LINKEDIN).score).toBeLessThan(0.2);
    expect(scorePost(HUMAN_TWEET).score).toBeLessThan(0.2);
  });

  it("damps very short posts", () => {
    expect(scorePost("Agree? 🚀🚀 #ai").score).toBeLessThan(thresholdFor(50));
  });

  it("detects hook structure and em dashes", () => {
    const { features } = extractFeatures(AI_LINKEDIN);
    expect(features.hookStructure).toBe(1);
    expect(features.emDashes).toBeGreaterThan(0.5);
    expect(features.engagementBait).toBe(1);
    expect(features.contrast).toBeGreaterThan(0);
  });
});

describe("thresholdFor", () => {
  it("gets stricter as sensitivity rises", () => {
    expect(thresholdFor(100)).toBeLessThan(thresholdFor(50));
    expect(thresholdFor(50)).toBeLessThan(thresholdFor(0));
  });
});

describe("updateModel", () => {
  it("raises scores for similar posts after 'this is AI'", () => {
    const text = `Big news.\n\nWe raised our seed round — and we're just getting started.\n\nThe journey has been wild.\n\nMore soon. 🚀🚀🚀`;
    const before = scorePost(text).score;
    let model = cloneDefaultModel();
    for (let i = 0; i < 3; i++) model = updateModel(model, scorePost(text, model).features, true);
    expect(scorePost(text, model).score).toBeGreaterThan(before);
  });

  it("lowers scores after 'this is wrong'", () => {
    const before = scorePost(AI_LINKEDIN).score;
    let model = cloneDefaultModel();
    for (let i = 0; i < 5; i++) model = updateModel(model, scorePost(AI_LINKEDIN, model).features, false);
    expect(scorePost(AI_LINKEDIN, model).score).toBeLessThan(before);
  });
});

describe("hashText", () => {
  it("is stable and distinguishes texts", () => {
    expect(hashText("a")).toBe(hashText("a"));
    expect(hashText("a")).not.toBe(hashText("b"));
  });
});
