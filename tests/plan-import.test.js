import test from "node:test";
import assert from "node:assert/strict";
import { parsePlans } from "../plan-import.js";
const plan={title:"Sınav",day:"2026-12-21",start:"09:00",kind:"sinav",uid:"other",room:"other",rev:99};
test("sanitizes identity and sharing fields",()=>{const [p]=parsePlans(JSON.stringify([plan]));assert.equal(p.kind,"sinav");assert.equal(p.end,"");assert.equal(p.repeat,"none");assert.equal("uid" in p,false);assert.equal("room" in p,false);assert.equal("rev" in p,false)});
test("rejects invalid time and dates",()=>{for(const changes of [{start:"25:00"},{day:"2026-02-30"},{end:"08:00"},{kind:"unknown"}])assert.throws(()=>parsePlans(JSON.stringify([{...plan,...changes}])))});
test("rejects duplicated plans",()=>assert.throws(()=>parsePlans(JSON.stringify([plan,plan]))));
