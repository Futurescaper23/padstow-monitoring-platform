import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const baseline = Object.freeze({
  releaseId: "padstow-scan6-7518a442",
  customerPublication: "published",
  source: "legacy-static-scan6-baseline",
  rollback: true
});
const releaseIdPattern = /^[a-z0-9][a-z0-9-]{2,127}$/;
const outputIdPattern = /^[a-z0-9][a-z0-9-]{2,127}$/;
const safe = (root, relative) => {
  if (typeof relative !== "string" || !relative.trim()) return null;
  const base = path.resolve(root);
  const file = path.resolve(base, relative);
  return file.startsWith(`${base}${path.sep}`) ? file : null;
};
const fileChecksum = file => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

/**
 * Customer delivery is disk-backed: only a checksum-verified contract selected
 * by the reviewed active-release pointer is eligible. Drafts are never read.
 */
export function createPadstowReleaseConsumer({
  deliveryRoot = process.env.PADSTOW_CUSTOMER_DELIVERY_ROOT || "/var/data/padstow/customer-delivery"
} = {}) {
  const pointerPath = path.join(deliveryRoot, "active-release.json");
  const readJson = file => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } };

  function publishedContract() {
    const pointer = readJson(pointerPath);
    if (!pointer || !releaseIdPattern.test(pointer.releaseId || "") || !/^[a-f0-9]{64}$/i.test(pointer.contractSha256 || "")) return null;
    const releaseRoot = path.join(deliveryRoot, "releases", pointer.releaseId);
    const contractPath = path.join(releaseRoot, "delivery-contract.json");
    if (!fs.existsSync(contractPath) || fileChecksum(contractPath).toLowerCase() !== pointer.contractSha256.toLowerCase()) return null;
    const contract = readJson(contractPath);
    if (!contract || contract.releaseId !== pointer.releaseId || contract.projectId !== "padstow-estuary") return null;
    if (contract.technicalValidation !== "passed" || contract.scientificApproval !== "approved" || contract.customerPublication !== "published") return null;
    if (!Array.isArray(contract.captures) || !contract.captures.every(validCapture)) return null;
    if (!Array.isArray(contract.outputs) || !contract.outputs.every(validOutput)) return null;
    return { ...contract, source: "customer-delivery-disk", localPreview: false, releaseRoot };
  }

  function active() {
    const contract = publishedContract();
    if (!contract) return baseline;
    const { releaseRoot, ...publicContract } = contract;
    return publicContract;
  }

  function asset(outputId) {
    if (!outputIdPattern.test(outputId || "")) return null;
    const contract = publishedContract();
    if (!contract) return null;
    const output = contract.outputs.find(item => item.id === outputId);
    if (!output) return null;
    const file = safe(contract.releaseRoot, output.path);
    if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
    if (fileChecksum(file).toLowerCase() !== output.sha256.toLowerCase()) return null;
    return { file, type: output.type, cacheControl: output.cacheControl || "public, max-age=86400" };
  }

  return { active, asset };
}

function validOutput(output) {
  return Boolean(
    output && outputIdPattern.test(output.id || "") && typeof output.type === "string" &&
    typeof output.path === "string" && /^[a-f0-9]{64}$/i.test(output.sha256 || "") &&
    output.customerPublication === "published" && output.scientificApproval === "approved" &&
    output.deliveryClass !== "internal-restricted"
  );
}

function validCapture(capture) {
  return Boolean(
    capture && /^area[1-8]$/.test(capture.areaId || "") &&
    /^\d{4}-\d{2}-\d{2}$/.test(capture.acquisitionDate || "") &&
    Array.isArray(capture.outputs) && capture.outputs.every((output) => outputIdPattern.test(output?.id || ""))
  );
}
