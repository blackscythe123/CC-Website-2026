/** Development-only empty-design previews; production follows the published CMS configuration. */
export function localSectionPlan<T extends {type:string;title?:string}>(slug:string,sections:T[]):(T|{type:string;title?:string})[]{
 if(process.env.NODE_ENV!=='development'||sections.length)return sections;
 const planned=slug==='ssnhacks'?['events','hackathon-calendar','find-people','hall-of-fame','blogs','senior-tapes','q-and-a']:['projects','events',...(slug==='competitive-programming'?['leaderboard','resources','roadmap']:slug==='cybersecurity'?['leaderboard','resources']:slug==='ai-ml'?['resources','roadmap']:[])];
 return planned.map(type=>({type,...(slug==='ssnhacks'&&type==='events'?{title:'Upcoming events'}:{})}));
}
