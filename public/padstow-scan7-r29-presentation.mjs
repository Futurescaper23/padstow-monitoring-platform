import { mountInternalTrendReview, unmountInternalTrendReview } from "/public/projects/padstow-estuary/trend-animation/animation-component.mjs?v=r29-recovered-3";

const supportedAreas = new Set(["area1", "area2", "area3", "area4", "area5", "area8"]);
let releaseId = null;
let lastKey = "";
let scheduled = false;

async function activeReleaseId() {
  if (releaseId) return releaseId;
  const response = await fetch("/api/release-contract", { cache: "no-store" });
  if (!response.ok) return null;
  releaseId = (await response.json()).releaseId || null;
  return releaseId;
}

function selections() {
  return {
    survey: document.getElementById("surveySelect")?.value || "",
    area: document.getElementById("areaSelect")?.value || ""
  };
}

function removePresentation() {
  unmountInternalTrendReview();
  const body = document.getElementById("volumeTrendBody");
  if (body?.dataset.r29TrendBody === "true") body.replaceChildren();
}

async function sync() {
  scheduled = false;
  const { survey, area } = selections();
  const active = await activeReleaseId();
  const key = `${survey}:${area}`;
  // The host is deliberately treated as mounted while its images decode.
  // Otherwise this module's MutationObserver can unmount the same async
  // render it has just started, leaving the user with "Failed to fetch".
  const animationMounted = Boolean(document.querySelector("[data-candidate-scoped-animation-panel]"));
  // Mounting the review changes the DOM.  Treat a mounted animation as the
  // settled state so that the observer does not abort its own in-flight fetch
  // before the map library has finished its separate availability check.
  if (key === lastKey && (survey !== active || !supportedAreas.has(area) || animationMounted)) return;
  lastKey = key;
  removePresentation();
  if (survey !== active || !supportedAreas.has(area)) return;
  const trendPanel = document.getElementById("volumeTrendPanel");
  const trendBody = document.getElementById("volumeTrendBody");
  if (trendPanel && trendBody) {
    trendPanel.classList.remove("is-hidden");
    trendBody.dataset.r29TrendBody = "true";
    trendBody.replaceChildren();
    const host = document.createElement("div");
    host.dataset.candidateScopedAnimationPanel = "true";
    trendBody.append(host);
    try {
      await mountInternalTrendReview(host, area, `/api/scan7-presentation/animation-manifest/${area}`);
    } catch (error) {
      host.innerHTML = `<p class="muted" data-scan7-trend-error>Trend animation unavailable: ${error instanceof Error ? error.message : "Unknown rendering error"}</p>`;
      console.error("Scan 7 trend presentation failed", error);
    }
  }
}

function schedule() { if (!scheduled) { scheduled = true; setTimeout(sync, 0); } }
document.addEventListener("change", schedule);
new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
schedule();
