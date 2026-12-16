import type { ScoreResult } from "../detector/score";
import type { Mode } from "../storage";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text: string, title: string, onClick: () => void, extra = ""): HTMLButtonElement {
  const b = el("button", `connect-btn ${extra}`.trim(), text);
  b.type = "button";
  b.title = title;
  b.addEventListener("click", (e) => {
    // Don't let the click open the post on X / LinkedIn.
    e.preventDefault();
    e.stopPropagation();
    onClick();
  });
  return b;
}

const pct = (score: number) => `${Math.round(score * 100)}%`;

function describe(result: ScoreResult): string {
  const lines = [`AI likelihood: ${pct(result.score)}`];
  if (result.reasons.length) lines.push(`Signals: ${result.reasons.join(", ")}`);
  if (result.matchedPhrases.length) lines.push(`Phrases: ${result.matchedPhrases.slice(0, 6).join(", ")}`);
  return lines.join("\n");
}

export function bar(opts: {
  mode: Mode;
  result: ScoreResult;
  userLabelled: boolean;
  onShow: () => void;
  onNotAI: () => void;
}): HTMLElement {
  const root = el("div", `connect-ui connect-bar connect-bar--${opts.mode}`);
  root.title = describe(opts.result);

  const label = el("span", "connect-bar__label");
  label.append(el("strong", "", "connect"), document.createTextNode(" "));
  label.append(
    document.createTextNode(
      opts.userLabelled
        ? "hid a post you marked as AI"
        : `hid a likely AI post (${pct(opts.result.score)})`,
    ),
  );
  if (!opts.userLabelled && opts.result.reasons[0]) {
    label.append(el("span", "connect-bar__reason", ` · ${opts.result.reasons.slice(0, 2).join(", ")}`));
  }

  const actions = el("span", "connect-bar__actions");
  actions.append(
    button("Show anyway", "Reveal this post", opts.onShow),
    button("Not AI", "This is wrong. Teach connect not to flag posts like this.", opts.onNotAI, "connect-btn--ghost"),
  );

  root.append(label, actions);
  return root;
}

export function chip(opts: {
  result: ScoreResult;
  flagged: boolean;
  showScore: boolean;
  label: boolean | undefined;
  onAI: () => void;
  onNotAI: () => void;
}): HTMLElement {
  const root = el("div", "connect-ui connect-chip");
  root.title = describe(opts.result);

  if (opts.showScore) {
    root.append(el("span", `connect-chip__score${opts.flagged ? " connect-chip__score--flagged" : ""}`, pct(opts.result.score)));
  }

  if (opts.label !== undefined) {
    root.append(el("span", "connect-chip__thanks", opts.label ? "Marked as AI" : "Marked as human"));
  }

  root.append(
    button("This is AI", "Hide this and teach connect to catch posts like it", opts.onAI, opts.label === true ? "connect-btn--active" : ""),
    button("This is wrong", "Not AI. Teach connect not to flag posts like this.", opts.onNotAI, opts.label === false ? "connect-btn--active" : ""),
  );
  return root;
}
