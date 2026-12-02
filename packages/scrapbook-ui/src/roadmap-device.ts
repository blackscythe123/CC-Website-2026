// Decides whether a device gets the 3D roadmap or the plain accessible list. Pure: callers pass what they measured.
export type DeviceInfo={reducedMotion:boolean;deviceMemory?:number;hardwareConcurrency?:number;webgl:boolean};
export type RoadmapRender={view:'3d'|'list';reason:'reduced-motion'|'low-end-device'|'no-webgl'|null};

/** Max device pixel ratio the 3D scene renders at (retina phones are the slowest to fill). */
export const ROADMAP_PIXEL_RATIO_CAP=1.5;
export const LOW_END_MEMORY_GB=4;
export const LOW_END_CORES=4;
export const PHONE_MAX_WIDTH=720;

export function decideRoadmapView(d:DeviceInfo):RoadmapRender{
 if(d.reducedMotion)return {view:'list',reason:'reduced-motion'};
 if(!d.webgl)return {view:'list',reason:'no-webgl'};
 // One number alone can't call a device low-end when the other says otherwise: browsers report at most 8 GB and
 // Brave reports less on purpose, so a 22-core PC said "4 GB" and got the list (2026-12-03). With both numbers,
 // both must be low; with one (Firefox has no deviceMemory), that one decides.
 const hasMemory=typeof d.deviceMemory==='number',hasCores=typeof d.hardwareConcurrency==='number';
 const lowMemory=hasMemory&&d.deviceMemory!<=LOW_END_MEMORY_GB,fewCores=hasCores&&d.hardwareConcurrency!<=LOW_END_CORES;
 const lowEnd=hasMemory&&hasCores?lowMemory&&fewCores:lowMemory||fewCores;
 if(lowEnd)return {view:'list',reason:'low-end-device'};
 return {view:'3d',reason:null};
}
export const roadmapPixelRatio=(devicePixelRatio:number)=>Math.min(devicePixelRatio||1,ROADMAP_PIXEL_RATIO_CAP);
/** Shadows are the most expensive part of the scene; phones go without. */
export const roadmapShadows=(viewportWidth:number)=>viewportWidth>PHONE_MAX_WIDTH;

/** What shows before the device is measured (server render, no JS, first paint): the accessible list. The 3D scene is an upgrade after mount. */
export const ROADMAP_VIEW_BEFORE_MEASURE:RoadmapRender['view']='list';
