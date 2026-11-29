export function tapeIndex(index:number,count:number){return count>0?((index%count)+count)%count:0}
export function tapeDirection(from:number,to:number,count:number,requested?:number){if(requested)return requested<0?-1:1;const delta=tapeIndex(to-from,count);return delta>count/2?-1:1}
/** Left is previous, right is next; the second-next tape sits farther back in the middle. */
export function tapeRackSlot(selected:number,count:number,slot:number){return {index:tapeIndex(selected+[-1,2,1][slot],count),visible:count>[2,3,1][slot]}}
