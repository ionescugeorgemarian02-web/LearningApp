import { unsafeTextProblem, urlProblem } from "./tools/content/integrity.mjs";

export const STATE_VERSION=3;
export const TOPICS=["Leadership","Negociere","Comunicare","Inteligență emoțională","Productivitate"];
export const ATTEMPT_TYPES=["single-choice","multi-choice","error-spotting","ordering","matching","cloze","rewrite","open-response"];
export const ATTEMPT_RESULTS=["correct","incorrect","self-assessed"];
export const PLAN_KINDS=["review","card","lesson","new","transfer","simulation","eloquence","mission"];
export const GOALS=[15,20,30,45,60];
export function blankState(){return {version:3,theme:"midnight",goal:30,journal:[],sessions:[],completed:[],reviews:[],onboardDone:false,diagnosticDone:false,topics:[],recentLesson:null,bookmarks:[],notes:{},missions:[],simulations:[],personalCards:{},attempts:[],simulationRuns:[],legacyLearning:null,diagnostics:[],dailyPlan:null};}

// Progress state v1 (F2) -> v2 (F3C): purely additive; nothing is dropped and no pedagogical status is granted.
export function migrateState1to2(s){const b=blankState();delete b.diagnostics;delete b.dailyPlan;return {...b,...s,version:2,attempts:[],simulationRuns:[],legacyLearning:s.legacyLearning??null};}
// v2 (F3C) -> v3 (F4): purely additive. Per-module diagnostic records start empty and no daily plan exists yet;
// no mastery, unlock or diagnostic result is granted by the migration (all of them are derived from real attempts).
export function migrateState2to3(s){return {...s,version:3,diagnostics:[],dailyPlan:null};}

export function isId(x){return typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(x);}

export function isText(x,max=100000){return typeof x==="string"&&x.trim().length>0&&x.length<=max;}

function scanCatalogText(v,path="catalog",depth=0,seen={n:0}){
 if(seen.n++>2000000||depth>40)return;
 if(typeof v==="string"){const p=unsafeTextProblem(v);if(p)throw Error("Conținut respins în "+path+": "+p+".");}
 else if(Array.isArray(v))v.forEach((x,i)=>scanCatalogText(x,path+"["+i+"]",depth+1,seen));
 else if(v&&typeof v==="object")for(const k of Object.keys(v)){if(k==="__proto__"||k==="constructor"||k==="prototype")throw Error("Conținut respins în "+path+": cheie nepermisă.");scanCatalogText(v[k],path+"."+k,depth+1,seen);}
}

export function validateCatalog(c){
 if(!c||c.version!==1||!Array.isArray(c.modules)||!Array.isArray(c.lessons)||!Array.isArray(c.sources)||!Array.isArray(c.cards))throw Error("Pachet incompatibil: schema catalog v1.");
 scanCatalogText(c);
 const index=(rows,label)=>{const map=new Map();for(const r of rows){if(!r||!isId(r.id)||map.has(r.id))throw Error("ID invalid sau duplicat: "+label);map.set(r.id,r);}return map;};
 const modules=index(c.modules,"module"),lessons=index(c.lessons,"lessons"),sources=index(c.sources,"sources");index(c.cards,"cards");
 for(const m of modules.values())if(!isText(m.title,200)||!isText(m.description,2000))throw Error("Modul invalid.");
 for(const s of sources.values()){if(!isText(s.title,300)||!isText(s.author,300)||!isText(s.license,300))throw Error("Sursă incompletă.");if(s.url!=null){const u=urlProblem(s.url);if(u)throw Error("Sursă respinsă: "+u+".");}}
 for(const l of lessons.values()){if(!modules.has(l.moduleId)||!isText(l.title,200)||!Number.isInteger(l.minutes)||l.minutes<1||l.minutes>180||!Array.isArray(l.sections)||!l.sections.length||!l.sections.every(s=>s&&isText(s.heading,200)&&isText(s.text))||!Array.isArray(l.references)||!l.references.length||!l.references.every(r=>r&&sources.has(r.sourceId)&&isText(r.locator,500))||!Array.isArray(l.questions))throw Error("Lecție invalidă: "+l.id);
 for(const q of l.questions){if(!q||!isText(q.prompt,2000)||!Array.isArray(q.options)||q.options.length<2||q.options.length>8||!q.options.every(o=>o&&isText(o.text,2000)&&typeof o.correct==="boolean"&&isText(o.feedback,3000))||q.options.filter(o=>o.correct).length!==1)throw Error("Întrebare invalidă: "+l.id);}
 }
 for(const c1 of c.cards)if(!lessons.has(c1.lessonId)||!isText(c1.front,2000)||!isText(c1.back,5000))throw Error("Fișă de recapitulare invalidă.");
 return c;
}

export function validateState(input){
 let s=input;
 if(s&&s.version===1)s=migrateState1to2(s);
 if(s&&s.version===2)s=migrateState2to3(s);
 const date=x=>typeof x==="string"&&Number.isFinite(Date.parse(x));
 const isO=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const fin=x=>typeof x==="number"&&Number.isFinite(x);
 const bad=m=>{throw Error(m);};
 if(!s||s.version!==3||!["midnight","obsidian","aurora"].includes(s.theme)||!GOALS.includes(s.goal)||!Array.isArray(s.journal)||!Array.isArray(s.sessions)||!Array.isArray(s.completed)||!Array.isArray(s.reviews))bad("Backup incompatibil.");
 if(s.journal.length>10000||s.sessions.length>100000||s.completed.length>100000||s.reviews.length>100000)bad("Backup prea mare.");
 if(!s.journal.every(x=>x&&isId(x.id)&&date(x.at)&&isText(x.text,10000))||new Set(s.journal.map(x=>x.id)).size!==s.journal.length||!s.sessions.every(x=>x&&date(x.at)&&Number.isInteger(x.seconds)&&x.seconds>0&&x.seconds<=86400)||!s.completed.every(x=>x&&isId(x.id)&&date(x.at)&&(x.rev===undefined||x.rev===null||(Number.isInteger(x.rev)&&x.rev>=1)))||new Set(s.completed.map(x=>x.id)).size!==s.completed.length||!s.reviews.every(x=>x&&isId(x.id)&&date(x.due)&&Number.isInteger(x.step)&&x.step>=0&&x.step<=6)||new Set(s.reviews.map(x=>x.id)).size!==s.reviews.length)bad("Date de progres invalide.");
 // preferences and personal data carried over from the previously published version
 if(typeof s.onboardDone!=="boolean"||typeof s.diagnosticDone!=="boolean"||!Array.isArray(s.topics)||!s.topics.every(t=>TOPICS.includes(t))||new Set(s.topics).size!==s.topics.length)bad("Preferințe invalide.");
 if((s.recentLesson!==null&&!isId(s.recentLesson))||!Array.isArray(s.bookmarks)||s.bookmarks.length>10000||!s.bookmarks.every(isId)||new Set(s.bookmarks).size!==s.bookmarks.length||!isO(s.notes)||Object.keys(s.notes).length>10000||!Object.entries(s.notes).every(([k,v])=>isId(k)&&typeof v==="string"&&v.length<=10000))bad("Notițe sau semne de carte invalide.");
 if(!Array.isArray(s.missions)||s.missions.length>10000||!s.missions.every(r=>r&&isId(r.id)&&/^\d{4}-\d{2}-\d{2}$/.test(r.day)&&["done","skipped"].includes(r.status)&&typeof r.note==="string"&&r.note.length<=3000&&(r.rev===undefined||r.rev===null||(Number.isInteger(r.rev)&&r.rev>=1)))||new Set(s.missions.map(r=>r.day+":"+r.id)).size!==s.missions.length)bad("Date de practică invalide (misiuni).");
 if(!Array.isArray(s.simulations)||s.simulations.length>1000||!s.simulations.every(r=>r&&isId(r.id)&&date(r.at)&&isId(r.ending)&&isO(r.scores)&&Object.values(r.scores).every(n=>Number.isInteger(n)&&Math.abs(n)<=100)&&isO(r.rubric)&&Object.values(r.rubric).every(n=>Number.isInteger(n)&&n>=1&&n<=5))||new Set(s.simulations.map(r=>r.id)).size!==s.simulations.length)bad("Date de practică invalide (simulări).");
 const pc=s.personalCards;
 if(!isO(pc)||Object.keys(pc).length>2000||!Object.entries(pc).every(([k,r])=>r&&r.id===k&&isId(k)&&isText(r.front,500)&&isText(r.back,5000)&&(r.review===null||(r.review&&r.review.id===k&&date(r.review.due)&&Number.isInteger(r.review.step)&&r.review.step>=0&&r.review.step<=6))))bad("Fișe personale invalide.");
 const ll=s.legacyLearning;
 if(ll!==null&&(!isO(ll)||!isO(ll.questions)||!isO(ll.cards)||!isO(ll.checkpoints)||JSON.stringify(ll).length>2000000))bad("Date de recapitulare vechi invalide.");
 // attempts: every answer given to an exercise, tied to the exact lesson and item revision
 if(!Array.isArray(s.attempts)||s.attempts.length>50000||!s.attempts.every(a=>a&&isId(a.id)&&isId(a.itemId)&&Number.isInteger(a.itemRev)&&a.itemRev>=1&&(a.lessonId===null||(isId(a.lessonId)&&Number.isInteger(a.lessonRev)&&a.lessonRev>=1))&&(a.packId===null||isId(a.packId))&&ATTEMPT_TYPES.includes(a.type)&&date(a.at)&&ATTEMPT_RESULTS.includes(a.result)&&(a.score===null||(fin(a.score)&&a.score>=0&&a.score<=1))&&isO(a.response)&&JSON.stringify(a.response).length<=30000&&(a.durationSec===undefined||a.durationSec===null||(Number.isInteger(a.durationSec)&&a.durationSec>=0&&a.durationSec<=86400)))||new Set(s.attempts.map(a=>a.id)).size!==s.attempts.length)bad("Încercări invalide.");
 const nodeId=x=>typeof x==="string"&&/^[a-z0-9-]{1,40}$/.test(x);
 if(!Array.isArray(s.simulationRuns)||s.simulationRuns.length>5000||!s.simulationRuns.every(r=>r&&isId(r.id)&&isId(r.simulationId)&&Number.isInteger(r.simulationRev)&&r.simulationRev>=1&&(r.packId===null||isId(r.packId))&&date(r.startedAt)&&date(r.updatedAt)&&["in-progress","finished"].includes(r.status)&&nodeId(r.nodeId)&&isO(r.vars)&&Object.keys(r.vars).length<=40&&Object.values(r.vars).every(fin)&&Array.isArray(r.path)&&r.path.length<=300&&r.path.every(p=>p&&nodeId(p.nodeId)&&Number.isInteger(p.choice)&&p.choice>=0&&p.choice<=20&&date(p.at))&&(r.endingNodeId===null||nodeId(r.endingNodeId))&&(r.status==="finished")===(r.endingNodeId!==null))||new Set(s.simulationRuns.map(r=>r.id)).size!==s.simulationRuns.length)bad("Parcurgeri de simulări invalide.");
 // diagnostics (F4): one record per diagnostic run of a module, linked to the exact attempts given during it
 const attemptIds=new Set(s.attempts.map(a=>a.id)),uniq=xs=>new Set(xs).size===xs.length;
 if(!Array.isArray(s.diagnostics)||s.diagnostics.length>2000||!s.diagnostics.every(d=>d&&isId(d.id)&&isId(d.moduleId)&&Number.isInteger(d.moduleRev)&&d.moduleRev>=1&&(d.packId===null||isId(d.packId))&&date(d.startedAt)&&(d.finishedAt===null||date(d.finishedAt))&&Array.isArray(d.itemIds)&&d.itemIds.length>=1&&d.itemIds.length<=100&&d.itemIds.every(isId)&&uniq(d.itemIds)&&Array.isArray(d.attemptIds)&&d.attemptIds.length<=200&&d.attemptIds.every(x=>isId(x)&&attemptIds.has(x))&&uniq(d.attemptIds))||new Set(s.diagnostics.map(d=>d.id)).size!==s.diagnostics.length)bad("Diagnostice invalide.");
 // daily plan (F4): the composed session of one day; results are never stored here (they are the attempts themselves)
 const dp=s.dailyPlan;
 if(dp!==null&&(!isO(dp)||!/^\d{4}-\d{2}-\d{2}$/.test(dp.day)||!GOALS.includes(dp.goal)||!date(dp.createdAt)||!Array.isArray(dp.entries)||dp.entries.length>80||!dp.entries.every(e=>e&&PLAN_KINDS.includes(e.kind)&&isId(e.refId)&&(e.lessonId===null||isId(e.lessonId))&&fin(e.minutes)&&e.minutes>0&&e.minutes<=180&&isText(e.reason,400))||!uniq(dp.entries.map(e=>e.kind+":"+e.refId))))bad("Planul zilnic este invalid.");
 const out={version:3,theme:s.theme,goal:s.goal,journal:s.journal.map(({id,at,text})=>({id,at,text})),sessions:s.sessions.map(({at,seconds})=>({at,seconds})),
  completed:s.completed.map(({id,at,rev})=>(rev==null?{id,at}:{id,at,rev})),reviews:s.reviews.map(({id,due,step})=>({id,due,step})),
  onboardDone:s.onboardDone,diagnosticDone:s.diagnosticDone,topics:[...s.topics],recentLesson:s.recentLesson,bookmarks:[...s.bookmarks],notes:{...s.notes},
  missions:s.missions.map(({id,day,status,note,rev})=>(rev==null?{id,day,status,note}:{id,day,status,note,rev})),
  simulations:s.simulations.map(({id,at,ending,scores,rubric})=>({id,at,ending,scores:{...scores},rubric:{...rubric}})),
  personalCards:structuredClone(pc),legacyLearning:ll===null?null:structuredClone(ll),
  attempts:s.attempts.map(({id,itemId,itemRev,lessonId,lessonRev,packId,type,at,result,score,response,durationSec})=>({id,itemId,itemRev,lessonId,lessonRev:lessonId===null?null:lessonRev,packId,type,at,result,score,response:structuredClone(response),...(durationSec==null?{}:{durationSec})})),
  simulationRuns:s.simulationRuns.map(r=>({id:r.id,simulationId:r.simulationId,simulationRev:r.simulationRev,packId:r.packId,startedAt:r.startedAt,updatedAt:r.updatedAt,status:r.status,nodeId:r.nodeId,vars:{...r.vars},path:r.path.map(({nodeId,choice,at})=>({nodeId,choice,at})),endingNodeId:r.endingNodeId})),
  diagnostics:s.diagnostics.map(d=>({id:d.id,moduleId:d.moduleId,moduleRev:d.moduleRev,packId:d.packId,startedAt:d.startedAt,finishedAt:d.finishedAt,itemIds:[...d.itemIds],attemptIds:[...d.attemptIds]})),
  dailyPlan:dp===null?null:{day:dp.day,goal:dp.goal,createdAt:dp.createdAt,entries:dp.entries.map(({kind,refId,lessonId,minutes,reason})=>({kind,refId,lessonId,minutes,reason}))}};
 return out;
}

export function dayKey(t){const d=new Date(t);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}

export function metrics(s,now=Date.now()){const today=dayKey(now), days=new Set([...s.sessions,...s.completed].map(x=>dayKey(x.at)));let streak=0;const d=new Date(now);if(!days.has(today))d.setDate(d.getDate()-1);while(days.has(dayKey(d))){streak++;d.setDate(d.getDate()-1);}return {todaySeconds:s.sessions.filter(x=>dayKey(x.at)===today).reduce((a,x)=>a+x.seconds,0),totalSeconds:s.sessions.reduce((a,x)=>a+x.seconds,0),streak,completed:s.completed.length};}

export function scheduleReview(id,old,rating,now=Date.now()){if(!isId(id)||!["again","good","easy"].includes(rating))throw Error("Recapitulare invalidă.");const intervals=[1,3,7,14,30,60,90];const step=rating==="again"?0:Math.min(6,(old?.step??-1)+(rating==="easy"?2:1));return {id,step,due:new Date(now+(rating==="again"?600000:intervals[step]*86400000)).toISOString()};}

export function dueCards(c,s,now=Date.now()){const done=new Set(s.completed.map(x=>x.id)),byId=new Map(s.reviews.map(x=>[x.id,x]));return c.cards.filter(x=>done.has(x.lessonId)&&(!byId.has(x.id)||Date.parse(byId.get(x.id).due)<=now));}

export function shuffle(xs,random=Math.random){const result=[...xs];for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;}
