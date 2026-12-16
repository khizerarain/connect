import { addHidden } from "./storage";

let writes: Promise<void> = Promise.resolve();

chrome.runtime.onMessage.addListener((msg, sender) => {
  const tabId = sender.tab?.id;
  if (msg?.type !== "hidden" || tabId === undefined) return;

  const count = Number(msg.count) || 0;
  void chrome.action.setBadgeText({ tabId, text: count > 0 ? String(count) : "" });
  void chrome.action.setBadgeBackgroundColor({ tabId, color: "#e0542e" });

  // Serialise read-modify-write so concurrent tabs don't lose increments.
  writes = writes.then(() => addHidden(1)).catch(() => {});
});
