import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
assert(scripts.length, 'Missing application script');
for (const [, source] of scripts) new vm.Script(source);
assert(html.includes('viewport'), 'Mobile viewport missing');
const source = scripts[0][1];
const key = 'nou-planner-v1';
const fixture = {offset:10,courses:[
  {id:'test-1',name:'A',term:'115上',credit:3,category:'major',status:'earned',sessions:[],exams:[]},
  {id:'test-2',name:'B',term:'115下',credit:2,category:'core',status:'planned',sessions:['2027-03-08 19:00-20:00'],exams:[]},
  {id:'test-3',name:'C',term:'115下',credit:3,category:'basic',status:'planned',sessions:['2027-03-08 19:30-21:00'],exams:[]},
],todos:[{id:'todo-1',title:'Test',due:'2027-03-08',done:false}],requiredCourses:['A'],planTerms:[{term:'116上',credits:12}],comboSelection:[]};
function boot(saved) {
  const storage = new Map(saved ? [[key,JSON.stringify(saved)]] : []);
  const node = {addEventListener(){}, classList:{contains(){return false;},toggle(){}}, value:''};
  const ctx = vm.createContext({crypto:webcrypto,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},window:{addEventListener(){}},document:{getElementById:()=>node,querySelectorAll:()=>[]}});
  // Exclude only the final DOM rendering call; logic and storage initialization are real.
  assert.match(source, /render\(\);\s*$/);
  vm.runInContext(source.replace(/render\(\);\s*$/, ''),ctx);
  return {storage, run:code=>vm.runInContext(code,ctx)};
}
const fresh=boot();
assert(fresh.run('data.courses.length')>0);
assert(fresh.run('data.courses.every(c=>Number.isFinite(c.credit)&&c.credit>0&&["major","basic","core","other"].includes(c.category)&&["earned","current","planned","candidate"].includes(c.status))'));
assert(fresh.run('data.courses.every(c=>[...(c.sessions||[]),...(c.exams||[])].every(v=>parseTime(v)))'));
const saved=boot(fixture);
assert.deepEqual(JSON.parse(saved.storage.get(key)),fixture,'Existing storage changed on initialization');
assert.equal(saved.run('auditCredits(false).total'),13);
assert.equal(saved.run('auditCredits(true).total'),18);
assert.equal(saved.run('conflicts().length'),1);
assert.equal(saved.run('calendarEvents().length'),2);
assert.equal(saved.run('parseTime("2027-02-30 19:00-20:00")'),null);
assert.equal(saved.run('parseTime("2027-03-08 20:00-19:00")'),null);
console.log('PASS: script syntax, mobile viewport, seeded data, saved data, credits, calendar, conflicts, invalid date/order');

const imp=boot(fixture);
assert.equal(imp.run('parseOfficialTerm("115學年度下學期")'),'115下');
assert.equal(imp.run('parseOfficialTerm("2","115")'),'115下');
const parsed=imp.run('parseOfficialDelimited("學期,科目名稱,學分,類別,結果,成績\\n114下,新課,3,基礎通識,通過,95")');
assert.equal(parsed[0].category,'basic');assert.equal(parsed[0].credit,3);assert(!('grade' in parsed[0]));
const planned=imp.run('prepareOfficialRows("學期\\t科目名稱\\t學分\\n115下\\tB\\t2\\n115上\\tA\\t3\\n116上\\t新課\\t3",data.courses)');
assert.equal(planned[0].id,'test-2');assert.equal(planned[0].category,'core');assert(planned[0].selected);
assert(planned[1].error);assert(!planned[2].selected);
const invalid=imp.run('prepareOfficialRows("學期,科目名稱,學分,類別,結果\\n115下,B,3,核心通識,通過\\n115下,Z,2,主修,不及格\\n115下,Z,2,主修,通過",data.courses)');
assert(invalid.every(x=>x.error));
assert.deepEqual(JSON.parse(imp.storage.get(key)),fixture,'Preview must not mutate stored courses');
console.log('PASS: official TSV/CSV headers, terms, category matching, missing categories, duplicate and conflict checks, grade exclusion, preview is read-only');
