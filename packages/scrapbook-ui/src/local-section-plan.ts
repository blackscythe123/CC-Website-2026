/** Local design-review aid only: published portals keep their CMS section configuration. */
export function localSectionPlan<T extends {type:string;title?:string}>(slug:string,sections:T[]):(T|{type:string;title?:string})[]{
 const extras=slug==='ssnhacks'?['find-people','senior-tapes']:[];
 const configured=[...sections,...extras.filter(type=>!sections.some(s=>s.type===type)).map(type=>({type}))];
 if(process.env.NODE_ENV!=='development')return configured;
 const planned=['projects','events',...(slug==='competitive-programming'?['leaderboard','resources','roadmap']:slug==='cybersecurity'?['leaderboard','resources']:slug==='ai-ml'?['resources','roadmap']:slug==='ssnhacks'?['hackathon-calendar','hall-of-fame']:[])];
 const result=[...configured.filter(s=>!extras.includes(s.type)),...planned.filter(type=>!configured.some(s=>s.type===type)).map(type=>({type}))];
 return slug==='ssnhacks'?[...result,...extras.map(type=>({type}))]:result;
}
