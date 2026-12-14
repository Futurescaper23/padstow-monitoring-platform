import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// This is an index-only recovery. It reads the existing validated scene
// metadata and makes no point-cloud, image, or scientific-result changes.
const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = "G:\\My Drive\\Futurescaping\\CODEX\\Active Projects\\area3d-change-viewer\\output\\hosted_assets";

const targets = [
  { viewer: "viewer-area1-local", areas: ["area1"], defaultArea: "area1" },
  { viewer: "viewer-area2-local", areas: ["area2"], defaultArea: "area2" },
  { viewer: "viewer-area3-local", areas: ["area3", "area5"], defaultArea: "area3" },
  { viewer: "viewer-area4-local", areas: ["area4"], defaultArea: "area4" }
];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function pathsFor(metadata) {
  const prefix = `${metadata.area_id}/${metadata.dataset_id}`;
  return {
    metadata: `${prefix}/scene_metadata.json`,
    draped: `${prefix}/change_overlay_draped.ply`,
    true_z: `${prefix}/change_overlay_true_z.ply`,
    site_map: `${prefix}/${metadata.site_underlay?.path || "site_underlay.png"}`
  };
}

function areaIndex(areaId) {
  const directory = path.join(sourceRoot, areaId);
  const datasets = fs.readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => readJson(path.join(directory, entry.name, "scene_metadata.json")))
    .sort((a, b) => a.dataset_id.localeCompare(b.dataset_id))
    .map(metadata => ({
      id: metadata.dataset_id,
      label: metadata.label,
      display_label: metadata.display_label,
      area_id: metadata.area_id,
      area_label: metadata.area_label,
      terrain_label: metadata.terrain_label,
      description: metadata.description,
      survey_labels: metadata.survey_labels,
      subarea_label: metadata.subarea_label || null,
      stats: metadata.stats,
      parts: metadata.parts || [],
      paths: pathsFor(metadata)
    }));
  if (!datasets.length) throw new Error(`No scene metadata found for ${areaId}.`);
  const first = datasets[0];
  return {
    id: areaId,
    label: first.area_label,
    terrain_label: first.terrain_label,
    survey_labels: first.survey_labels,
    default_dataset_id: datasets.some(dataset => dataset.id === "f-g") ? "f-g" : datasets.at(-1).id,
    datasets
  };
}

for (const target of targets) {
  const index = {
    title: "Sediment Change Viewer",
    default_area_id: target.defaultArea,
    areas: target.areas.map(areaIndex)
  };
  const output = path.join(appRoot, "public", "projects", "padstow-estuary", target.viewer, "output", "processed", "scene_index.json");
  fs.writeFileSync(output, `${JSON.stringify(index, null, 2)}\n`);
  console.log(`${target.viewer}: ${index.areas.map(area => `${area.id}=${area.datasets.length}`).join(", ")}`);
}
