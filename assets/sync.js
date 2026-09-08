(function () {
  'use strict';
  const storage=window.StudySpaceStorage, key='studyspace-sync-v2';
  let meta={revision:0,dirty:false}, applying=false, running=false, timer, retry=0;
  try {meta={...meta,...JSON.parse(storage.getItem(key)||'{}')};} catch {}
  const isGuest=()=>window.StudySpaceIdentity?.mode==='guest';
  const api=window.StudySpaceSync={status:isGuest()?'Guest mode':'Checking sync…',conflict:null};
  const stamp=()=>new Date().toISOString();
  function validate(doc) {
    if(!doc||doc.schemaVersion!==5||!doc.appState||typeof doc.appState!=='object'||Array.isArray(doc.appState)||JSON.stringify(doc).length>5000000) throw new Error('Unsupported or oversized study backup.');
    const walk=value=>{if(!value||typeof value!=='object')return;for(const k of Object.keys(value)){if(['__proto__','prototype','constructor'].includes(k))throw new Error('Unsafe data field.');walk(value[k]);}};
    walk(doc);
    if(doc.appState.version>5)throw new Error('This backup needs a newer StudySpace version.');
    for(const k of ['assessments','quizAttempts','mistakes','studySessions','bookmarks','studyQueue','recentStudy','studySets','notes','planTasks','diagnostics']) if(doc.appState[k]!==undefined&&!Array.isArray(doc.appState[k]))throw new Error(`Invalid ${k}.`);
    for(const k of ['questionPerformance','flashcardMastery','reviewSchedule','confidence','preferences','meta']) if(doc.appState[k]!==undefined&&(!doc.appState[k]||typeof doc.appState[k]!=='object'||Array.isArray(doc.appState[k])))throw new Error(`Invalid ${k}.`);
    if(doc.courseSetup && (!Array.isArray(doc.courseSetup.selectedCourses)||doc.courseSetup.selectedCourses.some(id=>typeof id!=='string')))throw new Error('Invalid course selection.');
    return doc;
  }
  api.validate=validate;
  const collect=()=>({schemaVersion:5,updatedAt:stamp(),appState:StudySpace.state,courseSetup:JSON.parse(storage.getItem('studyspace-course-setup-v2')||'null')});
  api.collect=collect;
  api.meaningful=doc=>Boolean(doc?.courseSetup?.onboardingComplete||doc?.courseSetup?.selectedCourses?.length||['assessments','quizAttempts','mistakes','studySessions','bookmarks','studyQueue','studySets','notes'].some(k=>doc?.appState?.[k]?.length)||Object.keys(doc?.appState?.flashcardMastery||{}).length);
  const status=text=>{api.status=text;window.dispatchEvent(new Event('studyspace:sync'));};
  const saveMeta=()=>storage.setItem(key,JSON.stringify(meta));
  function backup(doc,label){storage.setItem(`studyspace-backup-v5:${label}:${Date.now()}`,JSON.stringify(doc));}
  function apply(doc){
    validate(doc);backup(collect(),'before-cloud');applying=true;
    try {StudySpace.importBackup({schema:'studyspace-backup',version:1,appState:doc.appState,courseSetup:doc.courseSetup});window.dispatchEvent(new CustomEvent('studyspace:courses',{detail:doc.courseSetup}));}
    finally {applying=false;}
  }
  api.merge=(local,cloud)=>{
    validate(local);validate(cloud);
    const result=JSON.parse(JSON.stringify(cloud));
    const updated=x=>String(x.updatedAt||x.lastAnsweredAt||x.studiedAt||x.timestamp||x.createdAt||'');
    for(const [field,value] of Object.entries(local.appState)) {
      const remote=result.appState[field];
      if(Array.isArray(value)){
        const items=new Map((Array.isArray(remote)?remote:[]).map(x=>[x.id||JSON.stringify(x),x]));
        for(const x of value){const id=x.id||JSON.stringify(x),old=items.get(id);if(!old||updated(x)>=updated(old))items.set(id,x);}
        result.appState[field]=[...items.values()];
      }else if(value&&typeof value==='object'){
        result.appState[field]={...(remote||{})};
        for(const [id,x] of Object.entries(value)){const old=remote?.[id];if(!old||typeof x!=='object'||updated(x||{})>=updated(old||{}))result.appState[field][id]=x;}
      }
    }
    result.courseSetup={...(cloud.courseSetup||{}),...(local.courseSetup||{}),selectedCourses:[...new Set([...(cloud.courseSetup?.selectedCourses||[]),...(local.courseSetup?.selectedCourses||[])])]};
    result.updatedAt=stamp();return validate(result);
  };
  api.flush=async()=>{
    const auth=window.StudySpaceAuth;
    if(running||applying||api.conflict||!auth?.session||auth.session.user.id!==StudySpaceIdentity.owner)return;
    if(!navigator.onLine){status(isGuest()?'Guest mode':'Offline');return;}
    running=true;
    try{
      const {data:row,error}=await auth.client.from('studyspace_state').select('revision,document').eq('user_id',auth.session.user.id).maybeSingle();
      if(error)throw error;
      const remoteRevision=Number(row?.revision||0);
      if(row)validate(row.document);
      if(remoteRevision!==meta.revision){
        if(meta.dirty||(!meta.revision&&api.meaningful(collect()))){api.conflict={local:collect(),cloud:row.document,revision:remoteRevision};backup(api.conflict.local,'conflict-local');status('Choose how to combine your progress');return;}
        apply(row.document);meta.revision=remoteRevision;saveMeta();
      }
      if(!row && !meta.dirty)meta.dirty=true;
      if(meta.dirty){
        status('Saving…');const doc=collect();meta.dirty=false;
        const {data,error:saveError}=await auth.client.rpc('studyspace_save_state',{expected_revision:meta.revision,next_document:doc});
        if(saveError){meta.dirty=true;throw saveError;}
        meta.revision=Number((Array.isArray(data)?data[0]:data).revision);saveMeta();
      }
      retry=0;status('Cloud saved');
    }catch(error){meta.dirty=true;saveMeta();status('Sync paused');if(retry<5){clearTimeout(timer);timer=setTimeout(api.flush,Math.min(60000,2000*2**retry++));}}
    finally{running=false;}
  };
  api.resolve=async choice=>{
    const conflict=api.conflict;if(!conflict)return;
    // Refresh the local branch so answers saved while the dialog is open survive.
    const local=collect();backup(local,'resolution-local');backup(conflict.cloud,'resolution-cloud');
    const next=choice==='cloud'?conflict.cloud:choice==='local'?local:api.merge(local,conflict.cloud);
    apply(next);meta.revision=conflict.revision;meta.dirty=choice!=='cloud';saveMeta();api.conflict=null;await api.flush();
  };
  api.importGuest=()=>{
    const raw=StudySpaceIdentity.readGuest('studyspace-app-v1');
    if(!raw)throw new Error('No guest progress found.');
    const guest=validate({schemaVersion:5,appState:JSON.parse(raw),courseSetup:JSON.parse(StudySpaceIdentity.readGuest('studyspace-course-setup-v2')||'null')});
    backup(collect(),'before-guest');apply(api.merge(guest,collect()));meta.dirty=true;saveMeta();return api.flush();
  };
  const changed=()=>{if(applying)return;meta.dirty=true;saveMeta();clearTimeout(timer);timer=setTimeout(api.flush,1000);};
  window.addEventListener('studyspace:data',changed);window.addEventListener('studyspace:courses',changed);
  window.addEventListener('online',()=>{retry=0;if(isGuest())status('Guest mode');else api.flush();});window.addEventListener('offline',()=>status(isGuest()?'Guest mode':'Offline'));
  window.addEventListener('focus',()=>api.flush());
  window.addEventListener('studyspace:auth-ready',()=>api.flush());
  window.addEventListener('storage',event=>{if(event.key==='studyspace-owner-v2')location.reload();});
  api.flush();
})();
