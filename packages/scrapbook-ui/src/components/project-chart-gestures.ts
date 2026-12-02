/** A deliberate leftward drag returns a chart; vertical scrolling and cancelled drags never do. */
export function isProjectReturnGesture(dx:number,dy:number,cancelled=false):boolean{
 return !cancelled&&dx < -70&&Math.abs(dx)>Math.abs(dy)*1.2;
}
/** Short content uses a smaller decorative preview; the paper always follows its actual content height. */
export function projectPaperSize(project:{features:readonly string[];desc:string}):'compact'|'full'{
 return project.features.length<=3&&project.desc.length<220?'compact':'full';
}
