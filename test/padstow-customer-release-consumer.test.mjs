import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createPadstowReleaseConsumer } from "../src/padstow-release-consumer.mjs";

const sha256 = value => crypto.createHash("sha256").update(value).digest("hex");
const fileSha256 = file => sha256(fs.readFileSync(file));

function fixture({ scientificApproval = "approved", customerPublication = "published" } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "padstow-delivery-"));
  const releaseId = "padstow-scan7-r29";
  const releaseRoot = path.join(root, "releases", releaseId);
  fs.mkdirSync(path.join(releaseRoot, "assets"), { recursive: true });
  fs.writeFileSync(path.join(releaseRoot, "assets", "area1-ortho.png"), "approved visual asset");
  const contract = {
    releaseId, projectId: "padstow-estuary", technicalValidation: "passed",
    scientificApproval, customerPublication,
    captures: [{ areaId: "area1", acquisitionDate: "2026-11-25", outputs: [{ id: "area1-ortho" }] }],
    outputs: [{
      id: "area1-ortho", areaId: "area1", type: "orthomosaic", path: "assets/area1-ortho.png",
      sha256: sha256("approved visual asset"), technicalValidation: "passed", scientificApproval, customerPublication, deliveryClass: "visual-survey-deliverable"
    }]
  };
  const contractText = JSON.stringify(contract);
  fs.writeFileSync(path.join(releaseRoot, "delivery-contract.json"), contractText);
  fs.writeFileSync(path.join(root, "active-release.json"), JSON.stringify({ releaseId, contractSha256: sha256(contractText) }));
  return { root, releaseRoot };
}

test("falls back to the verified Scan 6 baseline when no active delivery pointer exists", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "padstow-delivery-empty-"));
  try {
    const consumer = createPadstowReleaseConsumer({ deliveryRoot: root });
    assert.equal(consumer.active().releaseId, "padstow-scan6-7518a442");
    assert.equal(consumer.asset("area1-ortho"), null);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test("permits the exact operator-approved cutover state only after contract and output validation", () => {
  const { root, releaseRoot } = fixture({
    scientificApproval: "operator-accepted-with-disclosed-coverage-limitations",
    customerPublication: "approved-pending-technical-cutover"
  });
  try {
    const consumer = createPadstowReleaseConsumer({ deliveryRoot: root });
    assert.equal(consumer.active().releaseId, "padstow-scan7-r29");
    assert.equal(consumer.asset("area1-ortho").file, path.join(releaseRoot, "assets", "area1-ortho.png"));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test("refuses a pending release even when its pointer and contract checksum are valid", () => {
  const { root } = fixture({ scientificApproval: "pending", customerPublication: "not-published" });
  try {
    const consumer = createPadstowReleaseConsumer({ deliveryRoot: root });
    assert.equal(consumer.active().releaseId, "padstow-scan6-7518a442");
    assert.equal(consumer.asset("area1-ortho"), null);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test("serves only a checksum-verified published output from the active release directory", () => {
  const { root, releaseRoot } = fixture();
  try {
    const consumer = createPadstowReleaseConsumer({ deliveryRoot: root });
    assert.equal(consumer.active().releaseId, "padstow-scan7-r29");
    assert.equal(consumer.asset("area1-ortho").file, path.join(releaseRoot, "assets", "area1-ortho.png"));
    fs.writeFileSync(path.join(releaseRoot, "assets", "area1-ortho.png"), "changed");
    assert.equal(consumer.asset("area1-ortho"), null);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test("permits an explicitly marked pending release only in an isolated acceptance configuration", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "padstow-delivery-acceptance-"));
  const sourcesRoot = fs.mkdtempSync(path.join(os.tmpdir(), "padstow-delivery-sources-"));
  try {
    const releaseId = "padstow-scan7-candidate-r30";
    const releaseRoot = path.join(root, "releases", releaseId);
    const assetsRoot = path.join(sourcesRoot, "assets");
    fs.mkdirSync(releaseRoot, { recursive: true });
    fs.mkdirSync(assetsRoot, { recursive: true });
    fs.writeFileSync(path.join(assetsRoot, "area1.csv"), "section_id,label,sort_order,height_m,distance_m\nA1-01,Section 1,1,1,0\n");
    const contract = {
      releaseId, projectId: "padstow-estuary", technicalValidation: "passed",
      scientificApproval: "pending", customerPublication: "not-published", acceptanceTestOnly: true,
      captures: [{ areaId: "area1", acquisitionDate: "2026-11-25", outputs: [{ id: "area1-profile" }] }],
      outputs: [{
        id: "area1-profile", areaId: "area1", type: "section-profile", sourceId: "fixture-source", path: "assets/area1.csv",
        sha256: fileSha256(path.join(assetsRoot, "area1.csv")), technicalValidation: "passed", scientificApproval: "pending", customerPublication: "not-published", deliveryClass: "customer-display-derivative"
      }]
    };
    const contractText = JSON.stringify(contract);
    fs.writeFileSync(path.join(releaseRoot, "delivery-contract.json"), contractText);
    fs.writeFileSync(path.join(root, "active-release.json"), JSON.stringify({ releaseId, contractSha256: sha256(contractText) }));
    const rootsPath = path.join(root, "acceptance-sources.json");
    fs.writeFileSync(rootsPath, JSON.stringify({ roots: { "fixture-source": sourcesRoot } }));

    const productionConsumer = createPadstowReleaseConsumer({ deliveryRoot: root });
    assert.equal(productionConsumer.active().releaseId, "padstow-scan6-7518a442");
    const acceptanceConsumer = createPadstowReleaseConsumer({ deliveryRoot: root, acceptanceTest: true, acceptanceSourceRootsPath: rootsPath });
    assert.equal(acceptanceConsumer.active().releaseId, releaseId);
    assert.equal(acceptanceConsumer.active().acceptanceTest, true);
    assert.equal(acceptanceConsumer.asset("area1-profile").file, path.join(assetsRoot, "area1.csv"));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(sourcesRoot, { recursive: true, force: true });
  }
});
