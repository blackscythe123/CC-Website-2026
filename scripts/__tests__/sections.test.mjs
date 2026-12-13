// Portal sections in CI (docs/designs/vertical-sections.md): content validation, the redeploy rule for live
// content, Section-edited-by trailers, and the "one registry drives everything" extension rule.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { SECTION_TYPES, VERTICAL_SECTION_TYPES, CLUB_SECTION_TYPES, rankEntries, validateHallOfFameCollection, validateSectionsConfig, parseSectionPath, validateJsonSection } from "../../packages/content-schema/src/sections.mjs";
import { shouldDeployApp } from "../lib/affected-apps.mjs";

const repoRoot = path.resolve(import.meta.dirname, "..", "..");
const runValidator = (cwd) => {
  const r = spawnSync(process.execPath, [path.join(repoRoot, "scripts", "validate-content.mjs")], { cwd, encoding: "utf8" });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
};

test("validate-content: section files are checked with the shared schema", () => {
  assert.equal(runValidator(repoRoot).status, 0, runValidator(repoRoot).out);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cc-sections-"));
  try {
    fs.cpSync(path.join(repoRoot, "content"), path.join(tmp, "content"), { recursive: true });
    fs.copyFileSync(path.join(repoRoot, "giscus.json"), path.join(tmp, "giscus.json"));
    const v = path.join(tmp, "content", "verticals", "full-stack");
    const write = (rel, text) => {
      fs.mkdirSync(path.dirname(path.join(v, rel)), { recursive: true });
      fs.writeFileSync(path.join(v, rel), text);
    };
    const remove = (rel) => fs.rmSync(path.join(v, rel), { recursive: true, force: true });
    const event = (extra = "") => `---\ntitle: "ZZ test event"\ndate: "2026-12-02"\nvenue: "Lab"\nkind: "workshop"\nsummary: "s"\n${extra}---\n`;

    write("events/zz-test.md", event());
    assert.equal(runValidator(tmp).status, 0, runValidator(tmp).out);

    write("events/zz-test.md", event('registrationUrl: "javascript:alert(1)"\n'));
    assert.match(runValidator(tmp).out, /registrationUrl must be an https/);
    write("events/zz-test.md", event('surprise: "x"\n'));
    assert.notEqual(runValidator(tmp).status, 0);
    remove("events/zz-test.md");

    write("events/notes.txt", "x");
    assert.match(runValidator(tmp).out, /Only <slug>\.md files/);
    remove("events");

    write("sections.json", JSON.stringify({ version: 1, sections: [{ type: "events" }, { type: "events" }] }));
    assert.match(runValidator(tmp).out, /only be listed once/);
    write("sections.json", JSON.stringify({ version: 1, sections: [{ type: "events" }] }));
    assert.equal(runValidator(tmp).status, 0, runValidator(tmp).out);
    remove("sections.json");

    write("leaderboard.json", JSON.stringify({ version: 1, boards: [{ id: "a", title: "A", period: "p", entries: [{ id: "x", name: "X", score: 1 }, { id: "x", name: "Y", score: 2 }] }] }));
    assert.match(runValidator(tmp).out, /used twice/);
    remove("leaderboard.json");

    write("roadmap.json", JSON.stringify({ version: 1, mode: "road", name: "R", stops: [] }));
    assert.match(runValidator(tmp).out, /exactly 5 stops/);
    remove("roadmap.json");

    fs.mkdirSync(path.join(tmp, "content", "events"), { recursive: true });
    fs.writeFileSync(path.join(tmp, "content", "events", "zz-old.md"), event());
    assert.match(runValidator(tmp).out, /content\/events\/ is no longer used/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("a leaderboard-only change redeploys nothing; other section content redeploys its portal and the main site", () => {
  const lb = ["content/verticals/competitive-programming/leaderboard.json"];
  for (const app of ["main-portal", "cp-portal", "cms-studio"]) assert.equal(shouldDeployApp(app, lb).build, false, app);
  const ev = ["content/verticals/competitive-programming/events/contest.md"];
  assert.equal(shouldDeployApp("cp-portal", ev).build, true);
  assert.equal(shouldDeployApp("main-portal", ev).build, true);
  assert.equal(shouldDeployApp("ai-ml-portal", ev).build, false);
  assert.equal(shouldDeployApp("cp-portal", [...lb, ...ev]).build, true);
});

// Bug 2026-12-13 (CP leaderboard): Rasika and Tarun S both had 4 solves and both showed "1", one on the second
// step in silver. Every person now has one place; equal scores follow the order the Head listed the rows in.
test("a_leaderboard_never_shows_two_first_places_and_the_head_decides_ties", () => {
  const cp = [{ name: "Tarun S", score: 4 }, { name: "Rasika", score: 4 }, { name: "Sanjay N", score: 3 }];
  assert.deepEqual(rankEntries(cp).map((e) => `${e.rank} ${e.name}`), ["1 Tarun S", "2 Rasika", "3 Sanjay N"]);
  const swapped = [cp[1], cp[0], cp[2]];
  assert.deepEqual(rankEntries(swapped).map((e) => `${e.rank} ${e.name}`), ["1 Rasika", "2 Tarun S", "3 Sanjay N"], "moving a row changes who is ahead");
  const r = rankEntries([{ name: "b", score: 5 }, { name: "a", score: 9 }, { name: "c", score: 5 }, { name: "d", score: 1 }]);
  assert.deepEqual(r.map((e) => `${e.name}${e.rank}`), ["a1", "b2", "c3", "d4"], "places are 1, 2, 3... with no repeats");
  const home = fs.readFileSync(path.join(repoRoot, "packages/scrapbook-ui/src/components/CommunityExtras.tsx"), "utf8");
  assert.match(home, /rank-dot rank-\x27\+Math\.min\(designPreview\?i:row\.rank-1,4\)/, "the medal colour follows the place");
});

test("extension rule: every section type is registered in the schema, the portal renderer and the CMS", () => {
  const home = fs.readFileSync(path.join(repoRoot, "packages/scrapbook-ui/src/components/VerticalPortalHome.tsx"), "utf8");
  const blocks = home.slice(home.indexOf("const blocks"));
  for (const type of VERTICAL_SECTION_TYPES) {
    assert.ok(SECTION_TYPES[type].label, type);
    assert.ok(blocks.includes(type.includes("-") ? `'${type}'` : `${type}:`), `VerticalPortalHome has no renderer for "${type}"`);
    assert.equal(validateSectionsConfig({ version: 1, sections: [{ type }] }).ok, true, type);
  }
  // The Club's sections (main site) follow the same rule: schema, main-site renderer, CMS.
  const club = fs.readFileSync(path.join(repoRoot, "packages/scrapbook-ui/src/components/ClubSection.tsx"), "utf8");
  const clubBlocks = club.slice(club.indexOf("const blocks"));
  const mainHome = fs.readFileSync(path.join(repoRoot, "apps/main-portal/src/components/ScrollHome.tsx"), "utf8");
  for (const type of CLUB_SECTION_TYPES) {
    assert.ok(SECTION_TYPES[type].label, type);
    assert.ok(clubBlocks.includes(type.includes("-") ? `'${type}'` : `${type}:`) || mainHome.includes(`section-${type}`), `the main site has no renderer for club section "${type}"`);
    assert.equal(validateSectionsConfig({ version: 1, sections: [{ type }] }, "club").ok, true, type);
  }
  const cms = fs.readdirSync(path.join(repoRoot, "apps/cms-studio/src"), { recursive: true }).map(String).map((f) => f.replaceAll("\\", "/"))
    // the Sections screen UI only (not its API, lib or tests)
    .filter((f) => /sections/i.test(f) && /\.tsx?$/.test(f) && (f.startsWith("components/") || f.startsWith("app/admin/")));
  assert.ok(cms.length > 0, "CMS Studio has no Sections screen");
  const cmsText = cms.map((f) => fs.readFileSync(path.join(repoRoot, "apps/cms-studio/src", f), "utf8")).join("\n");
  for (const type of Object.keys(SECTION_TYPES)) assert.ok(cmsText.includes(`"${type}"`) || cmsText.includes(`'${type}'`), `CMS Sections screen doesn't handle "${type}"`);
});

test("no sample content ships in the shared UI package", () => {
  const src = path.join(repoRoot, "packages/scrapbook-ui/src");
  const files = fs.readdirSync(src, { recursive: true }).map(String).filter((f) => /\.(ts|tsx)$/.test(f));
  for (const f of files) {
    const text = fs.readFileSync(path.join(src, f), "utf8");
    assert.ok(!/pravatar\.cc|sampleProjects|example coder rankings/i.test(text), `${f} contains sample content`);
  }
  assert.ok(!fs.existsSync(path.join(src, "data")), "packages/scrapbook-ui/src/data must not come back");
});


test("resource thumbnails are optional and accept only valid image references", () => {
  const resource = { title: "Interview", url: "https://example.org/interview", description: "A conversation", type: "video", source: "Club" };
  const schema = SECTION_TYPES.resources.schema;
  assert.equal(schema.safeParse(resource).success, true);
  assert.equal(schema.safeParse({ ...resource, thumbnail: "https://example.org/preview.webp" }).success, true);
  assert.equal(schema.safeParse({ ...resource, thumbnail: "/uploads/preview.jpg" }).success, true);
  assert.equal(schema.safeParse({ ...resource, thumbnail: "javascript:alert(1)" }).success, false);
  assert.equal(schema.safeParse({ ...resource, thumbnail: "http://example.org/preview.png" }).success, false);
});

test("calendar, tapes and resources load only from their own enabled collections", async () => {
  const { loadPortalSections } = await import("../../packages/content-render/src/sections.ts");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cc-hacks-collections-"));
  const base = path.join(root, "verticals", "ssnhacks");
  const write = (type, slug, fm) => {
    fs.mkdirSync(path.join(base, type), { recursive: true });
    fs.writeFileSync(path.join(base, type, `${slug}.md`), `---\n${Object.entries(fm).map(([k,v]) => `${k}: ${JSON.stringify(v)}`).join("\n")}\n---\n`);
  };
  try {
    const link = { title:"Interview",url:"https://example.org/interview",description:"A conversation",type:"video",source:"Club" };
    write("resources", "guide", {...link,title:"Guide"});
    write("senior-tapes", "interview", {...link,thumbnail:"https://example.org/preview.webp"});
    write("hackathon-calendar", "external", {title:"External hack",date:"2026-12-02",endDate:"2026-12-04",organiser:"Host",url:"https://example.org/hack"});
    write("hackathon-calendar", "another", {title:"Another hack",date:"2026-12-02",organiser:"Host",url:"https://example.org/another"});
    write("find-people", "teammates", {title:"Find a team",description:"Meet collaborators",url:"https://example.org/team",buttonLabel:"Find teammates"});
    let portal=loadPortalSections(root,"ssnhacks");
    assert.deepEqual([portal.resources.length,portal.seniorTapes.length,portal.hackathons.length,portal.findPeople.length],[0,0,0,0]);
    const types=["events","hackathon-calendar","find-people","hall-of-fame","blogs","senior-tapes"];
    fs.writeFileSync(path.join(base,"sections.json"),JSON.stringify({version:1,sections:types.map(type=>({type}))}));
    portal=loadPortalSections(root,"ssnhacks");
    assert.deepEqual(portal.sections.map(s=>s.type),types);
    assert.equal(portal.resources.length,0);
    assert.equal(portal.events.length,0);
    assert.equal(portal.hackathons.length,2);
    assert.equal(portal.seniorTapes[0].thumbnail,"https://example.org/preview.webp");
    assert.equal(portal.findPeople[0].buttonLabel,"Find teammates");
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
});

test("new collections validate their fields, URLs, ranges and paths", () => {
  const entries={
    "hackathon-calendar":{title:"Hack",date:"2026-12-02",organiser:"Host",url:"https://example.org/hack"},
    "senior-tapes":{title:"Interview",url:"https://example.org/interview",description:"Lessons",source:"Club"},
    "find-people":{title:"Team",url:"https://example.org/team",description:"Meet people",buttonLabel:"Find teammates"},
  };
  for(const [type,item] of Object.entries(entries)){
    const schema=SECTION_TYPES[type].schema;
    assert.equal(schema.safeParse(item).success,true,type);
    assert.equal(schema.safeParse({...item,url:"javascript:alert(1)"}).success,false,type);
    assert.equal(schema.safeParse({...item,unknown:"no"}).success,false,type);
    const file=`content/verticals/ssnhacks/${type}/item.md`;
    assert.equal(parseSectionPath(file)?.type,type);
    assert.equal(shouldDeployApp("ssnhacks-portal",[file]).build,true);
    assert.equal(shouldDeployApp("ai-ml-portal",[file]).build,false);
  }
  assert.equal(SECTION_TYPES["hackathon-calendar"].schema.safeParse({...entries["hackathon-calendar"],date:"2026-02-31"}).success,false);
  assert.equal(SECTION_TYPES["hackathon-calendar"].schema.safeParse({...entries["hackathon-calendar"],endDate:"2026-12-01"}).success,false);
  assert.equal(SECTION_TYPES["senior-tapes"].schema.safeParse({...entries["senior-tapes"],thumbnail:"http://example.org/image.jpg"}).success,false);
  assert.equal(validateSectionsConfig({version:1,sections:[{type:"events"},{type:"blogs"},{type:"senior-tapes"}]}).ok,true);
  assert.equal(validateSectionsConfig({version:1,sections:[{type:"blogs"},{type:"blogs"}]}).ok,false);
});



test("Hall of Fame preserves teams, optional team, featured people and ordering",async()=>{
 const {loadPortalSections}=await import("../../packages/content-render/src/sections.ts");
 const schema=SECTION_TYPES["hall-of-fame"].schema;
 const entry={people:[{name:"Asha",photo:"https://example.org/asha.jpg"}],result:"Winner",event:"Hack",year:"2026",summary:"A winning project"};
 assert.equal(schema.safeParse({...entry,team:"Team Byte"}).success,true);
 assert.equal(schema.parse(entry).featured,false);
 assert.equal(schema.safeParse({...entry,featured:"true"}).success,false);
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"cc-compatible-honours-"));
 const base=path.join(root,"verticals","ssnhacks");
 try{
  fs.mkdirSync(path.join(base,"hall-of-fame"),{recursive:true});
  fs.writeFileSync(path.join(base,"sections.json"),JSON.stringify({version:1,sections:[{type:"hall-of-fame"}]}));
  for(const [slug,order,featured,count] of [["archive",0,false,8],["team",2,true,2],["first",1,true,1]]){
   const fm={...entry,order,featured,people:Array.from({length:count},(_,i)=>({name:`Person ${i}`}))};
   fs.writeFileSync(path.join(base,"hall-of-fame",slug+".md"),`---\n${Object.entries(fm).map(([k,v])=>`${k}: ${JSON.stringify(v)}`).join("\n")}\n---\n`);
  }
  assert.deepEqual(loadPortalSections(root,"ssnhacks").hallOfFame.map(p=>p.slug),["first","team"]);
  // Full CI checks collection capacity even when Hall of Fame is disabled.
  fs.cpSync(path.join(repoRoot,"content"),path.join(root,"content"),{recursive:true});
  fs.copyFileSync(path.join(repoRoot,"giscus.json"),path.join(root,"giscus.json"));
  const target=path.join(root,"content","verticals","ssnhacks","hall-of-fame");
  // Regression (hidden-failure hunt, 2026-12-01): the copy holds real content, so a real featured entry already
  // published on SSN Hacks pushed this fixture over the 3-person limit and failed CI. Simulate one, then start
  // the collection from the fixture alone.
  fs.mkdirSync(target,{recursive:true});
  fs.writeFileSync(path.join(target,"zz-live-winner.md"),`---\n${Object.entries({...entry,featured:true}).map(([k,v])=>`${k}: ${JSON.stringify(v)}`).join("\n")}\n---\n`);
  fs.rmSync(target,{recursive:true,force:true});
  fs.cpSync(path.join(base,"hall-of-fame"),target,{recursive:true});
  assert.equal(runValidator(root).status,0,runValidator(root).out);
  const fm={...entry,featured:true};
  fs.writeFileSync(path.join(target,"fourth.md"),`---\n${Object.entries(fm).map(([k,v])=>`${k}: ${JSON.stringify(v)}`).join("\n")}\n---\n`);
  fs.writeFileSync(path.join(root,"content","verticals","ssnhacks","sections.json"),JSON.stringify({version:1,sections:[]}));
  const invalid=runValidator(root);
  assert.notEqual(invalid.status,0);assert.match(invalid.out,/at most 3 people.*4/);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test("Q&A is configured, independently loaded and validated without inventing questions",async()=>{
 const {loadPortalSections}=await import("../../packages/content-render/src/sections.ts");
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"cc-question-board-"));
 try{
  fs.cpSync(path.join(repoRoot,"content"),path.join(root,"content"),{recursive:true});
  fs.copyFileSync(path.join(repoRoot,"giscus.json"),path.join(root,"giscus.json"));
  const content=path.join(root,"content"),base=path.join(content,"verticals","ssnhacks"),file=path.join(base,"q-and-a.json");
  // Regression (hidden-failure hunt, 2026-12-01): the copy holds the real comments.json, so a Superadmin turning
  // comments off broke this test. Simulate that, then the test sets the configuration it needs.
  fs.writeFileSync(path.join(content,"club","comments.json"),JSON.stringify({enabled:false}));
  fs.writeFileSync(path.join(content,"club","comments.json"),JSON.stringify({enabled:true,repo:"owner/repo",repoId:"R_test",category:"Announcements",categoryId:"DIC_test",disabledVerticals:[]}));
  const board={version:1,introduction:"Ask the community.",guidance:"Add context."};
  fs.writeFileSync(file,JSON.stringify(board));
  fs.writeFileSync(path.join(base,"sections.json"),JSON.stringify({version:1,sections:[{type:"blogs"},{type:"q-and-a"}]}));
  const portal=loadPortalSections(content,"ssnhacks");
  assert.deepEqual(portal.questions,board);assert.equal(portal.questionsComments.enabled,true);
  assert.equal(parseSectionPath("content/verticals/ssnhacks/q-and-a.json").type,"q-and-a");
  assert.equal(shouldDeployApp("ssnhacks-portal",["content/verticals/ssnhacks/q-and-a.json"]).build,true);
  assert.equal(runValidator(root).status,0,runValidator(root).out);
  fs.writeFileSync(path.join(content,"club","comments.json"),JSON.stringify({...portal.questionsComments,disabledVerticals:["ssnhacks"]}));
  assert.equal(loadPortalSections(content,"ssnhacks").questionsComments,null);
  fs.writeFileSync(path.join(base,"sections.json"),JSON.stringify({version:1,sections:[]}));
  const off=loadPortalSections(content,"ssnhacks");assert.equal(off.questions,null);assert.equal(off.questionsComments,null);
  fs.writeFileSync(file,JSON.stringify({...board,thread:"other"}));
  assert.notEqual(runValidator(root).status,0);
  assert.equal(validateJsonSection("q-and-a",{...board,introduction:""}).ok,false);
  assert.equal(validateJsonSection("q-and-a",board,{bytes:50000}).ok,false);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test("enabled empty designs retain their configuration and consume the first published entries", async () => {
  const {loadPortalSections}=await import("../../packages/content-render/src/sections.ts");
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"cc-empty-publication-"));
  const base=path.join(root,"verticals","full-stack");
  const write=(kind,item)=>{
    fs.mkdirSync(path.join(base,kind),{recursive:true});
    fs.writeFileSync(path.join(base,kind,"first.md"),`---\n${Object.entries(item).map(([k,v])=>`${k}: ${JSON.stringify(v)}`).join("\n")}\n---\nPublished details.\n`);
  };
  try {
    fs.mkdirSync(base,{recursive:true});
    const config={version:1,sections:[{type:"projects"},{type:"events"},{type:"blogs"}]};
    fs.writeFileSync(path.join(base,"sections.json"),JSON.stringify(config));
    const empty=loadPortalSections(root,"full-stack");
    assert.deepEqual(empty.sections,config.sections);
    assert.deepEqual([empty.projects.length,empty.events.length],[0,0]);
    write("projects",{title:"First project",tagline:"A real project",summary:"Published by the head",features:["Useful feature"],stack:["TypeScript"],status:"completed"});
    write("events",{title:"First workshop",date:"2026-12-15",venue:"Club room",kind:"workshop",summary:"A published event"});
    const populated=loadPortalSections(root,"full-stack");
    assert.equal(populated.projects[0].title,"First project");
    assert.equal(populated.events[0].title,"First workshop");
    assert.deepEqual(populated.sections,empty.sections);
    fs.writeFileSync(path.join(base,"sections.json"),JSON.stringify({version:1,sections:[{type:"blogs"}]}));
    const disabled=loadPortalSections(root,"full-stack");
    assert.deepEqual([disabled.projects.length,disabled.events.length],[0,0]);
  } finally {fs.rmSync(root,{recursive:true,force:true});}
});

// Which sections OSS shows is the Head's choice in the CMS (bug 2026-12-03, PRs #111/#112: this test used to read
// the live OSS sections.json and failed CI when the Head switched Hall of Fame off). A sample config guards the rule.
test("a_section_heading_never_renames_the_menu", () => {
 const config={version:1,sections:[{type:"blogs"},{type:"events"},{type:"hall-of-fame",heading:"Contributor of the Month"}]};
 assert.equal(validateSectionsConfig(config,"open-source").errors.length,0);
 const hall=config.sections.find(s=>s.type==="hall-of-fame");
 assert.equal(hall.title,undefined,"a heading alone leaves the menu name alone");
 assert.equal(validateSectionsConfig({version:1,sections:[{type:"blogs"}]},"open-source").errors.length,0,"the Head may switch Events and Hall of Fame off");
 assert.ok(validateSectionsConfig({version:1,sections:[{type:"events",heading:"x".repeat(81)}]},"open-source").errors.length);
 const renderer=fs.readFileSync(path.join(repoRoot,"packages/scrapbook-ui/src/components/VerticalPortalHome.tsx"),"utf8");
 assert.match(renderer,/data\.sections\.find.*\?\.heading/);
 const navbar=fs.readFileSync(path.join(repoRoot,"packages/scrapbook-ui/src/components/VerticalNavbar.tsx"),"utf8");
 assert.doesNotMatch(navbar,/\.heading/);
});

test("OSS features one person across entries while other portals retain three", () => {
 const person={featured:true,people:[{name:"Winner"}]};
 assert.equal(validateHallOfFameCollection([person],"open-source").ok,true);
 assert.equal(validateHallOfFameCollection([person,person],"open-source").ok,false);
 assert.equal(validateHallOfFameCollection([{featured:true,people:[{},{}]}],"open-source").ok,false);
 assert.equal(validateHallOfFameCollection([person,{featured:false,people:[{},{}]}],"open-source").ok,true);
 assert.equal(validateHallOfFameCollection([person,person,person],"ssnhacks").ok,true);
 const view=fs.readFileSync(path.join(repoRoot,"packages/scrapbook-ui/src/components/VerticalPortalHome.tsx"),"utf8");
 assert.equal((view.match(/portraitLimit=\{slug==='open-source'\?1:3\}/g)||[]).length,2);
 const preview=fs.readFileSync(path.join(repoRoot,"packages/scrapbook-ui/src/components/PlannedSectionPreview.tsx"),"utf8");
 assert.match(preview,/length:portraitLimit/);
});

test("CI rejects two OSS featured people even in separate files",()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"cc-oss-single-"));
 try{
  fs.cpSync(path.join(repoRoot,"content"),path.join(tmp,"content"),{recursive:true});
  fs.copyFileSync(path.join(repoRoot,"giscus.json"),path.join(tmp,"giscus.json"));
  const base=path.join(tmp,"content/verticals/open-source/hall-of-fame");
  fs.rmSync(base,{force:true,recursive:true});fs.mkdirSync(base,{recursive:true});
  for(const slug of ["first","second"])fs.writeFileSync(path.join(base,slug+".md"),'---\npeople: [{name: "Contributor"}]\nfeatured: true\nresult: "Contributor of the Month"\nevent: "Open source"\nyear: "2026"\nsummary: "Meaningful contributions"\n---\n');
  const result=runValidator(tmp);assert.notEqual(result.status,0);assert.match(result.out,/at most 1 person.*2/);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
