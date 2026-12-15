import assert from "node:assert/strict";
import {withLatestReleaseFrame,latestReleaseFrame,RELEASE_ANIMATION_AREAS} from "../public/projects/padstow-estuary/trend-animation/release-trend-frames.mjs";
import {validateReviewManifest,available,contiguousHistory} from "../public/projects/padstow-estuary/trend-animation/animation-model.mjs";
const release={releaseId:"padstow-scan7-customer-release-r35-full-operator-accepted",projectId:"padstow-estuary",technicalValidation:"passed",scientificApproval:"operator-accepted-with-disclosed-coverage-limitations",customerPublication:"approved-pending-technical-cutover",captures:RELEASE_ANIMATION_AREAS.map(areaId=>({areaId,acquisitionDate:"2026-11-26"})),outputs:RELEASE_ANIMATION_AREAS.flatMap(areaId=>(areaId==="area3"?["boundary"]:["first","second","third"]).map(scope=>({id:areaId+"-"+scope+"-comparison-classification",areaId,type:"comparison-classification",path:areaId+"_FG_"+scope+"_classification.png",scope:{label:scope},technicalValidation:"passed"})))};
for(const areaId of RELEASE_ANIMATION_AREAS){
 const historical={areaId,label:areaId,grid:{width:303,height:665},frames:[{pair:"E-F",label:"Survey 5 → 6",status:"provisional",toDate:"2026-10-29",image:"/legacy.png"}]};
 const manifest=withLatestReleaseFrame(areaId==="area5"?null:historical,release,areaId);
 assert(validateReviewManifest(manifest,areaId));
 assert.equal(manifest.frames.at(-1).pair,"F-G");assert(available(manifest.frames.at(-1)));
 assert.equal(manifest.initialIndex,manifest.frames.length-1);
 assert(manifest.frames.at(-1).nativeGrid);
 assert.equal(manifest.frames.at(-1).nativeScopes.length,areaId==="area3"?1:3);
 assert(manifest.frames.at(-1).nativeScopes.every(x=>x.url.startsWith("/api/release-contract/assets/")));
 if(areaId==="area5")assert(manifest.frames.slice(0,-1).every(x=>!available(x)));
 else assert.deepEqual(manifest.frames[0],historical.frames[0]);
}
for(const areaId of ["area6","area7"])assert.equal(latestReleaseFrame(release,areaId),null);
assert.equal(latestReleaseFrame({...release,technicalValidation:"pending"},"area1"),null);
assert.equal(latestReleaseFrame({...release,customerPublication:"not-published"},"area1"),null);
assert.equal(latestReleaseFrame({...release,outputs:release.outputs.map(x=>({...x,deliveryClass:"internal-restricted"}))},"area1"),null);
assert.equal(latestReleaseFrame({...release,outputs:release.outputs.map(x=>({...x,type:"trend-classification"}))},"area1"),null);
console.log("PASS: six F–G frames select only genuine registered comparisons; Area 5 historical gaps, 6/7 exemptions and publication restrictions preserved.");

const {finishedReportSheets}=await import("../public/projects/padstow-estuary/trend-animation/release-trend-frames.mjs");
const includedReportManifest={schema:"padstow-reference-sheets-review-v1",baseReleaseId:release.releaseId,files:RELEASE_ANIMATION_AREAS.flatMap(areaId=>["ab","bc","cd","de","ef","fg"].flatMap(pair=>["height","classification"].map(type=>({areaId,pair,type,path:areaId+"_"+pair+"_"+type+".webp",sha256:"a".repeat(64),bytes:100}))))};
for(const areaId of RELEASE_ANIMATION_AREAS){
 const m=withLatestReleaseFrame(null,release,areaId,includedReportManifest);
 assert(validateReviewManifest(m,areaId));
 assert.equal(m.frames.filter(available).length,6);
 assert(m.frames.at(-1).nativeScopes[0].url.endsWith(areaId+"_fg_classification.webp"));
 assert.equal(finishedReportSheets(release,areaId,includedReportManifest).length,12);
}
assert.equal(finishedReportSheets(release,"area6",includedReportManifest).length,0);
assert.equal(finishedReportSheets({...release,customerPublication:"not-published"},"area1",includedReportManifest).length,0);
assert.equal(finishedReportSheets(release,"area1",{...includedReportManifest,baseReleaseId:"wrong"}).length,0);
assert.equal(finishedReportSheets(release,"area1",{...includedReportManifest,files:[{...includedReportManifest.files[0],path:"../../bad.webp"}]}).length,0);
console.log("PASS: finished whole-area sheets supplement F–G and recover Area 5 report playback without fake aligned cells.");
