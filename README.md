# connect

**Your feed, minus the AI filler.**

connect is a Chrome extension that spots posts on LinkedIn and X that read like AI-generated text and hides them for you. It runs entirely in your browser and never sends your feed anywhere.

## Features

- **Scores every post** for common AI-writing patterns: stock phrases ("let that sink in", "delve into", "here's the thing"), the "hook, line break, moral" structure, one-line-paragraph rhythm, heavy emoji and hashtag use, em dashes, emoji/arrow bullet lists, "It's not X. It's Y." framing, and engagement-bait endings ("Agree? ♻️ Repost").
- **Hides or blurs flagged posts.** A sensitivity slider controls how strict it is. Hidden posts collapse into a small bar with a **Show anyway** button. Hover the bar to see why it was flagged.
- **Counts what it hid**, per tab (on the toolbar badge) and all-time (in the popup).
- **Learns from you.** Every post gets **This is AI** / **This is wrong** buttons. Each click updates your personal model (online logistic regression over the features above) and remembers that specific post.
- **Private by design.** No network requests, no analytics, no remote models. Only the `storage` permission plus access to linkedin.com, x.com and twitter.com.

## Install (development)

```bash
npm install
npm run build
```

1. Open `chrome://extensions`
2. Turn on **Developer mode**
3. Click **Load unpacked** and pick the `dist/` folder
4. Open LinkedIn or X

Use `npm run watch` while developing, then hit the reload icon on the extension card. (Changes in `public/` need a restart of `watch`.)

## Scripts

| Command | What it does |
| --- | --- |
| `npm run build` | Bundle to `dist/` |
| `npm run watch` | Rebuild on change |
| `npm test` | Run the Vitest suite |
| `npm run typecheck` | TypeScript, no emit |
| `npm run check` | All of the above |
| `npm run icons` | Regenerate PNG icons |

## How it works

```
src/
  detector/
    phrases.ts   stock phrases, engagement-bait and contrast patterns
    score.ts     feature extraction, scoring, sensitivity → threshold
    learn.ts     per-user model updates from feedback
  content/
    sites.ts     LinkedIn / X selectors and text extraction
    index.ts     watches the feed, scores posts, applies hide/blur
    ui.ts        the bar and the feedback chip
  popup/popup.ts settings UI
  background.ts  toolbar badge and lifetime counter
  storage.ts     settings, model and overrides in chrome.storage.local
```

Each post is turned into nine features normalised to 0–1. The score is `sigmoid(bias + Σ weightᵢ · featureᵢ)`, damped for very short posts. Sensitivity maps to a threshold between 85% (0) and 30% (100). Feedback nudges the weights toward your labels.

This is a heuristic, not a proof. Plenty of humans write like LinkedIn bots, and a careful AI user can avoid all of these tells. That's why there's a slider, a **Show anyway** button, and feedback that sticks.

## Contributing

PRs are very welcome. The most useful ones:

- **Broken selectors.** LinkedIn and X change their markup often. If posts stop being caught, `src/content/sites.ts` is where to look.
- **Better signals.** Add phrases or patterns in `src/detector/phrases.ts`, or a new feature in `score.ts`. Please add a test in `test/score.test.ts` with a real-world-style example, and check that the human examples still score low.
- **More sites.** Add an adapter to `sites.ts` and a host to `public/manifest.json`.

Run `npm run check` before opening a PR.

## License

MIT
