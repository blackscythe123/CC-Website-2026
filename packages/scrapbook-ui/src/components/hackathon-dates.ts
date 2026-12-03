export type HackathonDates={date:string;endDate?:string;registrationStartDate?:string;registrationDeadline?:string;duration?:number;durationUnit?:"hours"|"days"};
/** Calendar markers always mean the hackathon's actual running dates. */
export function hackathonRunsOn(entry:HackathonDates,day:string):boolean{return entry.date<=day&&(entry.endDate||entry.date)>=day}
const displayDate=(value:string)=>new Date(value+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
export function hackathonDateDetails(entry:HackathonDates):{label:string;value:string}[]{
 const rows=[{label:'Hackathon',value:displayDate(entry.date)+(entry.endDate&&entry.endDate!==entry.date?' – '+displayDate(entry.endDate):'')}];
 if(entry.registrationStartDate)rows.push({label:'Registration opens',value:displayDate(entry.registrationStartDate)});
 if(entry.registrationDeadline)rows.push({label:'Register by',value:displayDate(entry.registrationDeadline)});
 if(entry.duration!==undefined&&entry.durationUnit)rows.push({label:'Duration',value:`${entry.duration} ${entry.duration===1?entry.durationUnit.slice(0,-1):entry.durationUnit}`});
 return rows;
}
