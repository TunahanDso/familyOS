import test from "node:test";
import assert from "node:assert/strict";
import {parseTranscript} from "../transcript.js";
const sample={schemaVersion:1,type:"familyos.transcript",university:"Test",program:"Test",language:"TR",documentDate:"2026-01-01",universityDataDate:"2025-12-31",reportedCgpa:2,reportedCompletedCredits:3,derivedCompletedEcts:5,identity:"not stored",terms:[{term:"2025-2026 Güz",gpa:2,cgpa:2,nationalCredits:3,ects:5,courses:[{code:"TST1001",title:"Test",type:"Z",language:"Tr",theory:3,practice:0,credits:3,ects:5,grade:"CC",points:6,comment:"G",excludedFromGpa:false,identity:"not stored"}]}]};
test("retains academic data, strips unknown identity fields",()=>{const p=parseTranscript(JSON.stringify(sample));assert.equal(p.reportedCgpa,2);assert.equal(p.identity,undefined);assert.equal(p.terms[0].courses[0].identity,undefined)});
test("rejects invalid GPA and dates",()=>{assert.throws(()=>parseTranscript(JSON.stringify({...sample,reportedCgpa:5})));assert.throws(()=>parseTranscript(JSON.stringify({...sample,documentDate:"2026-02-30"})))});
