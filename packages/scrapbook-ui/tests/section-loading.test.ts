import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=(name:string)=>fs.readFileSync(new URL('../src/components/'+name+'.tsx',import.meta.url),'utf8');
test('unused specialist sections cannot pull the tape renderer into every public portal',()=>{
 for(const name of ['VerticalPortalHome','ClubSection']){
  const src=read(name);
  for(const section of ['SeniorTapes','HackathonCalendar','FindYourPeople','QuestionsBoard','LiveLeaderboard']){
   assert.ok(src.includes(`const ${section}=dynamic(()=>import('./${section}'))`),`${name}: ${section} must have its own loading boundary`);
   assert.ok(!src.includes(`import ${section} from './${section}'`));
  }
  assert.doesNotMatch(src,/ssr:\s*false|loading:\s*\(/,'keep the original server-rendered section markup and entrances');
 }
 for(const name of ['VerticalPortalHome','ClubSection','PlannedSectionPreview'])assert.doesNotMatch(read(name),/import \{CodingLeaderboard,HallOfFame,ResourceRoom\} from/);
});
