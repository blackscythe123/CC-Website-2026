import {describe,it,expect} from 'vitest';
import {TYPE_FORMS,formFromItem,buildFrontmatter} from './sectionForms';
import {validateItem} from '@coding-club/content-schema/sections';
import {sectionPreview} from './previewModel';
const base={title:'Winter hack',date:'2026-12-28',organiser:'Host',url:'https://example.org/hack'};
describe('separate hackathon and registration dates',()=>{
 it('keeps one-day legacy listings valid and all registration dates optional',()=>{
  expect(validateItem('hackathon-calendar','winter',base,'').ok).toBe(true);
  const fields=TYPE_FORMS['hackathon-calendar']!.fields;
  expect(fields.find(f=>f.key==='date')?.required).toBe(true);
  for(const key of ['endDate','registrationStartDate','registrationDeadline'])expect(fields.find(f=>f.key===key)?.required).not.toBe(true);
 });
 it('roundtrips dates through the editor and preview without mixing the deadlines with the event',()=>{
  const fm={...base,endDate:'2026-12-29',registrationStartDate:'2026-12-01',registrationDeadline:'2026-12-04'};
  const output=buildFrontmatter('hackathon-calendar',formFromItem('hackathon-calendar',fm,''));
  expect(output).toEqual(fm);
  const preview=sectionPreview({scope:'ssnhacks',type:'hackathon-calendar',items:[{slug:'winter',frontmatter:output,body:''}]});
  if(preview.kind!=='section')throw new Error('missing preview');
  expect(preview.data.hackathons[0]).toMatchObject(fm);
 });
 it('validates real dates and both independent ranges',()=>{
  for(const fm of [{...base,endDate:'2026-12-27'},{...base,registrationDeadline:'2026-02-30'},{...base,registrationStartDate:'2026-12-05',registrationDeadline:'2026-12-04'}])expect(validateItem('hackathon-calendar','winter',fm,'').ok).toBe(false);
 });
});

it('optional duration roundtrips hours or days, including fractions, and rejects incomplete or invalid pairs',()=>{
 for(const [duration,durationUnit] of [[24,'hours'],[2,'days'],[1.5,'days']] as const){
  const fm={...base,duration,durationUnit};
  expect(buildFrontmatter('hackathon-calendar',formFromItem('hackathon-calendar',fm,''))).toEqual(fm);
  expect(validateItem('hackathon-calendar','winter',fm,'').ok).toBe(true);
 }
 for(const extra of [{duration:0,durationUnit:'hours'},{duration:-1,durationUnit:'days'},{duration:24},{durationUnit:'hours'},{duration:24,durationUnit:'weeks'},{duration:Infinity,durationUnit:'hours'}])expect(validateItem('hackathon-calendar','winter',{...base,...extra},'').ok).toBe(false);
 expect(validateItem('hackathon-calendar','winter',base,'').ok).toBe(true);
});
