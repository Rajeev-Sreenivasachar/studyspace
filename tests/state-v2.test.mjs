import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=name=>readFileSync(new URL('../assets/'+name,import.meta.url),'utf8');
function context(seed={}){
  const map=new Map(Object.entries(seed)),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),key:i=>[...map.keys()][i]};
  const ctx={StudySpaceStorage:storage,localStorage:storage,window:{dispatchEvent(){},addEventListener(){}},document:{readyState:'loading',addEventListener(){}},location:{pathname:'/'},CustomEvent:class{},console,Date,setTimeout(){},clearTimeout(){},navigator:{onLine:false},StudySpaceIdentity:{owner:''}};
  vm.createContext(ctx);vm.runInContext(read('studyspace-core.js'),ctx);return {ctx,map};
}
test('v4 migration backs up raw state, preserves progress, rejects future schemas',()=>{
  const raw=JSON.stringify({version:4,notes:[{id:'n',text:'legacy'}],assessments:[{id:'a',name:'Biology test'}],meta:{migratedV2:true,migratedV3:true,migratedV4:true,migratedLegacy:true}});
  const {ctx,map}=context({'studyspace-app-v1':raw});
  assert.equal(map.get('studyspace-backup-before-v5'),raw);assert.equal(ctx.StudySpace.state.notes[0].text,'legacy');assert.equal(ctx.StudySpace.state.version,5);
  const future='{"version":99,"notes":["keep"]}',other=context({'studyspace-app-v1':future});
  other.ctx.StudySpace.update(x=>x.notes.push('new'));assert.equal(other.map.get('studyspace-app-v1'),future);assert.equal(other.ctx.StudySpace.recoveryNeeded,true);
});
test('invalid imports and duplicate answer saves cannot destroy or inflate progress',()=>{
  const {ctx,map}=context();const S=ctx.StudySpace;
  S.update(x=>x.notes.push({id:'n',text:'keep'}));
  assert.throws(()=>S.importBackup({schema:'studyspace-backup',version:1,appState:{version:5,notes:'wrong'}}));
  assert.equal(S.state.notes[0].text,'keep');
  const attempt={id:'same-answer',subject:'biology',unit:'1',score:1,total:1,results:[{questionId:'bio-question',topic:'1.1',correct:true,confidence:'guessed',hintsUsed:2}]};
  S.recordQuizAttempt(attempt);S.recordQuizAttempt(attempt);assert.equal(S.state.questionPerformance['bio-question'].total,1);assert.ok(S.state.questionPerformance['bio-question'].weightedCorrect<1);
  assert.equal(S.state.quizAttempts.length,1);
});
test('sync validates hostile data and combines independent histories without deleting legacy notes',()=>{
  const {ctx}=context();vm.runInContext(read('sync.js'),ctx);const sync=ctx.window.StudySpaceSync;
  const make=(id)=>({schemaVersion:5,appState:{version:5,notes:[{id,text:id}],quizAttempts:[]},courseSetup:{selectedCourses:[id]}});
  const merged=sync.merge(make('local'),make('cloud'));assert.equal(merged.appState.notes.length,2);assert.equal(merged.courseSetup.selectedCourses.length,2);
  assert.throws(()=>sync.validate(JSON.parse('{"schemaVersion":5,"appState":{"__proto__":{"polluted":true}}}')));
  assert.throws(()=>sync.validate({schemaVersion:6,appState:{}}));
});
