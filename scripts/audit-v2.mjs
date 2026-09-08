import {readFileSync,readdirSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
for(const file of ['course-frameworks','middleton-course-library','full-course-content','aphg-unit1','question-bank','biology-course','biology-questions','algebra2-chapter1'])await import(`../assets/data/${file}.js`);
await import('../assets/practice-v2.js');
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>['.git','node_modules','dist','artifacts','social-media'].includes(e.name)?[]:e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]);}
const files=walk('.'),inventory=files.filter(x=>/\.(html|css|js|mjs|webmanifest)$/.test(x));
const storageReferences=[];for(const file of inventory){const text=readFileSync(file,'utf8');text.split(/\r?\n/).forEach((line,i)=>{if(/Storage|STORAGE_KEY|STATE_KEY|LEGACY_KEY/.test(line))storageReferences.push({file,line:i+1,reference:line.slice(0,300)});});}
const brokenLinks=[];for(const file of files.filter(x=>x.endsWith('.html'))){for(const [,link] of readFileSync(file,'utf8').matchAll(/(?:src|href)=["']([^"']+)["']/g)){if(/^(https?:|data:|#|\/\/)/.test(link)||link.includes('${'))continue;const path=link.split(/[?#]/)[0];if(path&&!existsSync(path))brokenLinks.push({file,link});}}
const errors=[],courses=[];
for(const record of Object.values(STUDYSPACE_COURSES.courses)){
  const c=STUDYSPACE_LEARNING.course(record.id),seen=new Set(),prompts=new Set();let templates=0,original=0,visuals=0,lessons=0;const missingPrerequisites=[];
  for(const u of c.units)for(const l of u.lessons){lessons++;if(l.templateDerived)templates++;if(l.visual)visuals++;
    for(const prereq of l.dependsOn||[])if(!c.units.some(unit=>unit.lessons.some(lesson=>lesson.topic===prereq)))missingPrerequisites.push({topic:l.topic,prereq});
    for(const q of [...l.questions,...(l.originalQuestions||[])]){if(seen.has(q.id))errors.push('Duplicate question ID '+q.id);seen.add(q.id);if(!q.explanation?.trim()||!Number.isInteger(q.answer)||!q.choices?.[q.answer]||new Set(q.choices).size!==q.choices.length)errors.push('Invalid question '+q.id);if(prompts.has(q.prompt))errors.push('Duplicate prompt '+q.id);prompts.add(q.prompt);}
    original+=(l.originalQuestions||[]).length;
  }
  courses.push({id:c.id,title:c.title,units:c.units.length,lessons,templateLessons:templates,originalSessionQuestions:original,sharedDiagramTemplates:visuals,missingPrerequisites,sourceReview:c.sources.filter(s=>s.url).map(s=>({url:s.url,version:s.version,accessed:s.accessed||null})),coverage:{originalQuestionCoverage:original?'partial':'not supplied',humanReview:'required',visualCoverage:'shared templates; subject-specific pages audited separately'}});
}
const report={generatedAt:new Date().toISOString(),inventory,storageReferences,brokenLinks,errors,courses,authVerification:'PostgreSQL RLS/CAS tested locally; live Supabase email and redirect flows require configured project',notes:['Catalog/lesson counts measure structure, not educational completeness.','Shared template questions remain in legacy routes; Smart Sessions use the original banks only.','Current school grade eligibility and all course frameworks still require human source review.']};
mkdirSync('artifacts',{recursive:true});writeFileSync('artifacts/v2-audit.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({files:inventory.length,courses:courses.length,templateLessons:courses.reduce((n,x)=>n+x.templateLessons,0),newOriginalQuestions:courses.reduce((n,x)=>n+x.originalSessionQuestions,0),brokenLinks,errors,report:'artifacts/v2-audit.json'},null,2));
if(errors.length||brokenLinks.length)process.exitCode=1;
