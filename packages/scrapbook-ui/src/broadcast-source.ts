/** Source links are external HTTPS pages; never copy active HTML into the animated report. */
export function safeSourceHref(raw:string):string|null{
 try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}
}
