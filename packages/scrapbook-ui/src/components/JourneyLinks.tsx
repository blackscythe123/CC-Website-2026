import React from 'react';
import type {JourneyConnections} from '../roadmap-links';
export default function JourneyLinks({connections,index}:{connections?:JourneyConnections;index:number}){
 const stop=connections?.stops[index];
 if(!stop?.track&&!stop?.resources&&!connections?.guide)return null;
 return <nav className="journey-learning-links" aria-label="Continue learning">{stop?.track&&<a href={stop.track.href}>Explore track: {stop.track.title} ↗</a>}{stop?.resources&&<a href={stop.resources.href}>{stop.resources.title} in the Resource Room →</a>}{connections?.guide&&<a href={connections.guide.href} target="_blank" rel="noopener noreferrer">{connections.guide.title} ↗<span className="sr-only"> (opens in a new tab)</span></a>}</nav>;
}
