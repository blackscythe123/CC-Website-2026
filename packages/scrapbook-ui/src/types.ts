// Display shapes used by the scrapbook components. Real data comes from CMS-managed files
// (see sections-view.ts for the mapping); this package ships no sample content.
export type Project={id:string;name:string;tag:string;desc:string;color:string;dark:string;icon:string;features:string[];stack:string[];category:string;note:string;url?:string};
export type ClubEvent={id:string;title:string;date:string;endDate?:string;time:string;venue:string;type:'Workshop'|'Talk'|'Design'|'Hackathon'|'Competition'|'Community';vertical:string;description:string;image:string;accent:string;day?:string;link?:string;story?:string;startTime?:string};
