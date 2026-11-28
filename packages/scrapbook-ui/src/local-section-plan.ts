/** Local design-review aid only: published portals keep their CMS section configuration. */
export function localSectionPlan<T extends {type:string;title?:string}>(slug:string,sections:T[]):(T|{type:string;title?:string})[]{
 if(process.env.NODE_ENV!=='development')return sections;
 const planned=['projects','events',...(slug==='competitive-programming'?['leaderboard','resources','roadmap']:slug==='cybersecurity'?['leaderboard','resources']:slug==='ai-ml'?['resources','roadmap']:slug==='ssnhacks'?['hackathon-calendar','hall-of-fame']:[])];
 return [...sections,...planned.filter(type=>!sections.some(s=>s.type===type)).map(type=>({type}))];
}
