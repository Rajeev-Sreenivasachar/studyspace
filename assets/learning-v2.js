(function () {
  'use strict';
  const app=window.StudySpace, learn=window.STUDYSPACE_LEARNING;
  if(!app||!learn)return;
  const selected=()=>window.StudySpaceCatalog?.read()||JSON.parse(StudySpaceStorage.getItem('studyspace-course-setup-v2')||'{}').selectedCourses||[];
  const href=item=>`course-lesson.html?c=${encodeURIComponent(item.course.id)}&u=${encodeURIComponent(item.unit.id)}&l=${encodeURIComponent(item.lesson.topic)}`;
  function mastery(course,unit,lesson){
    const result=app.topicMastery(lesson.topic,{subjectKey:course.id,termsForTopic:()=>lesson.vocabulary.map(card=>({id:`${course.id}-${lesson.topic}-${card.term.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'')}`}))});
    return result;
  }
  function candidates(ids=selected()){
    const state=app.state,now=Date.now();
    return ids.flatMap(id=>{
      const course=learn.course(id);if(!course)return [];
      const all=course.units.flatMap(unit=>unit.lessons.map((lesson,index)=>({course,unit,lesson,index,mastery:mastery(course,unit,lesson)})));
      const firstNew=all.find(x=>!x.mastery.evidence);
      return all.map(item=>{
        const {unit,lesson}=item;
        const mistakes=state.mistakes.filter(x=>x.subject===id&&!x.laterCorrected&&(x.topic===lesson.topic||x.concept===lesson.title));
        const reviews=Object.values(state.reviewSchedule).filter(x=>x.subject===id&&x.topic===lesson.topic&&(!x.unit||x.unit===unit.id)&&new Date(x.dueAt).getTime()<=now);
        const assessments=state.assessments.filter(x=>(x.subject===id||x.subject===course.title)&&app.daysUntil(x.date)>=0&&app.daysUntil(x.date)<=14&&String(x.topics||'').trim()&&matchesScope(item,x.topics));
        const recent=state.recentStudy.find(x=>x.subject===id&&x.topic===lesson.topic);
        const prerequisites=(lesson.dependsOn||[]).map(t=>all.find(x=>x.lesson.topic===t)).filter(x=>x&&(x.mastery.score===null||x.mastery.score<70));
        let rank=0,reasons=[];
        if(reviews.length){rank+=80;reasons.push('Due for review');}
        if(mistakes.length){rank+=Math.min(60,mistakes.length*15);reasons.push(`${mistakes.length} saved mistake${mistakes.length===1?'':'s'}`);}
        if(item.mastery.score!==null&&item.mastery.score<70){rank+=70-item.mastery.score;reasons.push('Needs more practice');}
        if(assessments.length){const days=Math.min(...assessments.map(x=>app.daysUntil(x.date)));rank+=90-days*4;reasons.push(days===0?'Test today':`Test in ${days} day${days===1?'':'s'}`);}
        if(item===firstNew){rank+=25;reasons.push("You haven't practiced this yet");}
        if(recent&&!item.mastery.score){rank+=12;reasons.push('Continue where you left off');}
        if(item.mastery.needsRefresh){rank+=20;reasons.push('Refresh earlier practice');}
        const confidence=state.confidence[`${id}:${unit.id}:${lesson.topic}`]?.value;
        if(confidence&&confidence<=2){rank+=8;reasons.push('You asked for more confidence');}
        if(prerequisites.length)rank-=10;
        return {...item,topic:lesson.topic,action:reviews.length?'Review':'Study',estimatedMinutes:10,reason:reasons.slice(0,2).join(' · ')||'Continue the course sequence',confidence:item.mastery.evidence>=6?'supported':'limited evidence',rank,prerequisites,mistakes,reviews,href:href(item)};
      });
    }).sort((a,b)=>b.rank-a.rank);
  }
  function matchesScope(item,scope){
    const text=String(scope).toLowerCase().trim();if(!text)return false;
    const ids=text.match(/\b\d+(?:\.\d+)?\b/g)||[];
    const title=item.lesson.title.toLowerCase();
    return ids.includes(item.lesson.topic)||ids.includes(item.unit.id)||text.split(/[,;]+/).some(part=>part.trim().length>3&&(title.includes(part.trim())||item.unit.title.toLowerCase().includes(part.trim())));
  }
  function pool(item){
    const bank=item.course.id==='aphg'&&item.unit.id==='1'?window.APHG_QUESTIONS:item.course.id==='biology'&&item.unit.id==='1'?window.BIOLOGY_QUESTIONS:null;
    if(bank)return bank.filter(q=>q.topic===item.lesson.topic).map(q=>({...q,prompt:q.question,answer:typeof q.answer==='number'?q.answer:q.choices.indexOf(q.answer),concept:q.concept||item.lesson.title,difficulty:q.difficulty||'standard'}));
    // Templates remain available in legacy pages, but do not inflate Smart Session evidence.
    return (item.lesson.originalQuestions||[]).map(q=>({...q,concept:q.concept||item.lesson.title}));
  }
  function session({minutes=10,courseId,mode='smart',topics='',unitId}={}){
    let list=candidates(courseId?[courseId]:selected());
    if(unitId)list=list.filter(x=>x.unit.id===unitId);
    if(topics)list=list.filter(x=>matchesScope(x,topics));
    if(mode==='due')list=list.filter(x=>x.reviews.length);
    if(mode==='mistakes')list=list.filter(x=>x.mistakes.length);
    if(mode==='mixed')list=list.filter(x=>x.mastery.evidence);
    const limit=Math.max(1,Math.min(15,Math.floor(minutes/3))), steps=[];
    const used=new Set();
    for(const item of list){
      const questions=pool(item);
      const unseen=questions.filter(q=>!used.has(q.id)).sort((a,b)=>(app.state.questionPerformance[a.id]?.total||0)-(app.state.questionPerformance[b.id]?.total||0));
      for(const question of unseen.slice(0,Math.max(1,Math.min(3,limit-steps.length)))){steps.push({item,question});used.add(question.id);}
      if(steps.length>=limit)break;
    }
    return {id:`session-${Date.now()}`,minutes,mode,steps,targets:list.slice(0,3)};
  }
  function recovery(courseId,topic){
    const list=candidates([courseId]),target=list.find(x=>x.topic===topic)||list[0];if(!target)return [];
    const visited=new Set(),path=[];
    function visit(item){if(visited.has(item.topic))return;visited.add(item.topic);for(const id of item.lesson.dependsOn||[]){const p=list.find(x=>x.topic===id);if(p&&(p.mastery.score===null||p.mastery.score<70))visit(p);}path.push(item);}
    visit(target);return path;
  }
  window.StudySpaceEngine={candidates,pool,session,recovery,selected,matchesScope};
  const previous=app.nextBestStep;
  app.nextBestStep=id=>{const item=candidates([id])[0];return item?{...item,title:item.lesson.title,type:item.reviews.length?'review':'study'}:previous(id);};
})();
