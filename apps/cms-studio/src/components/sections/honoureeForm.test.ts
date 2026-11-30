import {describe,it,expect} from "vitest";
import {TYPE_FORMS,emptyForm,formFromItem,buildFrontmatter} from "./sectionForms";
import {validateItem} from "@coding-club/content-schema/sections";

describe("individual Hall of Fame editor",()=>{
 it("edits one portrait and roundtrips the published fields",()=>{
  const fm={name:"Asha",photo:"https://example.org/asha.jpg",result:"Winner",event:"Hack",year:"2026",summary:"A winning project",order:2};
  expect(TYPE_FORMS["hall-of-fame"]?.people).toBeUndefined();
  expect(TYPE_FORMS["hall-of-fame"]?.fields.find(f=>f.key==="photo")?.upload).toBe("photo");
  expect(emptyForm("hall-of-fame").people).toEqual([]);
  const output=buildFrontmatter("hall-of-fame",formFromItem("hall-of-fame",fm,"Story"));
  expect(output).toEqual(fm);
  expect(validateItem("hall-of-fame","asha",output,"Story").ok).toBe(true);
 });
});
