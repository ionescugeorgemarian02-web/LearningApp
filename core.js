export const topics = ['Leadership', 'Negociere', 'Comunicare', 'Inteligență emoțională', 'Productivitate'];
export const goals = [10, 15, 20, 30, 45, 60];

export function blankState(){return {version:1,theme:"midnight",goal:30,onboardDone:false,topics:[],diagnosticDone:false,missions:[],simulations:[],bookmarks:[],recentLesson:null,notes:{},journal:[],sessions:[],completed:[],reviews:[]};}

export function isId(x){return typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(x);}

export function isText(x,max=100000){return typeof x==="string"&&x.trim().length>0&&x.length<=max;}

export function validateCatalog(c){
 if(!c||c.version!==1||!Array.isArray(c.modules)||!Array.isArray(c.lessons)||!Array.isArray(c.sources)||!Array.isArray(c.cards))throw Error("Pachet incompatibil: schema catalog v1.");
 const index=(rows,label)=>{const map=new Map();for(const r of rows){if(!r||!isId(r.id)||map.has(r.id))throw Error("ID invalid sau duplicat: "+label);map.set(r.id,r);}return map;};
 const modules=index(c.modules,"module"),lessons=index(c.lessons,"lessons"),sources=index(c.sources,"sources");index(c.cards,"cards");
 for(const m of modules.values())if(!isText(m.title,200)||!isText(m.description,2000))throw Error("Modul invalid.");
 for(const s of sources.values()){if(!isText(s.title,300)||!isText(s.author,300)||!isText(s.license,300))throw Error("Sursă incompletă.");if(s.url!=null){let u;try{u=new URL(s.url);}catch{throw Error("URL invalid.");}if(u.protocol!=="https:"&&u.protocol!=="http:")throw Error("Protocol nepermis.");}}
 for(const l of lessons.values()){if(!modules.has(l.moduleId)||!isText(l.title,200)||!Number.isInteger(l.minutes)||l.minutes<1||l.minutes>180||!Array.isArray(l.sections)||!l.sections.length||!l.sections.every(s=>s&&isText(s.heading,200)&&isText(s.text))||!Array.isArray(l.references)||!l.references.length||!l.references.every(r=>r&&sources.has(r.sourceId)&&isText(r.locator,500))||!Array.isArray(l.questions))throw Error("Lecție invalidă: "+l.id);
 if (l.language != null && (typeof l.language !== "string" || !/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(l.language))) throw Error("Limba lecției este invalidă: " + l.id);
 const keys = new Set();
 for(const [index, q] of l.questions.entries()){if(!q||!isText(q.prompt,2000)||!Array.isArray(q.options)||q.options.length<2||q.options.length>8||!q.options.every(o=>o&&isText(o.text,2000)&&typeof o.correct==="boolean"&&isText(o.feedback,3000))||q.options.filter(o=>o.correct).length!==1)throw Error("Întrebare invalidă: "+l.id);
 const key = String(q.id ?? index);
 if ((q.id != null && !isId(q.id)) || keys.has(key)) throw Error("ID de întrebare invalid sau duplicat: "+l.id);
 keys.add(key);
 }
 }
 for(const c1 of c.cards)if(!lessons.has(c1.lessonId)||!isText(c1.front,2000)||!isText(c1.back,5000))throw Error("Fișă de recapitulare invalidă.");
 return c;
}

export function validateState(s){
 const date=x=>typeof x==="string"&&Number.isFinite(Date.parse(x));
 if(!s||s.version!==1||!["midnight","obsidian","aurora"].includes(s.theme)||!goals.includes(s.goal)||!Array.isArray(s.journal)||!Array.isArray(s.sessions)||!Array.isArray(s.completed)||!Array.isArray(s.reviews))throw Error("Backup incompatibil.");
 const {onboardDone = false, topics: selectedTopics = [], diagnosticDone = false, missions = [], simulations = [], bookmarks = [], recentLesson = null, notes = {}} = s;
 if(typeof diagnosticDone !== 'boolean' || typeof onboardDone !== 'boolean' || !Array.isArray(selectedTopics) ||
    !selectedTopics.every(topic => topics.includes(topic)) || new Set(selectedTopics).size !== selectedTopics.length) {
   throw Error('Preferințe invalide.');
 }
 const validMissions = Array.isArray(missions) && missions.length <= 10000 &&
   missions.every(row => row && isId(row.id) && /^\d{4}-\d{2}-\d{2}$/.test(row.day) &&
     ['done', 'skipped'].includes(row.status) && typeof row.note === 'string' && row.note.length <= 3000) &&
   new Set(missions.map(row => row.day + ':' + row.id)).size === missions.length;
 const validSimulations = Array.isArray(simulations) && simulations.length <= 1000 &&
   simulations.every(row => row && isId(row.id) && date(row.at) && isId(row.ending) &&
     row.scores && Object.entries(row.scores).every(([id, n]) => ['leadership','negociere','comunicare','empatie','conflict'].includes(id) && Number.isInteger(n) && Math.abs(n) <= 100) &&
     row.rubric && Object.entries(row.rubric).every(([id, n]) => ['coerenta','empatie','rezultat'].includes(id) && Number.isInteger(n) && n >= 1 && n <= 5)) &&
   new Set(simulations.map(row => row.id)).size === simulations.length;
 if (!validMissions || !validSimulations) throw Error('Date de practică invalide.');
 if ((recentLesson !== null && !isId(recentLesson)) || !Array.isArray(bookmarks) || bookmarks.length > 10000 || !bookmarks.every(isId) || new Set(bookmarks).size !== bookmarks.length ||
     !notes || typeof notes !== 'object' || Array.isArray(notes) || Object.entries(notes).length > 10000 ||
     !Object.entries(notes).every(([id, text]) => isId(id) && typeof text === 'string' && text.length <= 10000)) {
   throw Error('Notițe sau semne de carte invalide.');
 }
 if(s.journal.length>10000||s.sessions.length>100000||s.completed.length>100000||s.reviews.length>100000)throw Error("Backup prea mare.");
 if(!s.journal.every(x=>x&&isId(x.id)&&date(x.at)&&isText(x.text,10000))||new Set(s.journal.map(x=>x.id)).size!==s.journal.length||!s.sessions.every(x=>x&&date(x.at)&&Number.isInteger(x.seconds)&&x.seconds>0&&x.seconds<=86400)||!s.completed.every(x=>x&&isId(x.id)&&date(x.at))||new Set(s.completed.map(x=>x.id)).size!==s.completed.length||!s.reviews.every(x=>x&&isId(x.id)&&date(x.due)&&Number.isInteger(x.step)&&x.step>=0&&x.step<=6)||new Set(s.reviews.map(x=>x.id)).size!==s.reviews.length)throw Error("Date de progres invalide.");
 return {version:1,theme:s.theme,goal:s.goal,onboardDone,diagnosticDone,recentLesson,bookmarks:[...bookmarks],notes:{...notes},missions:missions.map(({id,day,status,note})=>({id,day,status,note})),simulations:simulations.map(({id,at,ending,scores,rubric})=>({id,at,ending,scores:{...scores},rubric:{...rubric}})),topics:[...selectedTopics],journal:s.journal.map(({id,at,text})=>({id,at,text})),sessions:s.sessions.map(({at,seconds})=>({at,seconds})),completed:s.completed.map(({id,at})=>({id,at})),reviews:s.reviews.map(({id,due,step})=>({id,due,step}))};
}

export function dayKey(t){const d=new Date(t);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}

export function metrics(s,now=Date.now()){const today=dayKey(now), days=new Set([...s.sessions,...s.completed].map(x=>dayKey(x.at)));let streak=0;const d=new Date(now);if(!days.has(today))d.setDate(d.getDate()-1);while(days.has(dayKey(d))){streak++;d.setDate(d.getDate()-1);}return {todaySeconds:s.sessions.filter(x=>dayKey(x.at)===today).reduce((a,x)=>a+x.seconds,0),totalSeconds:s.sessions.reduce((a,x)=>a+x.seconds,0),streak,completed:s.completed.length};}

export function scheduleReview(id,old,rating,now=Date.now()){if(!isId(id)||!["again","good","easy"].includes(rating))throw Error("Recapitulare invalidă.");const intervals=[1,3,7,14,30,60,90];const step=rating==="again"?0:Math.min(6,(old?.step??-1)+(rating==="easy"?2:1));return {id,step,due:new Date(now+(rating==="again"?600000:intervals[step]*86400000)).toISOString()};}

export function dueCards(c,s,now=Date.now()){const done=new Set(s.completed.map(x=>x.id)),byId=new Map(s.reviews.map(x=>[x.id,x]));return c.cards.filter(x=>done.has(x.lessonId)&&(!byId.has(x.id)||Date.parse(byId.get(x.id).due)<=now));}

export function shuffle(xs,random=Math.random){const result=[...xs];for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;}
