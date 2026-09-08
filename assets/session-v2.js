(function(){
  if(!location.pathname.endsWith('session.html'))return;
  const root=document.querySelector('main'),S=StudySpace,esc=S.escapeHtml,key='studyspace-active-session-v2';
  let session;try{session=JSON.parse(StudySpaceStorage.getItem(key)||'null');}catch{}
  if(!session?.plan?.steps?.length){root.innerHTML='<div class="v2-panel"><h1>Start a study session</h1><p>Choose a course and time to get started.</p><a class="btn primary" href="workspace.html?view=practice">Choose practice</a></div>';return;}
  let last=Date.now(),paused=document.hidden,hints=0,confidence='';
  const save=()=>StudySpaceStorage.setItem(key,JSON.stringify(session));
  const tick=()=>{const now=Date.now();if(!paused&&!session.finished)session.elapsed+=Math.min((now-last)/1000,10);last=now;};
  const timer=setInterval(()=>{tick();save();},5000);
  document.addEventListener('visibilitychange',()=>{tick();paused=document.hidden;save();});window.addEventListener('pagehide',()=>{tick();save();clearInterval(timer);});
  function recap(){
    session.finished=true;save();const correct=session.results.filter(x=>x.correct).length,minutes=Math.round(session.elapsed/60);
    S.update(data=>{if(!data.studySessions.some(x=>x.id===session.plan.id))data.studySessions.push({id:session.plan.id,type:'smart-session',minutes,completedAt:new Date().toISOString(),subjects:[...new Set(session.results.map(x=>x.subject))],concepts:[...new Set(session.results.map(x=>x.concept))],activities:session.results.length,correct});});
    const groups=new Map();session.results.forEach(x=>{if(!groups.has(x.concept))groups.set(x.concept,[]);groups.get(x.concept).push(x);});
    root.innerHTML=`<section class="v2-panel v2-session"><div class="eyebrow">Session recap</div><h1>You studied ${minutes} min</h1><div class="v2-recap-number">${correct}/${session.results.length}</div><p>Questions answered correctly</p>${[...groups.entries()].map(([concept,results])=>`<div class="v2-row"><strong>${esc(concept)}</strong><small>${results.every(x=>x.correct)?'Successful practice':'Keep practicing'}</small></div>`).join('')}<h3>What to review next</h3><p>${[...new Set(session.results.filter(x=>!x.correct).map(x=>x.concept))].map(esc).join(', ')||'Your next review is scheduled from today’s answers.'}</p>${session.results.some(x=>x.correct&&x.confidence==='guessed')?'<p>You got some answers right while guessing. Try them again later to build confidence.</p>':''}<div class="actions"><a class="btn primary" href="index.html">Done</a><a class="btn" href="workspace.html?view=practice">Keep studying</a></div></section>`;
  }
  function draw(){
    if(session.at>=session.plan.steps.length||session.finished)return recap();
    const {item,question}=session.plan.steps[session.at],saved=session.results.find(x=>x.questionId===question.id);
    document.body.dataset.subject=item.course.id;document.body.dataset.unit=item.unit.title;document.body.dataset.topic=item.lesson.topic;
    hints=0;confidence='';
    // Keep a fixed shuffled order in the saved session, including across reloads.
    if(!question.order){question.order=question.choices.map((_,i)=>i);for(let i=question.order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[question.order[i],question.order[j]]=[question.order[j],question.order[i]];}save();}
    root.innerHTML=`<section class="v2-panel v2-session"><div class="v2-row"><small>${session.at+1} of ${session.plan.steps.length} · ${esc(item.course.title)}</small><button class="btn small" data-stop>Finish early</button></div><h1>${esc(item.lesson.title)}</h1>${item.mistakes.length>=2?`<aside class="v2-notice"><strong>Pause for a quick refresher</strong><p>${esc(item.lesson.misconception)}</p><a href="${item.href}">Review the worked example</a></aside>`:''}<details><summary>Review the idea first</summary><p>${esc(item.lesson.sections?.[0]?.body||'')}</p><p>${esc(item.lesson.example||'')}</p></details><h2 class="session-prompt">${esc(question.prompt)}</h2><div class="v2-confidence" aria-label="How sure are you?">${[['guessed','Guessed'],['partial','Kinda knew'],['confident','Knew it']].map(([v,t])=>`<button class="btn small" data-confidence="${v}" aria-pressed="false">${t}</button>`).join('')}</div><div class="v2-choices">${question.order.map(i=>`<button data-answer="${i}">${esc(question.choices[i])}</button>`).join('')}</div><div class="actions"><button class="btn small" data-hint>Hint</button><a class="link" href="feedback.html?course=${encodeURIComponent(item.course.id)}&topic=${encodeURIComponent(item.lesson.topic)}&question=${encodeURIComponent(question.id)}&version=1">Report an issue</a></div><p data-hint-text></p><div data-feedback aria-live="polite"></div><button class="btn primary" data-next hidden>Continue →</button></section>`;
    root.querySelector('[data-stop]').onclick=()=>{tick();recap();};
    root.querySelectorAll('[data-confidence]').forEach(b=>b.onclick=()=>{confidence=b.dataset.confidence;root.querySelectorAll('[data-confidence]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
    root.querySelector('[data-hint]').onclick=()=>{hints++;root.querySelector('[data-hint-text]').textContent=hints===1?'Identify the information given and what the question asks you to find.':hints===2?item.lesson.sections?.[0]?.body||'Connect the evidence to the definition.':question.explanation;};
    function feedback(result){root.querySelectorAll('[data-answer],[data-confidence],[data-hint]').forEach(b=>b.disabled=true);root.querySelector('[data-feedback]').innerHTML=`<div class="v2-answer"><strong>${result.correct?'That’s right.':'Let’s check the reasoning.'}</strong><p>${esc(result.explanation)}</p></div>`;root.querySelector('[data-next]').hidden=false;}
    root.querySelectorAll('[data-answer]').forEach(b=>b.onclick=()=>{
      if(session.results.some(x=>x.questionId===question.id))return;
      const picked=Number(b.dataset.answer),correct=picked===question.answer;
      const result={questionId:question.id,topic:item.lesson.topic,concept:question.concept||item.lesson.title,subject:item.course.id,question:question.prompt,picked:question.choices[picked],answer:question.choices[question.answer],correct,explanation:question.explanation,confidence,hintsUsed:hints,questionType:question.type||'smart-session',mistakeCategory:question.misconception||'Review the reasoning for this question'};
      const attempt={id:`${session.plan.id}:${question.id}`,subject:item.course.id,unit:item.unit.id,topic:item.lesson.topic,mode:'Smart Session',score:correct?1:0,total:1,percentage:correct?100:0,results:[result]};
      S.recordQuizAttempt(attempt);session.results.push(result);tick();save();feedback(result);
    });
    root.querySelector('[data-next]').onclick=()=>{session.at++;save();draw();};if(saved)feedback(saved);
  }
  draw();
})();
