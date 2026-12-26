
"use strict";
const $=id=>document.getElementById(id), KEY="lifeQuest.v1", MS=86400000;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
const day=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const ordinal=d=>Math.round(Date.parse(d+"T00:00:00Z")/MS);
const dayAdd=(d,n)=>new Date((ordinal(d)+n)*MS).toISOString().slice(0,10);
const diff=(a,b)=>ordinal(a)-ordinal(b);
const fmt=n=>Number(n).toLocaleString("en-IN");
const lvl=n=>n<0?"−"+Math.abs(n):String(n);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>"₹"+fmt(n);

const START=-35, ENT="__entertainment";
const norm=x=>x.toLowerCase().replace(/[^a-z]/g,"");
const sunday=d=>dayAdd(d,-((ordinal(d)+4)%7+7)%7);
const nextSunday=d=>dayAdd(sunday(d),7);
const firstWeek=d=>sunday(d)===d?d:nextSunday(d);
const definitions=[
 ["Walking","🚶","none",0,10,1],["Exercise","🏋","weekly",4,10,1],
 ["Study","📚","gap",2,10,1],["Meditate","☾","weekly",5,10,1],
 ["Create","✎","weekly",1,10,1],["Read / Learn","📖","weekly",1,10,1],
 ["Clean / Organize","🧹","weekly",5,10,1],["Journaling","✍","weekly",2,10,1],
 ["Office work","💼","gap",2,60,.5]
];
function mkActivity(name,icon,rule="none",target=0,step=10,rate=1,starts=null){return {id:uid(),name,icon,rule,target,step,rate,starts,archived:false,xp:0,carry:0,lifetimeXp:0,lost:0,last:null}}
const mkReward=(eggs,price)=>({id:uid(),name:"Reward up to "+money(price),eggs,price});
function defaults(d){return definitions.map(x=>mkActivity(...x,x[0]==="Exercise"?null:firstWeek(d)))}
function freshV2(d=day()){return {version:2,activities:defaults(d),rewards:[mkReward(5,250),mkReward(10,600),mkReward(20,1500),mkReward(30,2500)],logs:[],redemptions:[],highest:START,penaltyStart:firstWeek(d),gameDay:d,allowance:360,bank:0,overflow:0,extraXP:0,adjustments:[],timer:null}}
function migrateV2(s,d=day()){
 if(s.version===2)return s;
 if(s.version!==1)throw Error("Unknown save version");
 const n=freshV2(d);
 n.rewards=s.rewards;n.logs=s.logs;n.redemptions=s.redemptions;n.highest=s.highest-5;n.timer=s.timer;
 const aliases={"walk":"walking","meditation":"meditate","journal":"journaling","selfreflection":"journaling","work":"officework","strengthtraining":"exercise"};
 const used=new Set();n.activities=s.activities.map(a=>{
   let k=norm(a.name);k=aliases[k]||k;
   const def=definitions.find(x=>norm(x[0])===k&&!used.has(k));
   if(def){used.add(k);const b=mkActivity(...def,def[0]==="Exercise"?(a.last?nextSunday(d):null):n.penaltyStart);return {...b,id:a.id,archived:a.archived,xp:a.xp,carry:Math.min(b.step-1,a.carry),lifetimeXp:a.lifetimeXp,lost:a.lost,last:a.last}}
   return {...mkActivity(a.name,a.icon,"none",0,10,1,n.penaltyStart),id:a.id,archived:a.archived,xp:a.xp,carry:a.carry,lifetimeXp:a.lifetimeXp,lost:a.lost,last:a.last}
 });
 for(const x of definitions)if(!used.has(norm(x[0])))n.activities.push(mkActivity(...x,x[0]==="Exercise"?null:n.penaltyStart));
 n.allowance=n.highest>=0?240:360;return n
}
function validateV2(s){
 const int=(n,min=0,max=1e12)=>Number.isInteger(n)&&n>=min&&n<=max, num=(n,min=-1e12,max=1e12)=>Number.isFinite(n)&&n>=min&&n<=max&&Number.isInteger(n*4), str=(x,max=200)=>typeof x==="string"&&x.length>0&&x.length<=max,dt=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(ordinal(x))&&dayAdd(x,0)===x;
 if(!s||![1,2].includes(s.version)||!Array.isArray(s.activities)||!Array.isArray(s.rewards)||!Array.isArray(s.logs)||!Array.isArray(s.redemptions))return false;
 if(s.activities.length<1||s.activities.length>40||s.rewards.length>100||!s.activities.every(a=>a&&str(a.id)&&str(a.name,60)&&str(a.icon,12)&&typeof a.archived==="boolean"&&num(a.xp)&&int(a.carry,0,59)&&num(a.lifetimeXp,0)&&num(a.lost,0)&&a.xp+a.lost===a.lifetimeXp&&(a.last===null||dt(a.last))))return false;
 const ids=new Set(s.activities.map(a=>a.id));if(ids.size!==s.activities.length)return false;
 if(!s.logs.every(l=>l&&str(l.id)&&(ids.has(l.activity)||(s.version===2&&l.activity===ENT))&&dt(l.date)&&int(l.minutes,1,1440)&&num(l.xp,0)&&typeof l.note==="string"&&l.note.length<=300))return false;
 if(!s.rewards.every(r=>r&&str(r.id)&&str(r.name,100)&&int(r.eggs,1,100000)&&int(r.price,0,1e9)))return false;
 if(!s.redemptions.every(r=>r&&str(r.id)&&str(r.name,100)&&int(r.eggs,1,100000)&&int(r.price,0,1e9)&&dt(r.date)))return false;
 if(s.version===1){if(!int(s.highest,-30,970)||!s.activities.every(a=>a.xp>=0&&a.carry<10))return false}
 else{
   if(!int(s.highest,START,965)||!dt(s.gameDay)||!dt(s.penaltyStart)||![240,360].includes(s.allowance)||!int(s.bank,0,600)||!int(s.overflow,0,119)||!num(s.extraXP)||!Array.isArray(s.adjustments)||!s.adjustments.every(e=>e&&dt(e.date)&&str(e.label,150)&&num(e.xp)))return false;
   if(!s.activities.every(a=>["none","weekly","gap"].includes(a.rule)&&int(a.target,0,365)&&[10,15,60].includes(a.step)&&[.5,1].includes(a.rate)&&a.carry<a.step&&(a.starts===null||dt(a.starts))&&(a.rule!=="weekly"||a.target>=1&&a.target<=7)))return false;
 }
 if(s.redemptions.reduce((n,r)=>n+r.eggs,0)>s.highest+(s.version===1?30:35))return false;
 return s.timer===null||(s.timer&&(ids.has(s.timer.activity)||(s.version===2&&s.timer.activity===ENT))&&Number.isFinite(s.timer.started)&&s.timer.started>0)
}

const ATTRS=[["STR","Strength"],["INT","Intelligence"],["WIS","Wisdom"],["CRE","Creativity"],["CHA","Charisma"],["END","Endurance"],["WIL","Willpower"]];
const ACTIVE=ATTRS.slice(0,5).map(x=>x[0]);

const careDefaults=[["bath","Bathing",5,2],["hair","Hair care",3,2],["face","Face care",5,2]];
const careGroupNames={hair:"Hair",face:"Face care",skin:"Body skincare",extras:"Getting ready"};
const careXPNames={essentials:"Daily essentials",...careGroupNames};
const CARE_XP_COST=50; // centi-CHA per character XP
const careItemDefaults=[
 ["hair_wash","hair","Wash",.10],["hair_condition","hair","Condition",.05],["hair_spray","hair","Spray",.05],["hair_oil","hair","Oil",.05],["hair_salon","hair","Salon",.20],
 ["face_wash","face","Wash",.10],["face_toner","face","Toner",.05],["face_serum","face","Serum",.05],["face_moisturizer","face","Moisturizer",.05],["face_sunscreen","face","Sunscreen",.05],["face_oil","face","Oil",.05],
 ["skin_cream_partial","skin","Partial cream",.05],["skin_cream_full","skin","Full body cream",.10],
 ["skin_scrub_partial","skin","Partial scrub",.05],["skin_scrub_full","skin","Full body scrub",.10],["skin_sunscreen","skin","Body sunscreen",.05],["skin_oil","skin","Body oil",.05],
 ["extra_clothes","extras","Dressed up / clothes",.05],["extra_nails","extras","Nail polish",.05],["extra_jewelry","extras","Jewelry",.05]
];
function defaultCareItems(){return careItemDefaults.map(([id,group,name,points])=>({id,group,name,points,custom:false,archived:false}))}
function addCareSchema(s){if(!Array.isArray(s.careItems)){
 s.careItems=defaultCareItems();
 const legacy=new Set(["Basic routine","Intermediate step","Advanced step"]);
 for(const name of new Set((s.skinLists||[]).flat()))if(!legacy.has(name)&&!s.careItems.some(x=>x.group==="skin"&&norm(x.name)===norm(name)))s.careItems.push({id:"custom_"+uid(),group:"skin",name,points:.05,custom:true,archived:false});
 }if(!s.careItems.some(x=>x.id==="extra_clothes")&&s.careItems.length<200)s.careItems.push({id:"extra_clothes",group:"extras",name:"Dressed up / clothes",points:.05,custom:false,archived:false});if(!s.careXP)s.careXP=Object.fromEntries(Object.keys(careXPNames).map(k=>[k,{xp:0,carry:0}]));return s}

const attrDefaults={
 walking:["STR",4000,8001,"walking"],exercise:["STR",10,20,"exercise"],study:["INT",30,45,"study"],
 meditate:["WIS",10,20,"meditation"],create:["CRE",20,40,"fixed"],readlearn:["INT",15,30,"fixed"],cleanorganize:["CRE",15,30,"fixed"],journaling:["WIS",5,15,"fixed"],officework:["INT",60,0,"fixed"]
};
function guessAttr(name){const n=name.toLowerCase();if(/yoga|walk|workout|training|exercise|swim|jog|run|strength|sport/.test(n))return "STR";if(/study|learn|read|code|work|math|language|course/.test(n))return "INT";if(/meditat|journal|reflect|mindful/.test(n))return "WIS";if(/social|speaking|communicat|conversation|network|care|dress/.test(n))return "CHA";return "CRE"}
function extendActivity(a,d){
 const config=attrDefaults[norm(a.name)]||[guessAttr(a.name),10,20,"fixed"];
 const activation=config[3]==="exercise"&&!a.last?null:d;
 return {...a,attr:config[0],minimum:config[1],stretch:config[2],schedule:config[3],activation}
}
function extendState(s,d){
 s.version=3;s.activities=s.activities.map(a=>extendActivity(a,d));s.attrStart=d;s.attrScores=Object.fromEntries(ATTRS.map(x=>[x[0],0]));s.qualDays=Object.fromEntries(ACTIVE.map(x=>[x,0]));s.attrChanges=[];s.careStart=d;s.care={};s.skinLists=[["Basic routine"],["Basic routine","Intermediate step"],["Basic routine","Intermediate step","Advanced step"]];s.milestones=[];return addCareSchema(s)
}

const PLAN={walking:[1,10,1],exercise:[2,10,1],study:[2,10,.5],meditate:[2,10,1],create:[6,10,.5],readlearn:[6,10,.5],cleanorganize:[2,15,1],journaling:[4,10,1],officework:[3,60,.5]};
const STAGES=[{name:"Foundation",target:2,min:10,promote:10},{name:"Developing",target:3,min:20,promote:15},{name:"Established",target:4,min:30,promote:0}];
function upgradeJourney(s,d){
 if(s.journey)return s;
 const today=s.gameDay||d;s.journey={start:today,endDays:0,willDays:0};
 for(const a of s.activities){const v=PLAN[norm(a.name)];if(v){a.rule=a.schedule==="exercise"?"weekly":"gap";a.target=v[0];a.step=v[1];a.rate=v[2];a.carry=Math.min(a.carry,a.step-1);a.starts=a.schedule==="exercise"&&!a.last?null:today}else if(a.rule==="weekly"){a.rule="gap";a.target=Math.max(1,Math.ceil(7/a.target));a.starts=today}if(a.schedule==="walking"){a.minimum=6000;a.stretch=8000}}
 const ex=s.activities.find(a=>a.schedule==="exercise");
 s.exercise={stage:0,qualified:0,start:ex?.last?today:null,history:[{date:today,stage:0}],penalties:[]};
 s.collapse={peak:s.activities.reduce((n,a)=>n+a.xp,s.extraXP),events:[],until:null,lostEggs:0,stable:START,candidate:START,days:0};
 s.overflow=0;return s
}
function fresh(d=day()){return upgradeJourney(extendState(freshV2(d),d),d)}

function migrate(s,d=day()){return upgradeJourney(s.version===3?addCareSchema(s):extendState(migrateV2(s,d),d),d)}
function validate(s){
 if(!s||![1,2,3].includes(s.version))return false;
 if(s.version!==3)return validateV2(s);
 const int=(n,min=0,max=1e9)=>Number.isInteger(n)&&n>=min&&n<=max, dt=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(ordinal(x)), validString=(x,n=200)=>typeof x==="string"&&x.length>0&&x.length<=n;
 if(!Array.isArray(s.logs)||!Array.isArray(s.activities))return false;
 const stepLogs=s.logs.filter(l=>l&&l.steps!==undefined);
 if(!stepLogs.every(l=>int(l.steps,0,100000)&&l.minutes===0&&Number.isFinite(l.xp)&&l.xp>=0&&Number.isInteger(l.xp*4)&&l.xp<=100&&dt(l.date)&&s.activities.some(a=>a.id===l.activity&&a.schedule==="walking")))return false;
 if(!validateV2({...s,version:2,logs:s.logs.filter(l=>l.steps===undefined)}))return false;
 if(!dt(s.attrStart)||!dt(s.careStart)||!s.attrScores||!ATTRS.every(([k])=>Number.isFinite(s.attrScores[k]))||!s.qualDays||!ACTIVE.every(k=>int(s.qualDays[k])))return false;
 if(!s.activities.every(a=>ACTIVE.includes(a.attr)&&int(a.minimum,1,100000)&&int(a.stretch,0,100000)&&["walking","exercise","study","meditation","fixed"].includes(a.schedule)&&(a.activation===null||dt(a.activation))))return false;
 if(!Array.isArray(s.attrChanges)||!s.attrChanges.every(x=>x&&dt(x.date)&&ATTRS.some(y=>y[0]===x.attr)&&validString(x.label)&&Number.isFinite(x.points)))return false;
 if(!s.care||typeof s.care!=="object"||Array.isArray(s.care)||!Object.entries(s.care).every(([d,c])=>dt(d)&&c&&typeof c==="object"&&Object.entries(c).every(([k,v])=>["wear","mirror"].includes(k)?int(v,-1,3):k==="brushCount"?int(v,0,3):typeof v==="boolean")))return false;
 if(!Array.isArray(s.skinLists)||s.skinLists.length!==3||!s.skinLists.every(list=>Array.isArray(list)&&list.length>=1&&list.length<=12&&list.every(x=>validString(x,80))))return false;
 if(s.careItems!==undefined&&(!Array.isArray(s.careItems)||s.careItems.length>200||new Set(s.careItems.map(x=>x?.id)).size!==s.careItems.length||!s.careItems.every(x=>x&&validString(x.id,100)&&/^[a-zA-Z0-9_]+$/.test(x.id)&&Object.hasOwn(careGroupNames,x.group)&&validString(x.name,80)&&[.05,.10,.20].includes(x.points)&&typeof x.custom==="boolean"&&typeof x.archived==="boolean")))return false;
 if(s.careXP!==undefined&&(!s.careXP||!Object.keys(careXPNames).every(k=>s.careXP[k]&&Number.isFinite(s.careXP[k].xp)&&s.careXP[k].xp>=0&&Number.isInteger(s.careXP[k].xp*4)&&int(s.careXP[k].carry,0,CARE_XP_COST-1))))return false;
 if(s.journey!==undefined){
 const j=s.journey,e=s.exercise,c=s.collapse;
 if(!j||!dt(j.start)||!int(j.endDays)||!int(j.willDays)||!e||!int(e.stage,0,2)||!int(e.qualified)||!(e.start===null||dt(e.start))||!Array.isArray(e.history)||!e.history.every(x=>x&&dt(x.date)&&int(x.stage,0,2))||!Array.isArray(e.penalties)||!e.penalties.every(dt))return false;
 if(!c||!Number.isFinite(c.peak)||!int(c.lostEggs)||c.lostEggs+s.redemptions.reduce((n,x)=>n+x.eggs,0)>s.highest-START||!int(c.stable,START,965)||!int(c.candidate,START,965)||!int(c.days)||!(c.until===null||dt(c.until))||!Array.isArray(c.events)||!c.events.every(x=>x&&dt(x.date)&&int(x.lostEggs)&&int(x.lostBank,0,600)&&Number.isFinite(x.rollback)))return false;
 }
 return Array.isArray(s.milestones)&&s.milestones.every(m=>m&&validString(m.id)&&validString(m.name,120)&&ACTIVE.includes(m.attr)&&typeof m.evidence==="string"&&m.evidence.length<=500&&(m.completed===null||dt(m.completed)))
}
