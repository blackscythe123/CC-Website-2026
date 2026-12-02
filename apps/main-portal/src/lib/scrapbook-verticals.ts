const notes=[
 {id:'full-stack',num:'01',name:'Full Stack',color:'#b9e5fa',accent:'#3d8fb8',art:'laptop',angle:-5},
 {id:'ai-ml',num:'02',name:'AI / ML',color:'#f3c8ec',accent:'#a967b4',art:'brain',angle:3},
 {id:'cybersecurity',num:'03',name:'Cybersecurity',color:'#cceabf',accent:'#578a65',art:'lock',angle:-2},
 {id:'ar-vr',num:'04',name:'AR / VR',color:'#ffd0a7',accent:'#e58b47',art:'vr',angle:4},
 {id:'design',num:'05',name:'Design',color:'#ffc0d6',accent:'#d65f8e',art:'design',angle:-4},
 {id:'pr',num:'06',name:'PR',lines:['Tell our','stories.','Build our brand.'],color:'#ffe29b',accent:'#c79535',art:'megaphone',angle:2},
 {id:'open-source',num:'07',name:'Open Source',color:'#c4eee3',accent:'#4e9f8a',art:'git',angle:3},
 {id:'competitive-programming',num:'08',name:'CP',color:'#d6cdf5',accent:'#8170b7',art:'trophy',angle:-3},
 {id:'ssnhacks',num:'09',name:'SSN Hacks',color:'#f7bcb0',accent:'#bd7165',art:'rocket',angle:3}
] as const;

// Portal destinations share the CMS repository's deployment registry.
import portals from '../../../../content/club/portals.json';
const canonicalSlugs:Record<string,string>={'ar-vr':'ar-vr-game-dev',design:'design-ui-ux'};
// A vertical's lines are its About tagline (content/verticals/<v>/about.json, CMS → Sections → About), one line per row.
// PR is a club team with no vertical folder, so its note keeps its own words here.
export const verticalSlug=(id:string)=>canonicalSlugs[id]??id;
export const verticals=notes.map(note=>{
 const slug=verticalSlug(note.id);
 const portal=portals.find(portal=>portal.vertical===slug);
 return {...note,href:note.id==='pr'?'/#section-people':portal?`https://${portal.domain}`:`/verticals/${slug}`};
});

export function verticalPortalHref(slug:string){const canonical=canonicalSlugs[slug]??slug;const portal=portals.find(portal=>portal.vertical===canonical);return portal?`https://${portal.domain}`:`/verticals/${canonical}`;}
