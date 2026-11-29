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
/** Like splitEvents, but before today is known (server render, first client render) nothing is called past: every event is listed, soonest first. */
export function splitEventsAt<T extends Timed>(events:T[],today:string|null):{upcoming:T[];past:T[]}{
 if(today===null)return {upcoming:[...events].sort((a,b)=>a.date.localeCompare(b.date)),past:[]};
 return splitEvents(events,today);
}
/** The line to show when the list on screen is empty, or null when there is something to show. */
export function eventsEmptyMessage(total:number,upcoming:number,past:number,showPast:boolean):string|null{
 if(total===0)return 'No events yet. Check back soon.';
 if(!showPast&&upcoming===0&&past>0)return 'No upcoming events. See past events.';
 if(showPast&&past===0)return upcoming>0?'No past events yet. See upcoming events.':'No events yet. Check back soon.';
 return null;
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
/** A usable clock time ("9:30", "17:30"), or null when it is missing or not a real time (then the event is all-day). */
export function validStartTime(t?:string):string|null{
 const m=/^(\d{1,2}):(\d{2})$/.exec((t||'').trim());
 if(!m||Number(m[1])>23||Number(m[2])>59)return null;
 return `${m[1].padStart(2,'0')}:${m[2]}`;
}
/** Start/end in the calendar spec: all-day dates when no valid time is known, otherwise UTC stamps. A multi-day event ends one hour into its last day. */
export function calendarRange(e:CalendarEvent):{start:string;end:string;allDay:boolean}{
 const time=validStartTime(e.startTime);
 if(!time)return {start:compactDate(e.date),end:compactDate(addDays(e.endDate||e.date,1)),allDay:true};
 const endDate=e.endDate&&e.endDate>e.date?e.endDate:e.date;
 return {start:istToUtcStamp(e.date,time),end:istToUtcStamp(endDate,time,endDate===e.date?DEFAULT_MINUTES:60),allDay:false};
}
const details=(e:CalendarEvent)=>[e.description,e.link?`Register: ${e.link}`:''].filter(Boolean).join('\n\n');
export function googleCalendarUrl(e:CalendarEvent):string{
 const r=calendarRange(e);
 const q=new URLSearchParams({action:'TEMPLATE',text:e.title,dates:`${r.start}/${r.end}`,details:details(e),location:e.venue||''});
 return `https://calendar.google.com/calendar/render?${q}`;
}
/** RFC 5545 TEXT escaping: backslash, semicolon, comma and line breaks. */
const esc=(s:string)=>s.replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r\n|\r|\n/g,'\\n');
/** Fold a content line at 75 octets (RFC 5545 3.1): CRLF plus one space, never inside a multi-byte character. */
export function foldIcsLine(line:string):string{
 const enc=new TextEncoder();const out:string[]=[];let cur='',len=0;
 for(const ch of Array.from(line)){
  const n=enc.encode(ch).length;const limit=out.length===0?75:74;
  if(len+n>limit){out.push(cur);cur='';len=0}
  cur+=ch;len+=n;
 }
 out.push(cur);return out.join('\r\n ');
}
/** A link that is safe as an ICS URI value: http(s) only, no whitespace or control characters. */
const icsUrl=(u?:string)=>u&&/^https?:\/\/[^\s\u0000-\u001f\u007f]+$/i.test(u)?u:'';
const icsUid=(id:string)=>id.replace(/[^A-Za-z0-9._-]/g,'-');
export function icsContent(e:CalendarEvent&{id:string},stamp:Date=new Date()):string{
 const r=calendarRange(e);const when=r.allDay?[`DTSTART;VALUE=DATE:${r.start}`,`DTEND;VALUE=DATE:${r.end}`]:[`DTSTART:${r.start}`,`DTEND:${r.end}`];
 const url=icsUrl(e.link);
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SSN Coding Club//Events//EN','BEGIN:VEVENT',`UID:${icsUid(e.id)}@ssn-coding-club`,`DTSTAMP:${stamp.toISOString().replace(/[-:]|\.\d{3}/g,'')}`,...when,`SUMMARY:${esc(e.title)}`,`DESCRIPTION:${esc(details(e))}`,`LOCATION:${esc(e.venue||'')}`,...(url?[`URL:${url}`]:[]),'END:VEVENT','END:VCALENDAR'].map(foldIcsLine).join('\r\n')+'\r\n';
}
export const icsDataUrl=(e:CalendarEvent&{id:string})=>`data:text/calendar;charset=utf-8,${encodeURIComponent(icsContent(e))}`;
