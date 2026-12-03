import test from 'node:test';
import assert from 'node:assert/strict';
import {hackathonRunsOn,hackathonDateDetails} from '../src/components/hackathon-dates';
const event={date:'2026-12-28',endDate:'2026-12-29',registrationStartDate:'2026-12-01',registrationDeadline:'2026-12-04'};
test('registration dates never move markers away from actual hackathon dates',()=>{
 assert.equal(hackathonRunsOn(event,'2026-12-04'),false);
 assert.equal(hackathonRunsOn(event,'2026-12-01'),false);
 for(const day of ['2026-12-28','2026-12-29'])assert.equal(hackathonRunsOn(event,day),true);
 assert.equal(hackathonRunsOn(event,'2026-12-30'),false);
 assert.equal(hackathonRunsOn({date:'2026-12-28'},'2026-12-29'),false);
});
test('details clearly distinguish actual dates from optional registration dates',()=>{
 assert.deepEqual(hackathonDateDetails(event),[{label:'Hackathon',value:'28 Dec 2026 – 29 Dec 2026'},{label:'Registration opens',value:'1 Dec 2026'},{label:'Register by',value:'4 Dec 2026'}]);
 assert.deepEqual(hackathonDateDetails({date:'2026-12-28'}),[{label:'Hackathon',value:'28 Dec 2026'}]);
 assert.equal(hackathonDateDetails({date:'2026-12-28',endDate:'2026-12-28'})[0].value,'28 Dec 2026');
});

test('optional duration displays hours or days without changing calendar markers',()=>{
 for(const [duration,durationUnit,expected] of [[24,'hours','24 hours'],[1,'days','1 day'],[1.5,'days','1.5 days']] as const){
  const entry={date:'2026-12-28',duration,durationUnit};
  assert.deepEqual(hackathonDateDetails(entry).at(-1),{label:'Duration',value:expected});
  assert.equal(hackathonRunsOn(entry,'2026-12-29'),false);
 }
 assert.equal(hackathonDateDetails({date:'2026-12-28'}).some(row=>row.label==='Duration'),false);
});
