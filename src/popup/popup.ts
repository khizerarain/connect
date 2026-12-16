import { thresholdFor } from "../detector/score";
import { load, type Mode, resetLearning, saveSettings, type Settings } from "../storage";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const enabled = $<HTMLInputElement>("enabled");
const sensitivity = $<HTMLInputElement>("sensitivity");
const sensitivityLabel = $("sensitivity-label");
const siteLinkedin = $<HTMLInputElement>("site-linkedin");
const siteX = $<HTMLInputElement>("site-x");
const showScores = $<HTMLInputElement>("showScores");
const modeInputs = [...document.querySelectorAll<HTMLInputElement>("input[name=mode]")];

let settings: Settings;

function sensitivityText(value: number): string {
  return `flags posts scoring ${Math.round(thresholdFor(value) * 100)}%+`;
}

async function render() {
  const stored = await load();
  settings = stored.settings;

  enabled.checked = settings.enabled;
  sensitivity.value = String(settings.sensitivity);
  sensitivityLabel.textContent = sensitivityText(settings.sensitivity);
  siteLinkedin.checked = settings.sites.linkedin;
  siteX.checked = settings.sites.x;
  showScores.checked = settings.showScores;
  for (const input of modeInputs) input.checked = input.value === settings.mode;

  $("total").textContent = String(stored.totalHidden);
  $("learning").textContent =
    stored.feedbackCount === 0
      ? "No feedback yet"
      : `Learned from ${stored.feedbackCount} label${stored.feedbackCount === 1 ? "" : "s"}`;
}

async function renderSessionStats() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const note = $("site-note");
  if (tab?.id === undefined) return;
  try {
    const stats = (await chrome.tabs.sendMessage(tab.id, { type: "getStats" })) as
      | { site: string; hidden: number; scanned: number }
      | undefined;
    if (!stats) throw new Error("no stats");
    $("hidden").textContent = String(stats.hidden);
    note.textContent = `Scanned ${stats.scanned} post${stats.scanned === 1 ? "" : "s"} on ${stats.site === "x" ? "X" : "LinkedIn"} in this tab.`;
  } catch {
    $("hidden").textContent = "–";
    note.textContent = "Open LinkedIn or X to start filtering.";
  }
}

async function update(patch: Partial<Settings>) {
  settings = { ...settings, ...patch };
  await saveSettings(settings);
}

enabled.addEventListener("change", () => void update({ enabled: enabled.checked }));
sensitivity.addEventListener("input", () => {
  sensitivityLabel.textContent = sensitivityText(Number(sensitivity.value));
});
sensitivity.addEventListener("change", () => void update({ sensitivity: Number(sensitivity.value) }));
showScores.addEventListener("change", () => void update({ showScores: showScores.checked }));
siteLinkedin.addEventListener("change", () => void update({ sites: { ...settings.sites, linkedin: siteLinkedin.checked } }));
siteX.addEventListener("change", () => void update({ sites: { ...settings.sites, x: siteX.checked } }));
for (const input of modeInputs) {
  input.addEventListener("change", () => input.checked && void update({ mode: input.value as Mode }));
}

$("reset").addEventListener("click", async () => {
  if (!confirm("Forget everything connect learned from your feedback?")) return;
  await resetLearning();
  await render();
});

void render();
void renderSessionStats();
setInterval(() => void renderSessionStats(), 1500);
