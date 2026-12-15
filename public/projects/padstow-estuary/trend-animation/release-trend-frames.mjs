// The customer release contract is the authority for the latest observed comparison.
// A standalone PNG is not an aligned historical animation grid.
export const RELEASE_ANIMATION_AREAS = Object.freeze(["area1", "area2", "area3", "area4", "area5", "area8"]);
export function isCustomerScan7Release(release) {
  return release?.projectId === "padstow-estuary" &&
    /^padstow-scan7-/.test(release?.releaseId || "") &&
    release.technicalValidation === "passed" &&
    ((release.scientificApproval === "approved" && release.customerPublication === "published") ||
     (release.scientificApproval === "operator-accepted-with-disclosed-coverage-limitations" &&
      release.customerPublication === "approved-pending-technical-cutover"));
}
export function latestReleaseFrame(release, areaId, previousFrame = null, reportManifest = null) {
  if (!isCustomerScan7Release(release) || !RELEASE_ANIMATION_AREAS.includes(areaId)) return null;
  // These contract outputs are the delivered F-G gain/loss visual derivatives.
  // Do not substitute a cumulative trend classification or a 3D scene.
  const scopes = (release.outputs || []).filter(output =>
    output.areaId === areaId && output.type === "comparison-classification" &&
    output.technicalValidation === "passed" && output.deliveryClass !== "internal-restricted" &&
    /^area[1-8]_FG(?:_[a-z0-9-]+)?_classification\.png$/i.test(String(output.path).split("/").pop()) &&
    /^[a-z0-9-]+$/.test(output.id || "")
  ).map(output => ({
    label: output.scope?.label || "Survey area",
    url: "/api/release-contract/assets/" + encodeURIComponent(output.id),
    id: output.id
  }));
  const report = finishedReportSheets(release,areaId,reportManifest).find(x=>x.pair==="fg"&&x.type==="classification");
  if(report) scopes.unshift({label:"Whole-area report",url:report.url,id:"report-fg"});
  if (!scopes.length) return null;
  const toDate = (release.captures || []).find(x => x.areaId === areaId)?.acquisitionDate || null;
  return {
    pair:"F-G",label:"Survey 6 → 7",fromDate:previousFrame?.toDate || null,toDate,
    status:"provisional",coverageLabel:"Registered F–G maps",
    image:scopes[0].url,nativeScopes:scopes,nativeGrid:true,
    coverageNote:report?"Original whole-area gain/loss report and separate registered zone images. These are not aligned animation grids; historical shadows and 1 m cell summaries are unavailable.":"Separate registered zone presentation rasters. Not spatially aligned to the historical animation grid; historical shadows and 1 m cell summaries are disabled for this frame."
  };
}
export function withLatestReleaseFrame(manifest, release, areaId, reportManifest=null) {
  const latest = latestReleaseFrame(release,areaId,manifest?.frames?.at(-1),reportManifest);
  if(!latest)return manifest;
  const base=manifest || {
    areaId,label:"Area "+areaId.slice(4),grid:{width:1,height:1,resolutionM:1,thresholdM:0.05,limitM:0.5},
    frames:["A-B","B-C","C-D","D-E","E-F"].map((pair,i)=>({pair,label:"Survey "+(i+1)+" → "+(i+2),status:"unavailable",reason:"No historical animation frame was supplied for this area."}))
  };
  const sheets=finishedReportSheets(release,areaId,reportManifest);
  const history=base.frames.filter(x=>x.pair!=="F-G").map(frame=>{
    if(manifest || frame.status!=="unavailable")return frame;
    const report=sheets.find(x=>x.pair===frame.pair.replace("-","").toLowerCase()&&x.type==="classification");
    if(!report)return frame;
    return {...frame,status:"provisional",image:report.url,nativeScopes:[{label:"Whole-area report",url:report.url,id:"report-"+report.pair}],nativeGrid:true,coverageLabel:"Report sheet",coverageNote:"Original comparison report, not a spatially aligned 1 m animation grid. No cell counts or historical shadow are generated."};
  });
  const frames=[...history,latest];
  return {...base,frames,releaseLatest:true,initialIndex:frames.length-1};
}


// The additional maps are genuine finished report sheets, never raw zone rasters.
// The special review root is activated only by a deliberately separate review page.
// Normal deployments use release-contract outputs instead.
export const REFERENCE_REVIEW_ROOT="/padstow-r35-reference-sheets-review/";
let reviewSheetsPromise;
export async function loadReviewSheets(release) {
  if(!isCustomerScan7Release(release) || release.releaseId!=="padstow-scan7-customer-release-r35-full-operator-accepted" ||
    typeof document==="undefined" || document.querySelector('meta[name="padstow-reference-sheet-review"]')?.content!==REFERENCE_REVIEW_ROOT) return null;
  if(!reviewSheetsPromise)reviewSheetsPromise=fetch(REFERENCE_REVIEW_ROOT+"manifest.json",{cache:"no-store"}).then(r=>r.ok?r.json():null).catch(()=>null);
  const manifest=await reviewSheetsPromise;
  return manifest?.schema==="padstow-reference-sheets-review-v1" && manifest.baseReleaseId===release.releaseId ? manifest : null;
}
export function finishedReportSheets(release,areaId,manifest) {
  if(!isCustomerScan7Release(release)||!RELEASE_ANIMATION_AREAS.includes(areaId))return [];
  const records=[];
  const add=(pair,type,url,sourceName)=>{
    if(!/^[a-f][b-g]$/.test(pair)||pair[0]>=pair[1]||!["height","classification"].includes(type))return;
    if(records.some(r=>r.pair===pair && r.type===type))return;
    records.push({pair,type,url,sourceName});
  };
  for(const o of release.outputs||[]){
    if(o.areaId!==areaId||o.technicalValidation!=="passed"||o.deliveryClass==="internal-restricted")continue;
    const name=String(o.path).split("/").pop();
    const report=name.match(/^area_0?([1-8])-([A-G])_to_([A-G])-\d{4}-\d{2}-\d{2}-(height-change-map|sediment-gain-loss)\.(?:png|webp)$/i);
    const derivative=name.match(/^area([1-8])_([a-g])([a-g])_(height|classification)\.webp$/i);
    const m=report||derivative;
    if(!m||areaId!=="area"+m[1]||!/^[-a-z0-9]+$/.test(o.id||""))continue;
    const type=m[4]==="height-change-map"||m[4]==="height"?"height":"classification";
    if(o.type!==(type==="height"?"comparison-height":"comparison-classification"))continue;
    add((m[2]+m[3]).toLowerCase(),type,"/api/release-contract/assets/"+encodeURIComponent(o.id),name);
  }
  if(manifest?.schema==="padstow-reference-sheets-review-v1" && manifest.baseReleaseId===release.releaseId && Array.isArray(manifest.files)){
    for(const f of manifest.files){
      if(f.areaId!==areaId||f.path!==areaId+"_"+f.pair+"_"+f.type+".webp"||!/^([0-9a-f]{64})$/.test(f.sha256||"")||!(f.bytes>0))continue;
      add(f.pair,f.type,REFERENCE_REVIEW_ROOT+"assets/"+f.path,f.sourceName);
    }
  }
  return records.sort((a,b)=>a.pair.localeCompare(b.pair)||a.type.localeCompare(b.type));
}
