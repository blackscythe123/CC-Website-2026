// Pure helpers for the sticky-note arrival overlay (inert tracking and focus restore), kept free of React/CSS so they are unit-testable.
/** While the arrival shows, everything behind it is inert so keyboard and screen-reader users cannot wander into the hidden page.
 *  Returns only the nodes this call marked, so anything that was already inert on purpose stays inert afterwards. */
export function markBehindInert(site:Pick<HTMLElement,'children'>|null):Element[]{
 if(!site)return [];const marked:Element[]=[];
 for(const child of Array.from(site.children)){if(child.classList.contains('vertical-arrival')||child.hasAttribute('inert'))continue;child.setAttribute('inert','');marked.push(child)}
 return marked;
}
export function releaseInert(marked:Element[]){for(const n of marked)n.removeAttribute('inert');marked.length=0}
/** Where focus goes when the overlay ends: what had it before, if that is still on the page, otherwise the main landmark. */
export function focusTargetAfterArrival<T extends {isConnected:boolean}>(before:T|null,body:unknown,main:T|null):T|null{
 if(before&&before!==body&&before.isConnected)return before;
 return main;
}
