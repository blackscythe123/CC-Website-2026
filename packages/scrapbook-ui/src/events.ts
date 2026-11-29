// Pure event helpers: upcoming/past split in club time (IST) and "Add to calendar" links. No React, no Date.now() inside.
import type {ClubEvent} from './types';

const IST_OFFSET_MIN=330;
type Timed=Pick<ClubEvent,'date'|'endDate'>;

/** Today's calendar date in India (YYYY-MM-DD), whatever timezone the visitor's device is in. */
export function istToday(now:Date=new Date()):string{
 return new Date(now.getTime()+IST_OFFSET_MIN*60000).toISOString().slice(0,10);
}
/** An event is upcoming until the end of its last day (IST). */
export function isUpcoming(event:Timed,today:string):boolean{return (event.endDate||event.date)>=today}
export function splitEvents<T extends Timed>(events:T[],today:string):{upcoming:T[];past:T[]}{
 const upcoming=events.filter(e=>isUpcoming(e,today)).sort((a,b)=>a.date.localeCompare(b.date));
 const past=events.filter(e=>!isUpcoming(e,today)).sort((a,b)=>b.date.localeCompare(a.date));
 return {upcoming,past};
}
/** Show upcoming by default; only fall back to the past when nothing is upcoming. */
export function defaultShowPast(upcomingCount:number,pastCount:number):boolean{return upcomingCount===0&&pastCount>0}

const pad=(n:number)=>String(n).padStart(2,'0');
const compactDate=(d:string)=>d.replaceAll('-','');
function addDays(date:string,days:number){const d=new Date(`${date}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
/** IST wall-clock date+time to a UTC stamp like 20261201T120000Z. */
function istToUtcStamp(date:string,time:string,addMinutes=0):string{
 const [h,m]=time.split(':').map(Number);
 const utc=new Date(`${date}T00:00:00Z`);utc.setUTCMinutes(h*60+m-IST_OFFSET_MIN+addMinutes);
 return `${utc.getUTCFullYear()}${pad(utc.getUTCMonth()+1)}${pad(utc.getUTCDate())}T${pad(utc.getUTCHours())}${pad(utc.getUTCMinutes())}00Z`;
}
export type CalendarEvent=Pick<ClubEvent,'title'|'date'|'endDate'|'venue'|'description'|'link'>&{startTime?:string};
const DEFAULT_MINUTES=120;
/** Start/end in the calendar spec: all-day dates when no time is known, otherwise UTC stamps. */
export function calendarRange(e:CalendarEvent):{start:string;end:string;allDay:boolean}{
 if(!e.startTime)return {start:compactDate(e.date),end:compactDate(addDays(e.endDate||e.date,1)),allDay:true};
 const endDate=e.endDate||e.date;
 return {start:istToUtcStamp(e.date,e.startTime),end:istToUtcStamp(endDate,e.startTime,endDate===e.date?DEFAULT_MINUTES:0),allDay:false};
}
const details=(e:CalendarEvent)=>[e.description,e.link?`Register: ${e.link}`:''].filter(Boolean).join('\n\n');
export function googleCalendarUrl(e:CalendarEvent):string{
 const r=calendarRange(e);
 const q=new URLSearchParams({action:'TEMPLATE',text:e.title,dates:`${r.start}/${r.end}`,details:details(e),location:e.venue||''});
 return `https://calendar.google.com/calendar/render?${q}`;
}
const esc=(s:string)=>s.replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
export function icsContent(e:CalendarEvent&{id:string},stamp:Date=new Date()):string{
 const r=calendarRange(e);const when=r.allDay?[`DTSTART;VALUE=DATE:${r.start}`,`DTEND;VALUE=DATE:${r.end}`]:[`DTSTART:${r.start}`,`DTEND:${r.end}`];
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SSN Coding Club//Events//EN','BEGIN:VEVENT',`UID:${e.id}@ssn-coding-club`,`DTSTAMP:${stamp.toISOString().replace(/[-:]|\.\d{3}/g,'')}`,...when,`SUMMARY:${esc(e.title)}`,`DESCRIPTION:${esc(details(e))}`,`LOCATION:${esc(e.venue||'')}`,...(e.link?[`URL:${e.link}`]:[]),'END:VEVENT','END:VCALENDAR'].join('\r\n')+'\r\n';
}
export const icsDataUrl=(e:CalendarEvent&{id:string})=>`data:text/calendar;charset=utf-8,${encodeURIComponent(icsContent(e))}`;
