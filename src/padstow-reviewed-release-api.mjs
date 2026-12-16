import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const mapAreas = new Set(["area1", "area2", "area3", "area4", "area5", "area8"]);
const sequentialPairs = ["a-b", "b-c", "c-d", "d-e", "e-f"];
const allPairs = [
  "a-b", "a-c", "a-d", "a-e", "a-f", "a-g",
  "b-c", "b-d", "b-e", "b-f", "b-g",
  "c-d", "c-e", "c-f", "c-g",
  "d-e", "d-f", "d-g", "e-f", "e-g", "f-g"
];
const dates = Object.freeze({ a: "2026-03-22", b: "2026-04-18", c: "2026-06-16", d: "2026-07-15", e: "2026-09-10", f: "2026-10-12", g: "2026-11-26" });
const composites = Object.freeze({
  area1: { grid: [862, 1177], nativeGrid: [873, 1183], summary: [141666, 252065, 433828], layers: [["dunes", 0, 505, 844, 678], ["hawkers", 137, 0, 457, 513], ["tregirls", 144, 491, 729, 667]] },
  area2: { grid: [850, 1350], nativeGrid: [723, 1203], summary: [193945, 112220, 316443], layers: [["brea-hill", 240, 601, 341, 574], ["estuary", 0, 842, 232, 361], ["trebetherick", 196, 0, 527, 641]] },
  area4: { grid: [1300, 1700], nativeGrid: [1023, 1401], summary: [250505, 594280, 696934], layers: [["beach", 0, 220, 907, 1181], ["iron-bridge", 165, 540, 858, 556], ["padstow", 6, 0, 687, 582]] },
  area5: { grid: [1206, 1168], nativeGrid: [1206, 1168], summary: [285672, 235636, 596205], layers: [["padstow-new", 0, 15, 617, 854], ["rock", 732, 0, 377, 751], ["wadebridge", 363, 748, 843, 420]] },
  area8: { grid: [1745, 1150], nativeGrid: [1574, 940], summary: [608938, 87100, 621598], layers: [["central", 559, 0, 547, 636], ["padstow", 0, 48, 576, 520], ["wadebridge", 1027, 258, 547, 682]] }
});
const mime = Object.freeze({ ".csv": "text/csv; charset=utf-8", ".json": "application/json; charset=utf-8", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" });
const mapRootDefault = "/var/data/padstow/reviewed-reference-maps-r29";
const sourceMapAreas = Object.freeze({ area1: "area_01", area2: "area_02", area3: "area_03", area4: "area_04", area5: "area_05", area8: "area_08" });
const sourceMapDates = Object.freeze({ a: "2026-03-22", b: "2026-04-18", c: "2026-06-16", d: "2026-07-15", e: "2026-09-10", f: "2026-10-12", g: "2026-11-26" });
// Recovered from the accepted r29 presentation-validation record for the
// Area 3 continuous F-to-G frame.  These are fixed-grid presentation-cell
// counts, not volume results, and remain explicitly provisional.
const area3ContinuousFgSummary = Object.freeze({
  increaseCells: 27673,
  decreaseCells: 86195,
  occupiedCells: 137903
});

function sha256(file) {
  const digest = crypto.createHash("sha256");
  const descriptor = fs.openSync(file, "r");
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(descriptor, buffer, 0, buffer.length, null)) > 0) digest.update(buffer.subarray(0, bytesRead));
    return digest.digest("hex");
  } finally {
    fs.closeSync(descriptor);
  }
}
function safe(root, relative) {
  if (typeof relative !== "string" || !relative) return null;
  const base = path.resolve(root);
  const file = path.resolve(base, relative);
  return file.startsWith(`${base}${path.sep}`) ? file : null;
}
function contentType(file) { return mime[path.extname(file).toLowerCase()] || "application/octet-stream"; }
function sendFile(response, request, asset) {
  if (!asset) { response.writeHead(404, { "content-type": "text/plain; charset=utf-8" }); response.end("Approved delivery asset unavailable"); return; }
  const stat = fs.statSync(asset.file);
  const etag = asset.etag || `W/\"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}\"`;
  const headers = { "content-type": asset.contentType || contentType(asset.file), "content-length": stat.size, "cache-control": asset.cacheControl || "private, max-age=3600, stale-while-revalidate=86400", "etag": etag, "vary": "Cookie", "x-content-type-options": "nosniff" };
  if (String(request.headers["if-none-match"] || "").split(",").map((value) => value.trim()).includes(etag)) { response.writeHead(304, headers); response.end(); return; }
  response.writeHead(200, headers);
  if (request.method === "HEAD") response.end(); else fs.createReadStream(asset.file).pipe(response);
}
function sendJson(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", "x-content-type-options": "nosniff" });
  response.end(JSON.stringify(body));
}
function releaseOutput(release, areaId, type, scopeId) {
  return (release.outputs || []).find((output) => output.areaId === areaId && output.type === type && (!scopeId || output.scope?.id === scopeId));
}
function reviewedContract(release) {
  if (release?.survey?.id !== "scan-g") return release;
  const outputsById = new Map((release.outputs || []).map((output) => [output.id, output]));
  const captures = (release.captures || []).map((capture) => ({
    ...capture,
    // The immutable delivery contract stores capture membership as output IDs.
    // The established review client consumes public output metadata to decide
    // which customer controls to render. Resolve only against this verified
    // contract list; no source-path or internal data is introduced.
    outputs: (capture.outputs || []).map((output) => outputsById.get(output?.id) || output)
  }));
  const expectedPairs = new Set(["a-b", "b-c", "c-d", "d-e", "e-f", "f-g"]);
  const scopedAnimationContracts = Object.fromEntries(captures.map(({ areaId, outputs = [] }) => {
    const scopes = [...new Set(outputs.filter((output) => output.type === "trend-animation-frame" && output.scope?.id).map((output) => output.scope.id))].filter((scopeId) => {
      const pairs = new Set(outputs.filter((output) => output.type === "trend-animation-frame" && output.scope?.id === scopeId).map((output) => output.id.match(/-trend-animation-(a-b|b-c|c-d|d-e|e-f|f-g)$/)?.[1]).filter(Boolean));
      return pairs.size === expectedPairs.size && [...expectedPairs].every((pair) => pairs.has(pair));
    });
    return [areaId, scopes];
  }).filter(([, scopes]) => scopes.length));
  return {
    ...release,
    captures,
    localPreview: true,
    releaseContract: true,
    scopedAnimationContracts,
    operatorAcceptance: release.operatorAcceptance || null
  };
}

function appendComposite(manifest, areaId) {
  const composite = composites[areaId];
  if (!composite) return manifest;
  const [width, height] = composite.grid;
  const [nativeWidth, nativeHeight] = composite.nativeGrid;
  manifest.grid = { ...manifest.grid, width, height, crs: "EPSG:27700", resolutionM: 1, thresholdM: 0.05 };
  const [increaseCells, decreaseCells, occupiedCells] = composite.summary;
  manifest.frames = [...(manifest.frames || []), {
    pair: "F-G", label: "Survey 6 → 7", fromDate: dates.f, toDate: dates.g, status: "provisional", colourEncoding: "continuous-height-ramp-normalized",
    image: `/monitoring/padstow-preview/api/release-contract/assets/areas/${areaId}/comparison-height?scope=${encodeURIComponent(composite.layers[0][0])}`,
    imageLayers: composite.layers.map(([scopeId, x, y, sourceWidth, sourceHeight]) => ({ scopeId, sourceWidth, sourceHeight, x: Math.round(x * width / nativeWidth), y: Math.round(y * height / nativeHeight), width: Math.round(sourceWidth * width / nativeWidth), height: Math.round(sourceHeight * height / nativeHeight), url: `/monitoring/padstow-preview/api/release-contract/assets/areas/${areaId}/comparison-height?scope=${encodeURIComponent(scopeId)}` })),
    summary: { increaseCells, decreaseCells, occupiedCells }, presentationOnly: true,
    note: "Registered F-to-G display composite on the same timeline lattice. Presentation-cell counts are not volumetric statistics."
  }];
  manifest.initialIndex = manifest.frames.length - 1;
  return manifest;
}

function area5Frames(mapIndex) {
  const composite = composites.area5;
  const [width, height] = composite.grid;
  return sequentialPairs.flatMap((pair) => {
    const layers = composite.layers.map(([scopeId, x, y, sourceWidth, sourceHeight]) => {
      const record = mapIndex.get(`cutout:area5:${pair}:${scopeId}`);
      if (!record) return null;
      return { scopeId, sourceWidth, sourceHeight, x, y, width: sourceWidth, height: sourceHeight, url: `/monitoring/padstow-preview/api/release-contract/historical-cutouts/area5/${pair}/${scopeId}` };
    });
    if (layers.some((layer) => !layer)) return [];
    return [{ pair: pair.toUpperCase(), label: `Survey ${"abcdef".indexOf(pair[0]) + 1} → ${"abcdef".indexOf(pair[2]) + 1}`, fromDate: dates[pair[0]], toDate: dates[pair[2]], status: "provisional", colourEncoding: "continuous-height-ramp-normalized", image: layers[0].url, imageLayers: layers, presentationOnly: true, note: "Finished Area 5 historical scope-cutout display frame." }];
  });
}

export function createReviewedReleaseApi({ applicationRoot, releaseConsumer, referenceMapRoot = process.env.PADSTOW_REFERENCE_MAP_ROOT || mapRootDefault, apiPrefix = "api/release-contract" }) {
  const root = path.resolve(applicationRoot);
  const mapRoot = path.resolve(referenceMapRoot);
  const mapManifestPath = path.resolve(process.env.PADSTOW_REFERENCE_MAP_MANIFEST || path.join(mapRoot, "reference-maps.json"));
  const sourceMapRoot = process.env.PADSTOW_REFERENCE_MAP_SOURCE_ROOT ? path.resolve(process.env.PADSTOW_REFERENCE_MAP_SOURCE_ROOT) : null;
  const sourceCutoutRoot = process.env.PADSTOW_AREA5_CUTOUT_ROOT ? path.resolve(process.env.PADSTOW_AREA5_CUTOUT_ROOT) : null;
  const derivativeRoot = process.env.PADSTOW_WEB_DERIVATIVE_ROOT ? path.resolve(process.env.PADSTOW_WEB_DERIVATIVE_ROOT) : null;
  const derivativeManifestPath = derivativeRoot && path.join(derivativeRoot, "web-derivatives.json");
  const verifiedReferences = new Map();
  const verifiedDerivatives = new Map();
  const publicPath = (value) => JSON.parse(JSON.stringify(value).replaceAll("/monitoring/padstow-preview/api/release-contract", `/${apiPrefix}`));
  function mapIndex() {
    try {
      const payload = JSON.parse(fs.readFileSync(mapManifestPath, "utf8"));
      if (!Array.isArray(payload.maps)) return new Map();
      return new Map(payload.maps.filter((item) => item && typeof item.key === "string" && typeof item.path === "string" && /^[a-f0-9]{64}$/i.test(item.sha256 || "")).map((item) => [item.key, item]));
    } catch { return new Map(); }
  }
  function derivativeIndex() {
    if (!derivativeManifestPath) return new Map();
    try {
      const payload = JSON.parse(fs.readFileSync(derivativeManifestPath, "utf8"));
      if (!Array.isArray(payload.items) || Array.isArray(payload.failures) && payload.failures.length) return new Map();
      return new Map(payload.items.filter((item) => item && typeof item.key === "string" && /^[a-f0-9]{64}$/i.test(item.sourceSha256 || "") && item.thumbnail && item.display).map((item) => [item.key, item]));
    } catch { return new Map(); }
  }
  function derivativeAsset(key, variant) {
    if (!derivativeRoot || !["thumbnail", "display"].includes(variant)) return null;
    const source = mapIndex().get(key);
    const record = derivativeIndex().get(key);
    if (!source || !record || record.sourceSha256.toLowerCase() !== source.sha256.toLowerCase()) return null;
    const derivative = record[variant];
    const file = derivative && safe(derivativeRoot, derivative.path);
    if (!file || !/^[a-f0-9]{64}$/i.test(derivative.sha256 || "")) return null;
    try {
      const stat = fs.statSync(file);
      const signature = `${stat.size}:${stat.mtimeMs}:${derivative.sha256}`;
      if (!stat.isFile() || Number(derivative.bytes) !== stat.size) return null;
      if (verifiedDerivatives.get(file) !== signature) {
        if (sha256(file).toLowerCase() !== derivative.sha256.toLowerCase()) return null;
        verifiedDerivatives.set(file, signature);
      }
      return { file, contentType: contentType(file), etag: `\"${derivative.sha256}\"`, cacheControl: "private, max-age=31536000, immutable" };
    } catch { return null; }
  }
  // Local acceptance can serve the immutable finished Processing Hub report
  // exports directly, but only when their recorded delivery-manifest checksum
  // matches. Production continues to use its versioned persistent-disk copy.
  function sourceReferenceAsset(item) {
    if (!item?.key) return null;
    if (sourceCutoutRoot && item.key.startsWith("cutout:area5:")) {
      const [, , pair, scope] = item.key.split(":");
      if (/^[a-f]-[b-f]$/.test(pair || "") && ["padstow-new", "rock", "wadebridge"].includes(scope)) {
        const code = `${pair[0]}${pair[2]}`.toUpperCase();
        const file = path.join(sourceCutoutRoot, "area_05", `${pair[0].toUpperCase()}_to_${pair[2].toUpperCase()}`, scope, `area5_${code}_${scope}_height.png`);
        return fs.existsSync(file) ? file : null;
      }
      return null;
    }
    if (!sourceMapRoot || !item.key.startsWith("map:")) return null;
    const [, areaId, pair, kind] = item.key.split(":");
    const areaCode = sourceMapAreas[areaId];
    if (!areaCode || !/^[a-f]-[b-g]$/.test(pair || "")) return null;
    const [from, to] = pair.toUpperCase().split("-");
    const folders = [`${from}_to_${to}`, `${from}-to-${to}`, `${from}-to_${to}`];
    if (areaId === "area3" && pair === "a-f") folders.push("A_to_E");
    const suffix = kind === "height" ? "-height-change-map.png" : "-sediment-gain-loss.png";
    for (const folder of folders) {
      const directory = path.join(sourceMapRoot, areaCode, "volume_rasters", folder);
      try {
        const candidates = fs.readdirSync(directory, { withFileTypes: true })
          .filter((entry) => entry.isFile() && entry.name.toLowerCase().startsWith(`${areaCode}-`) && entry.name.endsWith(suffix))
          .map((entry) => path.join(directory, entry.name));
        const dated = candidates.filter((file) => path.basename(file).includes(`-${sourceMapDates[pair[2]]}-`));
        const selected = candidates.length === 1 ? candidates[0] : dated.length === 1 ? dated[0] : null;
        if (selected) return selected;
      } catch { /* unavailable source folder is a contained missing asset */ }
    }
    return null;
  }
  function referenceAsset(key) {
    const item = mapIndex().get(key);
    const stagedFile = item && safe(mapRoot, item.path);
    // A partial local cache must not shadow the canonical checked source.
    // Try each permitted source independently and serve only a checksum match.
    for (const file of [stagedFile, sourceReferenceAsset(item)].filter(Boolean)) {
      try {
        if (!fs.existsSync(file)) continue;
        const stat = fs.statSync(file);
        if (!stat.isFile()) continue;
        const signature = `${stat.size}:${stat.mtimeMs}:${item.sha256}`;
        if (verifiedReferences.get(file) !== signature) {
          if (sha256(file).toLowerCase() !== item.sha256.toLowerCase()) continue;
          verifiedReferences.set(file, signature);
        }
        return { file, contentType: contentType(file) };
      } catch {
        // A failed checksum read is never served. Try the next allowed source.
      }
    }
    // A failed checksum read is never served. Keep the authenticated customer
    // process alive so a transient disk condition stays a contained miss.
    return null;
  }
  function outputAsset(release, areaId, type, scopeId) {
    const output = releaseOutput(release, areaId, type, scopeId);
    return output ? releaseConsumer.asset(output.id) : null;
  }
  function animationManifest(areaId) {
    const original = path.join(root, "public", "projects", "padstow-estuary", "trend-animation", "manifests", `${areaId}.json`);
    let manifest = fs.existsSync(original) ? JSON.parse(fs.readFileSync(original, "utf8")) : { areaId, label: areaId.replace("area", "Area "), grid: {}, frames: [] };
    const publicRoot = apiPrefix === "api/scan7-presentation" ? "/public/" : "/monitoring/padstow-preview/public/";
    manifest.frames = (manifest.frames || []).map((frame) => ({ ...frame, image: typeof frame.image === "string" ? frame.image.replace(/^\/public\//, publicRoot) : frame.image, zoneImages: Array.isArray(frame.zoneImages) ? frame.zoneImages.map((zone) => ({ ...zone, url: typeof zone.url === "string" ? zone.url.replace(/^\/public\//, publicRoot) : zone.url })) : frame.zoneImages }));
    if (typeof manifest.coverageImage === "string") manifest.coverageImage = manifest.coverageImage.replace(/^\/public\//, publicRoot);
    if (areaId === "area5") manifest.frames = area5Frames(mapIndex());
    if (composites[areaId]) {
      manifest = appendComposite(manifest, areaId);
    } else if (areaId === "area3") {
      const release = releaseConsumer.active();
      const output = releaseOutput(release, areaId, "trend-animation-continuous-frame") || releaseOutput(release, areaId, "trend-animation-frame");
      if (output) { manifest.frames = [...manifest.frames, { pair: "F-G", label: "Survey 6 → 7", fromDate: dates.f, toDate: dates.g, status: "provisional", colourEncoding: "continuous-red-positive-normalized", image: `/monitoring/padstow-preview/api/release-contract/assets/areas/${areaId}/trend-animation-frame?variant=continuous`, summary: area3ContinuousFgSummary, presentationOnly: true, note: "Continuous F-to-G display derivative aligned to the established timeline grid. Fixed-grid presentation-cell counts are provisional and are not volumetric statistics." }]; manifest.initialIndex = manifest.frames.length - 1; }
    }
    if ((manifest.frames || []).some((frame) => frame.status === "experimental") && !String(manifest.warning || "").includes("EXPERIMENTAL")) {
      manifest.warning = `EXPERIMENTAL historical frame status: ${manifest.warning || "review the evidence and limitations for each recorded interval."}`;
    }
    return manifest;
  }
  async function handle(request, response, relative) {
    if (!relative.startsWith(apiPrefix)) return false;
    relative = `api/release-contract${relative.slice(apiPrefix.length)}`;
    const release = releaseConsumer.active();
    if (relative === "api/release-contract") { sendJson(response, 200, reviewedContract(release)); return true; }
    if (relative === "api/release-contract/scoped-animation-review.mjs") {
      const file = path.join(root, "src", "padstow-scoped-animation-review.mjs");
      if (!fs.existsSync(file)) { response.writeHead(404); response.end(); return true; }
      response.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "private, no-store", "x-content-type-options": "nosniff" }); response.end(fs.readFileSync(file)); return true;
    }
    const animation = relative.match(/^api\/release-contract\/animation-manifest\/(area[1-8])$/);
    if (animation) { try { sendJson(response, 200, publicPath(animationManifest(animation[1]))); } catch { sendJson(response, 404, { error: "Animation manifest is unavailable" }); } return true; }
    const supportingManifest = relative.match(/^api\/release-contract\/supporting-imagery\/(area(?:1|2|3|4|5|8))$/);
    if (supportingManifest) {
      const areaId = supportingManifest[1];
      // Listing the manifest must remain lightweight: the individual image
      // endpoint performs checksum verification immediately before delivery.
      // Do not read hundreds of large source rasters merely to populate the
      // comparison picker.
      const historicalMaps = [...mapIndex().values()]
        .filter((item) => item.key.startsWith(`map:${areaId}:`))
        .map((item) => {
          const [, , pair, kind] = item.key.split(":");
          const derivative = derivativeIndex().get(item.key);
          const web = derivative && derivative.sourceSha256.toLowerCase() === item.sha256.toLowerCase()
            ? { thumbnail: derivative.thumbnail?.sha256, display: derivative.display?.sha256 }
            : null;
          return { pair, kind, web };
        });
      // The accepted r29 gallery shows one finished map per recorded pair and
      // kind.  Its already checksum-verified F-to-G report maps are part of
      // that same inventory; do not substitute multiple scoped delivery
      // assets for a single accepted reference-map card.
      sendJson(response, 200, { areaId, maps: historicalMaps });
      return true;
    }
    const supporting = relative.match(/^api\/release-contract\/supporting-imagery\/(area(?:1|2|3|4|5|8))\/([a-f]-[b-g])\/(height|classification)$/);
    if (supporting) {
      const query = new URL(request.url, "http://localhost").searchParams;
      const scope = query.get("scope") || undefined;
      const mapKey = `map:${supporting[1]}:${supporting[2]}:${supporting[3]}`;
      const variant = query.get("variant");
      const derivative = derivativeAsset(mapKey, variant);
      if (derivative && query.get("v") === derivative.etag.replaceAll('"', '')) { sendFile(response, request, derivative); return true; }
      const recordedMap = referenceAsset(mapKey);
      if (recordedMap) { sendFile(response, request, recordedMap); return true; }
      // This fallback exists only for releases whose verified reference-map
      // inventory genuinely lacks a recorded F-to-G report map.
      if (supporting[2] === "f-g") {
        const type = supporting[3] === "height" ? "comparison-height" : "comparison-classification";
        sendFile(response, request, outputAsset(release, supporting[1], type, scope));
      } else sendFile(response, request, null);
      return true;
    }
    const cutout = relative.match(/^api\/release-contract\/historical-cutouts\/(area5)\/([a-f]-[b-f])\/(padstow-new|rock|wadebridge)$/);
    if (cutout) { sendFile(response, request, referenceAsset(`cutout:area5:${cutout[2]}:${cutout[3]}`)); return true; }
    if (relative === "api/release-contract/assets/overview-hero") { const output = (release.outputs || []).find((item) => item.type === "overview-hero"); sendFile(response, request, output && releaseConsumer.asset(output.id)); return true; }
    const areaAsset = relative.match(/^api\/release-contract\/assets\/areas\/(area[1-8])\/(orthomosaic|dsm|contours|hero-image|section-profile|trend-classification|trend-manifest|trend-stats|comparison-height|comparison-classification|trend-animation-frame)$/);
    if (areaAsset) {
      const [, areaId, type] = areaAsset;
      const query = new URL(request.url, "http://localhost").searchParams;
      const scope = query.get("scope") || undefined;
      let asset;
      if (type === "trend-animation-frame") {
        const output = query.get("variant") === "continuous" ? releaseOutput(release, areaId, "trend-animation-continuous-frame") : query.get("pair") ? (release.outputs || []).find((item) => item.id === `${areaId}-${scope}-trend-animation-${query.get("pair")}`) : releaseOutput(release, areaId, "trend-animation-frame", scope);
        asset = output && releaseConsumer.asset(output.id);
      } else asset = outputAsset(release, areaId, type, scope);
      sendFile(response, request, asset); return true;
    }
    const byId = relative.match(/^api\/release-contract\/assets\/([a-z0-9-]+)$/);
    if (byId) { sendFile(response, request, releaseConsumer.asset(byId[1])); return true; }
    return false;
  }
  return { handle, reviewedContract };
}
