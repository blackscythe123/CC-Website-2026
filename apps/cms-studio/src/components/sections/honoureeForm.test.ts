import {describe,it,expect} from "vitest";
import {TYPE_FORMS,emptyForm,formFromItem,buildFrontmatter,itemTitle,removePersonPortrait} from "./sectionForms";
import {parseTray,serializeTray} from "./tray";
import {validateItem} from "@coding-club/content-schema/sections";

describe("compatible Hall of Fame editor",()=>{
 it("roundtrips individuals, teams and explicit featured state",()=>{
  for(const team of [undefined,"Team Byte"]){
   const fm={...(team?{team}:{}),people:[{name:"Asha",photo:"https://example.org/asha.jpg"}],featured:true,result:"Winner",event:"Hack",year:"2026",summary:"A winning project",order:2};
   expect(TYPE_FORMS["hall-of-fame"]?.people).toBe(true);
   expect(emptyForm("hall-of-fame").people).toHaveLength(1);
   const output=buildFrontmatter("hall-of-fame",formFromItem("hall-of-fame",fm,"Story"));
   expect(output).toEqual(fm);
   expect(validateItem("hall-of-fame","asha",output,"Story").ok).toBe(true);
   expect(itemTitle("hall-of-fame",fm,"slug")).toContain(team || "Asha");
  }
 });
 it("does not lose false or silently shift portrait indices past blank rows",()=>{
  const form=emptyForm("hall-of-fame");
  form.people=[{name:"",photo:""},{name:"Asha",photo:""}];
  const output=buildFrontmatter("hall-of-fame",form);
  expect(output.featured).toBe(false);
  expect(output.people).toEqual([{name:""},{name:"Asha"}]);
 });
});

it("keeps staged portrait uploads attached after row removal and draft recovery",()=>{
 const images=[{field:"people.1.photo" as const,filename:"portrait.png",base64:"AA"}];
 expect(parseTray(serializeTray([{op:"add",slug:"honour",title:"Honour",frontmatter:{people:[{name:"A"},{name:"B"}]},images}]))[0].images).toEqual(images);
 const portraits={"people.0.photo":"first","people.1.photo":"second","people.2.photo":"third"};
 expect(removePersonPortrait(portraits,0)).toEqual({"people.0.photo":"second","people.1.photo":"third"});
 expect(removePersonPortrait(portraits,1)).toEqual({"people.0.photo":"first","people.1.photo":"third"});
});
