import { mountAnimationReview, unmountAnimationReview } from "/api/scan7-presentation/scoped-animation-review.mjs";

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
  unmountAnimationReview();
  const referencePanel = document.getElementById("volumeReferencePanel");
  if (referencePanel?.dataset.r29ReferenceManaged === "true") {
    referencePanel.replaceChildren();
    delete referencePanel.dataset.r29ReferenceManaged;
  }
  const body = document.getElementById("volumeTrendBody");
  if (body?.dataset.r29TrendBody === "true") body.replaceChildren();
}

async function addReferenceLibrary(areaId) {
  const panel = document.getElementById("volumeReferencePanel");
  if (!panel || panel.dataset.r29ReferenceManaged === "true") return;
  const response = await fetch(`/api/scan7-presentation/supporting-imagery/${areaId}`, { cache: "no-store" });
  if (!response.ok) return;
  const { maps = [] } = await response.json();
  if (!maps.length) return;
  const library = document.createElement("section");
  library.className = "section-gap";
  library.dataset.r29ReferenceLibrary = "true";
  library.innerHTML = `<div class="panel-head"><div><p class="eyebrow">Reference maps</p><h2>Finished height-change and gain/loss maps</h2><p class="subtext muted">Select a completed comparison. These are the registered report maps used by the accepted local review.</p></div></div>`;
  const picker = document.createElement("select");
  picker.setAttribute("aria-label", "Reference-map comparison");
  const stage = document.createElement("div");
  stage.className = "volume-reference-grid";
  const render = () => {
    const pair = picker.value;
    stage.replaceChildren(...maps.filter((map) => map.pair === pair).map((map) => {
      const figure = document.createElement("figure");
      figure.className = "volume-reference-card";
      const image = document.createElement("img");
      image.loading = "lazy"; image.decoding = "async";
      image.alt = `Survey ${pair.toUpperCase().replace("-", " to ")} ${map.kind === "height" ? "height change" : "gain and loss"} reference map`;
      image.src = `/api/scan7-presentation/supporting-imagery/${areaId}/${pair}/${map.kind}`;
      const caption = document.createElement("figcaption");
      caption.textContent = map.kind === "height" ? "Height change" : "Gain and loss";
      figure.append(image, caption); return figure;
    }));
  };
  [...new Set(maps.map((map) => map.pair))].forEach((pair) => picker.add(new Option(`Survey ${pair.toUpperCase().replace("-", " to ")}`, pair)));
  if (maps.some((map) => map.pair === "f-g")) picker.value = "f-g";
  picker.addEventListener("change", render); library.append(picker, stage); panel.append(library); render();
  panel.replaceChildren(library);
  panel.dataset.r29ReferenceManaged = "true";
}

async function sync() {
  scheduled = false;
  const { survey, area } = selections();
  const active = await activeReleaseId();
  const key = `${survey}:${area}`;
  const animationMounted = Boolean(document.querySelector("[data-scoped-release-animation]"));
  const referencesMounted = document.getElementById("volumeReferencePanel")?.dataset.r29ReferenceManaged === "true";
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
    await mountAnimationReview({ container: host, manifestUrl: `/api/scan7-presentation/animation-manifest/${area}` });
  }
  await addReferenceLibrary(area);
}

function schedule() { if (!scheduled) { scheduled = true; setTimeout(sync, 0); } }
document.addEventListener("change", schedule);
new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
schedule();
