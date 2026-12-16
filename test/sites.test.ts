// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { findPosts, linkedin, postText, x } from "../src/content/sites";

describe("X adapter", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <article data-testid="tweet">
        <div data-testid="tweetText"><span>Line one</span><span>\n\nThe result? </span><img alt="🚀" /></div>
        <article data-testid="tweet"><div data-testid="tweetText">quoted tweet</div></article>
      </article>
      <article data-testid="tweet"><div data-testid="tweetText">second</div></article>`;
  });

  it("finds top-level posts only", () => {
    expect(findPosts(x)).toHaveLength(2);
  });

  it("keeps line breaks and emoji from img alt", () => {
    const [first] = findPosts(x);
    expect(postText(x, first!)).toMatch(/^Line one\n\nThe result\? 🚀/);
  });
});

describe("LinkedIn adapter", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div class="feed-shared-update-v2" data-urn="urn:li:activity:1">
        <div class="update-components-text"><span dir="ltr">Hook line<br><br>Second para<br><br>Agree?</span></div>
        <div class="connect-ui connect-chip">This is AI</div>
      </div>`;
  });

  it("dedupes posts matched by several selectors", () => {
    expect(findPosts(linkedin)).toHaveLength(1);
  });

  it("extracts paragraphs from <br> breaks and ignores connect's own UI", () => {
    const [post] = findPosts(linkedin);
    expect(postText(linkedin, post!)).toBe("Hook line\n\nSecond para\n\nAgree?");
  });
});
