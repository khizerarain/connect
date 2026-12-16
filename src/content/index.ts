import { hashText, updateModel } from "../detector/learn";
import { type ScoreResult, scorePost, thresholdFor } from "../detector/score";
import { load, saveFeedback, type Stored } from "../storage";
import { adapterFor, findPosts, postText, type SiteAdapter } from "./sites";
import { bar, chip } from "./ui";

interface PostState {
  text: string;
  hash: string;
  result: ScoreResult;
  revealed: boolean;
  renderKey: string;
}

const adapter = adapterFor(location.hostname);
const posts = new WeakMap<HTMLElement, PostState>();
const hiddenHashes = new Set<string>();
const scannedHashes = new Set<string>();
let stored: Stored;

if (adapter) void start(adapter);

async function start(site: SiteAdapter) {
  stored = await load();

  let scheduled = false;
  const scheduleScan = () => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      scan(site);
    }, 250);
  };

  new MutationObserver(scheduleScan).observe(document.body, { childList: true, subtree: true, characterData: true });

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== "local" || !("settings" in changes || "model" in changes || "overrides" in changes)) return;
    stored = await load();
    scan(site, true);
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === "getStats") {
      sendResponse({ site: site.id, hidden: hiddenHashes.size, scanned: scannedHashes.size });
    }
  });

  scan(site);
}

function active(site: SiteAdapter): boolean {
  return stored.settings.enabled && stored.settings.sites[site.id];
}

function scan(site: SiteAdapter, rescoreAll = false) {
  for (const post of findPosts(site)) {
    if (!active(site)) {
      clear(post);
      continue;
    }
    const text = postText(site, post);
    if (!text) continue;

    let state = posts.get(post);
    if (!state || state.text !== text || rescoreAll) {
      const hash = hashText(text);
      state = {
        text,
        hash,
        result: scorePost(text, stored.model),
        // Keep "show anyway" sticky for the same post.
        revealed: state?.hash === hash ? state.revealed : false,
        renderKey: state?.renderKey ?? "",
      };
      posts.set(post, state);
      scannedHashes.add(hash);
    }
    render(site, post, state);
  }
}

function isFlagged(state: PostState): boolean {
  const override = stored.overrides[state.hash];
  if (override !== undefined) return override;
  return state.result.score >= thresholdFor(stored.settings.sensitivity);
}

function render(site: SiteAdapter, post: HTMLElement, state: PostState) {
  const flagged = isFlagged(state);
  const hidden = flagged && !state.revealed;
  const { mode, showScores } = stored.settings;
  const key = [hidden, flagged, mode, showScores, Math.round(state.result.score * 100), stored.overrides[state.hash]].join("|");
  if (key === state.renderKey && post.querySelector(":scope > .connect-ui")) return;
  state.renderKey = key;

  clear(post);

  if (hidden) {
    post.dataset.connectState = mode;
    post.prepend(
      bar({
        mode,
        result: state.result,
        userLabelled: stored.overrides[state.hash] === true,
        onShow: () => {
          state.revealed = true;
          render(site, post, state);
        },
        onNotAI: () => void feedback(site, post, state, false),
      }),
    );
    if (!hiddenHashes.has(state.hash)) {
      hiddenHashes.add(state.hash);
      void chrome.runtime.sendMessage({ type: "hidden", count: hiddenHashes.size }).catch(() => {});
    }
  }

  post.append(
    chip({
      result: state.result,
      flagged,
      showScore: showScores || flagged,
      label: stored.overrides[state.hash],
      onAI: () => void feedback(site, post, state, true),
      onNotAI: () => void feedback(site, post, state, false),
    }),
  );
}

function clear(post: HTMLElement) {
  delete post.dataset.connectState;
  post.querySelectorAll(":scope > .connect-ui").forEach((el) => el.remove());
}

async function feedback(site: SiteAdapter, post: HTMLElement, state: PostState, isAI: boolean) {
  const model = updateModel(stored.model, state.result.features, isAI);
  stored.model = model;
  stored.overrides[state.hash] = isAI;
  state.revealed = !isAI;
  render(site, post, state);
  // Triggers storage.onChanged, which re-scores the rest of the feed with the updated model.
  await saveFeedback(model, state.hash, isAI);
}
