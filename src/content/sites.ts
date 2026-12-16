/**
 * Site adapters: how to find posts and their text on each supported site.
 *
 * Feed markup changes often. If connect stops catching posts, this file is
 * almost always the place to fix. Selectors are tried in order.
 */
export interface SiteAdapter {
  id: "linkedin" | "x";
  matches(host: string): boolean;
  /** Selectors for the outermost element of a single post. */
  postSelectors: string[];
  /** Selectors (relative to the post) for the element holding the post body. */
  textSelectors: string[];
}

export const linkedin: SiteAdapter = {
  id: "linkedin",
  matches: (host) => host === "www.linkedin.com" || host.endsWith(".linkedin.com"),
  postSelectors: [
    "div.feed-shared-update-v2",
    "div[data-urn^='urn:li:activity']",
    "div[data-id^='urn:li:activity']",
    "div[data-view-name='feed-full-update']",
  ],
  textSelectors: [
    ".update-components-text",
    ".feed-shared-inline-show-more-text",
    ".feed-shared-update-v2__description",
    ".feed-shared-text",
    "[data-view-name='feed-commentary']",
    "[data-test-id='main-feed-activity-card__commentary']",
  ],
};

export const x: SiteAdapter = {
  id: "x",
  matches: (host) => host === "x.com" || host === "twitter.com" || host.endsWith(".x.com"),
  postSelectors: ["article[data-testid='tweet']"],
  textSelectors: ["[data-testid='tweetText']"],
};

export const ADAPTERS = [linkedin, x];

export function adapterFor(host: string): SiteAdapter | undefined {
  return ADAPTERS.find((a) => a.matches(host));
}

export function findPosts(adapter: SiteAdapter, root: ParentNode = document): HTMLElement[] {
  const seen = new Set<HTMLElement>();
  for (const sel of adapter.postSelectors) {
    for (const el of root.querySelectorAll<HTMLElement>(sel)) {
      // Skip posts nested inside another matched post (e.g. reshares, quote tweets).
      const outer = el.parentElement?.closest<HTMLElement>(adapter.postSelectors.join(","));
      seen.add(outer ?? el);
    }
  }
  return [...seen];
}

export function postText(adapter: SiteAdapter, post: HTMLElement): string {
  const parts: string[] = [];
  for (const sel of adapter.textSelectors) {
    for (const el of post.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest(".connect-ui")) continue;
      const t = textWithBreaks(el);
      if (t && !parts.includes(t)) parts.push(t);
    }
    if (parts.length) break;
  }
  return parts.join("\n\n");
}

/**
 * innerText keeps line breaks but is layout-dependent (empty when hidden).
 * Walk the DOM ourselves so hidden posts can still be re-scored, and so
 * emoji rendered as <img alt="..."> (as X does) are preserved.
 */
function textWithBreaks(el: HTMLElement): string {
  let out = "";
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent ?? "";
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node.classList.contains("connect-ui")) return;
    if (node.tagName === "BR") {
      out += "\n";
      return;
    }
    if (node.tagName === "IMG") {
      out += node.getAttribute("alt") ?? "";
      return;
    }
    const block = /^(P|DIV|LI|H[1-6])$/.test(node.tagName);
    if (block && out && !out.endsWith("\n")) out += "\n";
    node.childNodes.forEach(walk);
    if (node.tagName === "P") out += out.endsWith("\n") ? "\n" : "\n\n";
    else if (block && !out.endsWith("\n")) out += "\n";
  };
  walk(el);
  return out.replace(/\n{3,}/g, "\n\n").trim();
}
