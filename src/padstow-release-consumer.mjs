import fs from "node:fs";
import path from "node:path";

const baseline = { releaseId:"padstow-scan6-7518a442", customerPublication:"published", source:"legacy-static-scan6-baseline", rollback:true };
const safe = (root, relative) => { const file=path.resolve(root,relative); return file.startsWith(`${path.resolve(root)}${path.sep}`)?file:null; };

export function createPadstowReleaseConsumer({ recordRoot=process.env.PADSTOW_RELEASE_RECORD_ROOT, assetRoot=process.env.PADSTOW_RELEASE_ASSET_ROOT, localDevelopment=process.env.PADSTOW_RELEASE_LOCAL_DEVELOPMENT==="true", testReleaseId=process.env.PADSTOW_TEST_RELEASE_ID }={}) {
  function record(id){ if(!recordRoot||!/^[a-z0-9-]+$/.test(id||"")) return null; try { return JSON.parse(fs.readFileSync(path.join(recordRoot,`${id}.json`),"utf8")); } catch { return null; } }
  function active(){ const candidate=testReleaseId&&localDevelopment?record(testReleaseId):null; if(candidate && candidate.projectId==="padstow-estuary") return {...candidate,localPreview:true}; return baseline; }
  return { active, asset(outputId){ const release=active(); if(!release.localPreview||!assetRoot) return null; const output=release.captures?.flatMap(x=>x.outputs||[]).find(x=>x.id===outputId); if(!output) return null; const file=safe(assetRoot,output.path); return file&&fs.existsSync(file)?{file,type:output.type}:null; } };
}
