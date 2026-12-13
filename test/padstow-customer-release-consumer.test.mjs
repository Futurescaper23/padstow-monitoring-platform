import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createPadstowReleaseConsumer } from "../src/padstow-release-consumer.mjs";

const sha256 = value => crypto.createHash("sha256").update(value).digest("hex");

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
      sha256: sha256("approved visual asset"), scientificApproval, customerPublication, deliveryClass: "visual-survey-deliverable"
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
