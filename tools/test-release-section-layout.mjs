import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const app = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const css = fs.readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const source = app.slice(app.indexOf("function customerSurveyRoundLabel("), app.indexOf("async function loadProjectDataset()"));
assert.ok(source.includes("customerSurveyRoundLabel"));
const label = vm.runInNewContext(source + "\ncustomerSurveyRoundLabel");
const release = {
  projectId: "padstow-estuary",
  releaseId: "padstow-scan7-customer-release-r35-full-operator-accepted",
  survey: { id: "scan-g", label: "Padstow Scan 7", dateFrom: "2026-11-25", dateTo: "2026-11-26" }
};
assert.equal(label(release, ["2026-11-26", "2026-11-25"]), "Survey Round 7 - 25 and 26 November 2026");
assert.equal(label({...release, survey: {label: "Padstow Scan 7"}}, ["invalid", "2026-11-26", "2026-11-25"]), "Survey Round 7 - 25 and 26 November 2026");
assert.equal(label({...release, survey: {label: "Padstow Scan 7", dateFrom: "2026-11-26", dateTo: "2026-11-26"}}, []), "Survey Round 7 - 26 November 2026");
assert.equal(label({...release, survey: {label: "Padstow Scan 7", dateFrom: "2026-12-31", dateTo: "2027-01-01"}}, []), "Survey Round 7 - 31 December 2026 to 1 January 2027");
assert.equal(label({...release, projectId:"another-project"}, []), "Padstow Scan 7");
assert.equal(label({...release, survey: {label: "Padstow Scan 7"}}, []), "Padstow Scan 7");
assert.match(app, /id: release\.releaseId,\s*label: customerSurveyRoundLabel\(release, dates\)/);

const left = html.slice(html.indexOf('<div class="section-analysis-chart">'), html.indexOf('<div id="sectionComparisonSummary"'));
assert.match(left, /<svg id="profileChart"[^>]*><\/svg>\s*<div class="section-profile-toolbar section-chart-toolbar">/);
assert.match(left, /id="sectionProfileControls"/);
assert.match(left, /id="sectionProfileLegend"/);
for (const id of ["profileChart", "sectionProfileControls", "sectionProfileLegend", "sectionDifferenceValue", "sectionDifferenceInset"]) {
  assert.equal(html.split('id="' + id + '"').length - 1, 1, id + " must retain exactly one binding");
}
assert.match(css, /\.section-analysis-chart\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/);
assert.match(css, /#profileChart\s*\{[^}]*height:\s*auto;[^}]*aspect-ratio:\s*3 \/ 1;/);
console.log("PASS: verified Survey Round 7 title, fallback dates and section-chart control placement; original bindings preserved.");
