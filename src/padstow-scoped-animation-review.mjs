// Candidate-owned internal-review component. It consumes opaque immutable
// release URLs only; source roots, statistics and publication controls never
// reach this module.
let activeReview = null;

function createButton(label, handler) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", handler);
  return button;
}

export function unmountAnimationReview() {
  if (!activeReview) return;
  activeReview.abortController.abort();
  if (activeReview.timer) clearInterval(activeReview.timer);
  activeReview.container.closest("[data-candidate-scoped-animation-panel]")?.remove();
  activeReview.container.replaceChildren();
  activeReview = null;
}

export async function mountAnimationReview({ container, manifestUrl }) {
  if (!(container instanceof HTMLElement)) throw new Error("Animation target is unavailable");
  unmountAnimationReview();
  const abortController = new AbortController();
  const review = { container, abortController, timer: null, generation: 0 };
  activeReview = review;
  container.dataset.scopedReleaseAnimation = "true";
  container.innerHTML = '<p class="muted" role="status">Loading validated animation…</p>';
  try {
    const response = await fetch(manifestUrl, { cache: "no-store", signal: abortController.signal });
    if (!response.ok) throw new Error("Validated timeline is unavailable");
    const manifest = await response.json();
    if (activeReview !== review || !Array.isArray(manifest.frames) || manifest.frames.length === 0) return;
    let frameIndex = 0;
    const scopePicker = document.createElement("select");
    scopePicker.setAttribute("aria-label", "Animation scope");
    for (const scope of manifest.scopeSelector || []) scopePicker.add(new Option(scope.label, scope.id, false, scope.id === manifest.selectedScope));
    scopePicker.addEventListener("change", () => {
      const query = new URLSearchParams(location.search);
      if (scopePicker.value) query.set("animationScope", scopePicker.value); else query.delete("animationScope");
      location.search = query.toString();
    });
    const image = document.createElement("img");
    image.alt = "Internal technical presentation-only sediment-change frame";
    image.style.cssText = "display:block;max-width:100%;max-height:540px;transition:opacity 320ms ease";
    const caption = document.createElement("strong");
    const slider = document.createElement("input");
    slider.type = "range"; slider.min = "0"; slider.max = String(manifest.frames.length - 1); slider.step = "1"; slider.value = "0";
    slider.setAttribute("aria-label", "Animation frame");
    const showFrame = (nextIndex) => {
      frameIndex = nextIndex; slider.value = String(frameIndex);
      const frame = manifest.frames[frameIndex]; caption.textContent = frame.label || frame.pair || "Validated frame";
      const generation = ++review.generation; image.style.opacity = "0";
      const preloaded = new Image();
      preloaded.onload = () => { if (activeReview !== review || generation !== review.generation) return; image.src = frame.image; requestAnimationFrame(() => { if (activeReview === review && generation === review.generation) image.style.opacity = "1"; }); };
      preloaded.onerror = () => { if (activeReview !== review || generation !== review.generation) return; image.removeAttribute("src"); image.alt = "Validated animation frame could not be loaded"; caption.textContent = `${frame.label || frame.pair || "Frame"}: image unavailable`; };
      preloaded.src = frame.image;
    };
    const play = createButton("▶ Play", () => {
      if (review.timer) { clearInterval(review.timer); review.timer = null; play.textContent = "▶ Play"; }
      else { play.textContent = "❚❚ Pause"; review.timer = setInterval(() => showFrame((frameIndex + 1) % manifest.frames.length), 1800); }
    });
    slider.addEventListener("input", () => showFrame(Number(slider.value)));
    const previous = createButton("◀", () => showFrame((frameIndex + manifest.frames.length - 1) % manifest.frames.length));
    const next = createButton("▶", () => showFrame((frameIndex + 1) % manifest.frames.length));
    const scopeLabel = document.createElement("label");
    scopeLabel.className = "trend-review__meta"; scopeLabel.append("Animation scope ", scopePicker);
    container.replaceChildren(scopeLabel, document.createElement("br"), previous, play, next, slider, caption, document.createElement("br"), image);
    showFrame(0);
  } catch (error) {
    if (activeReview === review && !abortController.signal.aborted) container.innerHTML = `<p class="muted" role="alert">Scoped animation unavailable: ${error.message}</p>`;
  }
}
