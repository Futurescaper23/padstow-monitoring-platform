import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
// Regression fixture: executes the actual renderer against a manifest-shaped test dataset.
// This deliberately is not a live browser or scientific/data acceptance test.
const source=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const between=(a,b)=>{const start=source.indexOf(a),end=source.indexOf(b,start+1);assert(start>=0&&end>start);return source.slice(start,end)};
const fn=[
  between('function renderVolumeTrendState(', 'async function renderAdmin('),
  between('function selectedCustomerRelease(', 'function formatTrendDate('),
  between('function renderVolumeReferenceGallery(', 'function renderVolumeReferenceSelector('),
  between('function setVolumeUnsupportedAreaLayout(', 'function renderVolumeLiveAreaCards('),
  between('function sortedTrendClasses(', 'function currentArea()'),
  between('function formatVolume(', '// The release contract is the source of truth'),
  between('function trendRoundCount(', 'function trendZoneInput('),
  between('function trendImageSrcForArea(', 'function trendMapCaptionForArea('),
].join('\n');
const nodes=new Map();
class Element {
 constructor(id){this.id=id;this.innerHTML='';this.textContent='';this.hidden=false;this.style={};this.parentElement={style:{}};this.attrs={};const classes=new Set();this.classList={add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x),toggle:(x,on)=>on?classes.add(x):classes.delete(x)};}
 set src(v){this.attrs.src=v} getAttribute(k){return this.attrs[k]||null} removeAttribute(k){delete this.attrs[k]}
 querySelectorAll(tag){return [...this.innerHTML.matchAll(/<img[^>]*?src="([^"]+)"/g)].map(m=>({getAttribute:()=>m[1]}))}
 querySelector(tag){return this.querySelectorAll(tag)[0]||null;}
}
const document={querySelector:()=>null,documentElement:{dataset:{}},getElementById:id=>{if(!nodes.has(id))nodes.set(id,new Element(id));return nodes.get(id);}};
const stats={survey_rounds:'ABCDEFG'.split('').map(id=>({id})),trend_classes:[{key:'stable',label:'Stable',area_m2:10,percent_of_classified_area:50,color_rgba:[180,180,180,255]},{key:'consistent_accretion',label:'Consistent accretion',area_m2:10,percent_of_classified_area:50,color_rgba:[34,94,168,255]}],classified_area:{valid_area_m2:20,coverage_percent_of_boundary:95},classification_threshold_m:0.05,classification_inputs:{cumulative_pairs:[{pair:'F->G',volume_stats:{added_volume_m3:22,removed_volume_m3:11,net_volume_m3:11,matching_cells_percent:95}}]}};
const ctx=vm.createContext({window:{},document,console,fetch:async()=>({ok:true,json:async()=>stats}),getComputedStyle:el=>({display:el.classList.contains('is-hidden')||el.hidden?'none':el.style.display||'block'})});
vm.runInContext(`
const state={surveyId:'padstow-scan7-customer-release-r35-full-operator-accepted',areaId:'area1'};
const releaseAreas=[1,2,3,4,5,8],zones={1:['dunes','hawkers','tregirls'],2:['brea-hill','estuary','trebetherick'],3:[''],4:['beach','iron-bridge','padstow'],5:['padstow-new','rock','wadebridge'],8:['central','padstow','wadebridge']};
const areas=Array.from({length:8},(_,i)=>({id:'area'+(i+1),label:'Area '+(i+1),overviewCode:'A'+(i+1)}));
const areaOutputs=releaseAreas.flatMap(n=>[{id:'area'+n+'-trend-classification',type:'trend-classification',path:'trend.png'},{id:'area'+n+'-trend-stats',type:'trend-stats',path:'trend.json'},...['height','classification'].map(t=>({id:'area'+n+'-report-'+t,type:'comparison-'+t,path:'area'+n+'_fg_'+t+'.webp'})),...zones[n].flatMap(z=>['height','classification'].map(t=>({id:['area'+n,z,'comparison',t].filter(Boolean).join('-'),type:'comparison-'+t,path:['area'+n,'FG',z,t].filter(Boolean).join('_')+'.png'}))),...(n===4?zones[n].flatMap(z=>['AB','BC','CD','DE','EF','FG'].map(pair=>({id:'area4-'+z+'-trend-animation-'+pair.toLowerCase(),type:'trend-animation-frame',path:'area4_'+z+'_'+pair+'_animation.png'}))):n===3?[{id:'area3-trend-animation-frame-fg',type:'trend-animation-frame',path:'area3_FG_animation.png'},{id:'area3-trend-animation-continuous-frame-fg',type:'trend-animation-continuous-frame',path:'area3_FG_animation_continuous.png'}]:[])].map(x=>({...x,areaId:'area'+n,technicalValidation:'passed'})));
const contract={releaseId:'padstow-scan7-customer-release-r35-full-operator-accepted',projectId:'padstow-estuary',technicalValidation:'passed',customerPublication:'approved-pending-technical-cutover',scientificApproval:'operator-accepted-with-disclosed-coverage-limitations',outputs:areaOutputs};
const project={id:'padstow-estuary',customerDeliveryRelease:contract,surveys:[{id:'scan_06',label:'Scan 6',shortDate:'Oct'},{id:contract.releaseId,label:'Scan 7',shortDate:'Nov'}],volumeChangeComparisons:{[contract.releaseId]:{baselineSurveyId:'scan_06',areas:Object.fromEntries(releaseAreas.map(n=>['area'+n,{polygons:zones[n].map(z=>({label:z||'boundary',gainM3:100,lossM3:20,netM3:80,confidence:'95% matching cells'}))}]))}}};
const currentProject=()=>project,currentArea=()=>areas.find(x=>x.id===state.areaId),currentSurvey=()=>project.surveys.find(x=>x.id===state.surveyId);
const els=new Proxy({}, {get:(_,p)=>document.getElementById(p)});
const liveVolumeAreaIds=()=>releaseAreas.map(n=>'area'+n),renderVolumeQuickAreas=()=>{},renderVolumeLiveAreaCards=()=>'',loadSharedAreaPolygons=async()=>[],mergeVolumePolygons=a=>a,activeComparisonSurvey=()=>project.surveys[0],currentVolumeDataset=()=>project.volumeChangeComparisons[state.surveyId],trendAreaCachePromises=new Map();
const surveyAssetCandidates=()=>['/assets/fixture.svg'],surveyAssetPath=()=>'/assets/fixture.svg',resolveExistingAsset=async x=>x[0]||'',comparisonAssetCandidates=()=>['/assets/historic.svg'],volumeComparisonDefinitions=()=>[{key:'ef',label:'Survey 5 vs Survey 6'}],VOLUME_COMPARISON_DEFINITIONS=[{key:'ab',label:'Survey 1 vs Survey 2'}];
const metric=(a,b,c)=>'<div>'+a+' '+b+' '+c+'</div>',detail=metric,escapeHtml=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),escapeAttr=escapeHtml,fixed=(x,n)=>Number(x).toFixed(n);
const currentProjectContent=()=>null,shouldShowTrendClasses=()=>true,trendScopeNoteForArea=()=>'',trendMetaSummaryForArea=()=>'',trendPairSummaries=()=>[],trendMapCaptionForArea=()=>'',trendLightboxTitleForArea=(_,a)=>a,trendLightboxCaptionForArea=()=>'',prepareTrendMapImages=()=>{};
`+fn+`
window.runVolume=async n=>{state.areaId='area'+n;await renderVolume();return {gallery:[...els.volumeImageryGrid.querySelectorAll('img')].map(x=>x.getAttribute('src')),trend:els.volumeTrendBody.querySelector('img')?.getAttribute('src'),trendVisible:getComputedStyle(els.volumeTrendPanel).display!=='none',referenceVisible:getComputedStyle(els.volumeReferencePanel).display!=='none',viewer:els.volumeViewerFrame.getAttribute('src'),metrics:els.volumeMetricGrid.innerHTML,summary:els.volumeSummary.textContent}};
`,ctx,{importModuleDynamically:()=>import(new URL("../public/projects/padstow-estuary/trend-animation/release-trend-frames.mjs",import.meta.url))});
for(const n of [1,2,3,4,5,8,6,7,1]){
 const result=await ctx.window.runVolume(n);
 if([6,7].includes(n)){assert(!result.trend);assert(!result.viewer);assert.match(result.summary,/no volumetric or trend/);assert(!result.metrics.trim());}
 else {const valid=result.gallery.filter(x=>x.startsWith('/api/release-contract/assets/'));assert(result.trendVisible&&result.referenceVisible,'area '+n+' hidden');assert.equal(result.trend,'/api/release-contract/assets/area'+n+'-trend-classification');assert.equal(valid.filter(x=>x.includes('-report-')).length,2);assert.equal(valid.filter(x=>x.includes('comparison-')||x.includes('animation')).length,0);assert(result.viewer?.includes('viewer-area'));assert.match(result.metrics,/Net change/);assert(!result.metrics.includes('Awaiting values'));}
 console.log('Area '+n+' renderer fixture PASS: '+result.gallery.length+' maps/frames, trend='+Boolean(result.trend)+', viewer='+Boolean(result.viewer));
}
console.log('Renderer fixture PASS: all six eligible areas, both exemptions, switching back.');

