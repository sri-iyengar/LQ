"use strict";
let state=fresh(),storageOK=true;
try{const raw=localStorage.getItem(KEY);if(raw){const parsed=JSON.parse(raw);if(!validate(parsed))throw Error("Invalid saved progress");state=migrate(parsed);if(!validate(state))throw Error("Invalid migrated progress")}localStorage.setItem(KEY,JSON.stringify(state))}catch(e){storageOK=false;$("storageWarning").hidden=false}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));storageOK=true}catch(e){storageOK=false}$("storageWarning").hidden=storageOK}
const gameDay=()=>state.gameDay;
const xpTotal=()=>state.activities.reduce((s,a)=>s+a.xp,state.extraXP);
const threshold=i=>Math.round(200*(Math.pow(1.05,i)-1));
function getLevel(xp){let i=0;while(i<1000&&xp>=threshold(i+1))i++;return {level:i+START,base:threshold(i),next:threshold(i+1)}}

function recovering(d=gameDay()){return !!state.collapse.until&&d<=state.collapse.until&&d>state.collapse.events.at(-1)?.date}
function xpFactor(d=gameDay()){return recovering(d)?.5:1}
function syncHighest(d=gameDay()){const l=getLevel(xpTotal()).level,old=state.highest;if(l>old)state.highest=l;if(!recovering(d))state.collapse.peak=Math.max(state.collapse.peak,xpTotal());return Math.max(0,l-old)}
function recentCollapses(d){return state.collapse.events.filter(x=>diff(d,x.date)>=0&&diff(d,x.date)<30).length}
function collapseLimit(d=gameDay()){return Math.max(5,15-5*recentCollapses(d))}
function settleCollapse(d){
 const c=state.collapse;
 if(recovering(d)){if(d===c.until){c.peak=xpTotal();c.until=null}return}
 const repeat=recentCollapses(d);
 if(c.peak-xpTotal()>=collapseLimit(d)){
  const lostEggs=eggs(),lostBank=state.bank;let rollback=0;c.lostEggs+=lostEggs;state.bank=0;
  if(repeat>=2){rollback=Math.max(0,xpTotal()-threshold(c.stable-START));if(rollback)adjust(d,"Collapse · checkpoint rollback",-rollback)}
  c.events.push({date:d,lostEggs,lostBank,rollback});c.until=dayAdd(d,3);c.peak=xpTotal();c.days=0;return
 }
 const level=getLevel(xpTotal()).level,check=START+5*Math.floor((level-START)/5);
 if(check>c.stable){if(c.candidate>c.stable&&check>=c.candidate)c.days++;else{c.candidate=check;c.days=1}if(c.days>=14){c.stable=c.candidate;c.days=0}}
 else{c.candidate=c.stable;c.days=0}
}

const spent=()=>state.redemptions.reduce((s,r)=>s+r.eggs,0);
const eggs=()=>Math.max(0,state.highest-START-spent()-state.collapse.lostEggs);
const latePhase=()=>state.highest>=0;
const duration=m=>Math.floor(m/60)+"h"+(m%60?" "+m%60+"m":"");
const timeFor=(id,d)=>state.logs.reduce((n,l)=>n+(l.activity===id&&l.date===d?l.minutes:0),0);

const stepTotal=(id,d)=>state.logs.reduce((n,l)=>n+(l.activity===id&&l.date===d?(l.steps||0):0),0);
function requirements(a,d){
 const age=a.activation===null?0:Math.max(0,diff(d,a.activation));let min=a.minimum,stretch=a.stretch,sessions=1;
 if(a.schedule==="walking"){min=6000;stretch=8000}
 if(a.schedule==="exercise"){const hist=state.exercise.history.filter(x=>x.date<=d);min=STAGES[hist.at(-1)?.stage||0].min;stretch=2*min}
 if(a.schedule==="study"){min=age<30?30:age<60?45:age<90?60:age<120?90:120;stretch=Math.ceil(min*1.5)}
 if(a.schedule==="meditation"){min=age<30?10:age<60?15:age<90?20:age<120?15:20;sessions=age<90?1:2;stretch=sessions===1?2*min:sessions*min+10}
 return {min,stretch,sessions}
}
function did(a,d){
 if(a.activation===null||d<a.activation)return false;
 const r=requirements(a,d);if(a.schedule==="walking")return stepTotal(a.id,d)>=r.min;
 if(r.sessions>1)return state.logs.filter(l=>l.activity===a.id&&l.date===d&&l.minutes>=r.min).length>=r.sessions;
 return timeFor(a.id,d)>=r.min
}
function exceeded(a,d){const r=requirements(a,d);return r.stretch>0&&did(a,d)&&(a.schedule==="walking"?stepTotal(a.id,d):timeFor(a.id,d))>=r.stretch}
function minLabel(a,d){const r=requirements(a,d);return a.schedule==="walking"?fmt(r.min)+" steps":r.sessions>1?r.sessions+" × "+r.min+" min":a.step===60?duration(r.min):r.min+" min"}
function addAttr(date,attr,points,label){if(!points)return;state.attrScores[attr]=Math.round((state.attrScores[attr]+points)*100)/100;state.attrChanges.push({date,attr,points,label})}

function qualifying(d){return active().filter(a=>did(a,d))}
function attributeProjection(d){
 const scores={...state.attrScores},q=qualifying(d);if(d<state.attrStart)return scores;
 for(const k of new Set(q.map(a=>a.attr)))if((state.qualDays[k]+1)%10===0)scores[k]++;
 if(q.length>=2&&(state.journey.endDays+1)%10===0)scores.END++;
 if(q.some(a=>exceeded(a,d))&&(state.journey.willDays+1)%10===0)scores.WIL++;
 scores.CHA=Math.round((scores.CHA+careCHA(carePoints(d)))*100)/100;return scores
}
function settleAttributes(d,penalized){
 if(d<state.attrStart)return;const q=qualifying(d);
 for(const k of new Set(q.map(a=>a.attr))){state.qualDays[k]++;if(state.qualDays[k]%10===0)addAttr(d,k,1,"10 qualifying "+k+" days")}
 if(q.length>=2&&!penalized){state.journey.endDays++;if(state.journey.endDays%10===0)addAttr(d,"END",1,"10 consistency days")}
 if(q.some(a=>exceeded(a,d))){state.journey.willDays++;if(state.journey.willDays%10===0)addAttr(d,"WIL",1,"10 days beyond commitment")}
}

const careRecord=d=>state.care[d]||{};
function careAge(d){return Math.max(0,diff(d,state.careStart))}
function skinStage(d){return careAge(d)<30?0:careAge(d)<90?1:2}
function brushCount(d){const c=careRecord(d);return Number.isInteger(c.brushCount)?c.brushCount:Number(!!c.brushAM)+Number(!!c.brushPM)}
function brushTarget(d){return careAge(d)<20?1:2}
function brushed(d){return brushCount(d)>=brushTarget(d)}
function changeBrushCount(delta){const d=gameDay(),c=state.care[d]||(state.care[d]={});c.brushCount=Math.max(0,Math.min(3,brushCount(d)+delta));save();render()}

function idleRun(d,test,start){let n=0;for(let i=0;i<36500;i++){let prev=dayAdd(d,-i);if(prev<start||test(prev))break;n++}return n}
function careGap(d,test){return idleRun(d,test,[state.careStart,state.penaltyStart,state.journey.start].sort().at(-1))}

const careKey=id=>"careitem_"+id;
const twiceCare=group=>group==="face"||group==="skin";
const careSecondKey=id=>careKey(id)+"_pm";
function careItemCount(d,item){const c=careRecord(d);return Number(!!c[careKey(item.id)])+(twiceCare(item.group)?Number(!!c[careSecondKey(item.id)]):0)}
function checkedItems(d,group){return state.careItems.filter(x=>x.group===group).map(x=>({...x,count:careItemCount(d,x)})).filter(x=>x.count>0)}
function careItemPoints(item){return item.points*item.count}
function careItemLabel(item){return item.name+(item.count>1?" ×"+item.count:"")}

function careDone(d,key){return !!careRecord(d)[key]||((key==="hair"||key==="face")&&checkedItems(d,key).length>0)}
function careCount(d,key){let n=0;for(let i=0;i<7;i++)if(careDone(dayAdd(sunday(d),i),key))n++;return n}

function carePoints(d){
 if(d<state.careStart)return [];
 const c=careRecord(d),eligible=d>=state.penaltyStart,items=[];const add=(p,label)=>{if(p)items.push({p,label})};
 for(const [key,name,target,gap] of careDefaults){
  
  const checked=key==="bath"?[]:checkedItems(d,key);
  if(checked.length)for(const item of checked)add(careItemPoints(item),name+" · "+careItemLabel(item));
  else if(c[key])add(.1,name+" · completed");
  else if(eligible&&careGap(d,x=>careDone(x,key))>=gap+1&&careGap(d,x=>careDone(x,key))%(gap+1)===0)add(-.20,name+" · missed "+(gap+1)+"-day interval");

  
 }
 const brushes=brushCount(d);if(brushes)add(.05*brushes,"Brushing · "+brushes+" completed");
 if(!brushed(d)&&eligible&&careGap(d,brushed)>=2&&careGap(d,brushed)%2===0)add(-.20,"Brushing · missed 2-day interval");

 
 const skin=checkedItems(d,"skin");for(const item of skin)add(careItemPoints(item),"Body skincare · "+careItemLabel(item));
 const stage=skinStage(d);if(!skin.length&&state.skinLists[stage].every((_,i)=>c["skin"+stage+"_"+i]))add(.05,"Skincare · completed");
 const gettingReady=checkedItems(d,"extras");for(const item of gettingReady)add(careItemPoints(item),"Getting ready · "+careItemLabel(item));if(c.ready&&!gettingReady.length)add(.05,"Getting ready · previous entry");

 if(c.wear!==undefined&&c.wear>=0)add([-.25,-.10,.05,.10][c.wear],"Invisalign · logged wear");
 if(c.mirror!==undefined&&c.mirror>=0)add([-.10,.05,.10][c.mirror],"Self-perception · logged");
 return items.filter(x=>eligible||x.p>0)
}

function careXPGroup(label){
 if(label.startsWith("Self-perception"))return null;
 if(label.startsWith("Hair care"))return "hair";
 if(label.startsWith("Face care"))return "face";
 if(label.startsWith("Body skincare")||label.startsWith("Skincare"))return "skin";
 if(label.startsWith("Getting ready")||label.startsWith("Personal touches"))return "extras";
 return "essentials"
}
function careXPPreview(d,points=carePoints(d)){
 const totals=Object.fromEntries(Object.keys(careXPNames).map(k=>[k,0]));
 for(const x of points){const group=careXPGroup(x.label);if(group&&x.p>0)totals[group]+=Math.round(x.p*100)}
 return Object.fromEntries(Object.keys(careXPNames).map(k=>{const saved=state.careXP[k],combined=saved.carry+totals[k];return [k,{xp:saved.xp,added:Math.floor(combined/CARE_XP_COST)*xpFactor(d),carry:combined%CARE_XP_COST,points:totals[k]}]}))
}
function careCHA(points){return Math.min(.10,points.filter(x=>x.p>0).reduce((n,x)=>n+x.p,0))+points.filter(x=>x.p<0).reduce((n,x)=>n+x.p,0)}
function settleCare(d){
 const points=carePoints(d),preview=careXPPreview(d,points);const positive=Math.min(.10,points.filter(x=>x.p>0).reduce((n,x)=>n+x.p,0));if(positive)addAttr(d,"CHA",positive,"Care · daily practice");
 for(const x of points)if(x.p<0)addAttr(d,"CHA",x.p,x.label);
 for(const [k,v] of Object.entries(preview)){state.careXP[k].carry=v.carry;state.careXP[k].xp+=v.added;if(v.added)adjust(d,careXPNames[k]+" · care XP",v.added)}
}


function walkingXP(total){return total<6000?0:1+Math.floor((total-6000)/1000)*.5}
function logSteps(a,total){
 if(!a||a.archived||!Number.isInteger(total)||total<0||total>100000)return false;
 total=Math.floor(total/1000)*1000;if(total<6000)total=0;
 if(a.activation===null)a.activation=gameDay();
 const old=state.logs.find(l=>l.activity===a.id&&l.date===gameDay()&&l.steps!==undefined),newXP=walkingXP(total)*xpFactor(),earned=newXP-(old?.xp||0);
 a.xp+=earned;a.lifetimeXp+=earned;if(total>=6000)a.last=gameDay();
 if(old){old.steps=total;old.xp=newXP}else if(total)state.logs.push({id:uid(),activity:a.id,date:gameDay(),steps:total,minutes:0,xp:newXP,note:"Daily step band"});
 syncHighest();save();render();return true
}

function countWeek(a,d){const start=sunday(d);let n=0;for(let i=0;i<7;i++)if(did(a,dayAdd(start,i)))n++;return n}
function streak(a,d){let n=0;for(let i=0;i<3650&&did(a,dayAdd(d,-i));i++)n++;return n}
function adjust(date,label,xp,a=null){if(!xp)return;if(a&&xp<0){a.xp+=xp;a.lost-=xp}else if(a){a.xp+=xp;a.lifetimeXp+=xp}else state.extraXP+=xp;state.adjustments.push({date,label,xp});}
function entSettlement(){const used=timeFor(ENT,gameDay()),limit=state.allowance,available=limit+state.bank,excess=Math.max(0,used-available),rate=limit===240?2:1;return {used,available,excess,bank:Math.min(600,Math.max(0,available-used)),overflow:Math.max(0,available-used-600),penalty:gameDay()<state.penaltyStart?0:Math.floor(excess/60)*rate}}

function rollingExercise(a,d){let n=0;for(let i=0;i<7;i++)if(did(a,dayAdd(d,-i)))n++;return n}
function changeStage(stage,date){const e=state.exercise;e.stage=stage;e.qualified=0;e.start=date;e.history.push({date,stage});e.penalties=[]}
function settleExercise(a,d){
 const e=state.exercise;if(a.activation===null||d<a.activation||a.starts===null||d<a.starts)return false;
 if(e.start===null){e.start=a.activation;e.history.push({date:a.activation,stage:e.stage})}
 const stage=STAGES[e.stage],last=e.penalties.at(-1);
 if(d>=state.penaltyStart&&diff(d,e.start)>=6&&rollingExercise(a,d)<stage.target&&(!last||diff(d,last)>=3)){
  adjust(d,a.name+" · rolling shortfall",-1,a);addAttr(d,"END",-.25,a.name+" · consistency missed");e.qualified=0;e.penalties.push(d);
  if(e.stage>0&&e.penalties.filter(x=>diff(d,x)<30).length>=3)changeStage(e.stage-1,dayAdd(d,1));return true
 }
 if(did(a,d)){e.qualified++;if(stage.promote&&e.qualified>=stage.promote)changeStage(e.stage+1,dayAdd(d,1))}return false
}
function closeDay(d,loggedDay){
 const eligible=d>=state.penaltyStart;let penalized=false;settleCare(d);
 if(loggedDay){const e=entSettlement();state.bank=e.bank;adjust(d,"Entertainment exceeded allowance",-e.penalty);if(e.penalty)penalized=true;state.overflow=0}
 for(const a of state.activities){
  if(a.archived||a.rule==="none"||a.starts===null||a.activation===null||d<a.starts||d<a.activation)continue;
  if(a.schedule==="exercise"){if(settleExercise(a,d))penalized=true;continue}
  if(!eligible)continue;
  if(a.schedule==="walking"){if(!did(a,d)){adjust(d,"Walking · 6K not reached",-1,a);addAttr(d,"STR",-.25,"Walking · target missed");penalized=true}continue}
  if(a.rule==="gap"){const start=[a.starts,a.activation,state.penaltyStart,state.journey.start].sort().at(-1),interval=Math.max(1,a.target),idle=idleRun(d,x=>did(a,x),start);if(idle>=interval&&idle%interval===0){adjust(d,a.name+" · missed "+interval+"-day interval",-1,a);addAttr(d,"END",-.25,a.name+" · consistency missed");penalized=true}}
 }
 settleAttributes(d,penalized);syncHighest(d);settleCollapse(d)
}

function advanceDay(to=day()){
 if(to<=gameDay())return false;
 if(state.timer)return false;
 const start=gameDay();for(let d=start;d<to;d=dayAdd(d,1))closeDay(d,d===start);
 state.gameDay=to;state.allowance=latePhase()?240:360;save();render();return true
}
function logActivity(id,minutes,note=""){
 if(!Number.isInteger(minutes)||minutes<1||minutes>1440)return false;
 if(id===ENT){state.logs.push({id:uid(),activity:ENT,date:gameDay(),minutes,xp:0,note:note.slice(0,300)});save();render();notify(duration(minutes)+" entertainment logged");return true}
 const a=state.activities.find(a=>a.id===id);if(!a||a.archived||a.schedule==="walking")return false;
 if(a.activation===null)a.activation=gameDay();
 const combined=a.carry+minutes,earned=Math.floor(combined/a.step)*a.rate*xpFactor();a.carry=combined%a.step;
 a.xp+=earned;a.lifetimeXp+=earned;a.last=gameDay();
 if(a.starts===null)a.starts=gameDay();if(a.schedule==="exercise"&&state.exercise.start===null){state.exercise.start=gameDay();state.exercise.history.push({date:gameDay(),stage:state.exercise.stage})}
 state.logs.push({id:uid(),activity:id,date:gameDay(),minutes,xp:earned,note:note.slice(0,300)});
 const gained=syncHighest();save();render();notify(gained?"Level up! +"+gained+" golden "+(gained===1?"egg":"eggs"):duration(minutes)+" logged · +"+fmt(earned)+" XP");return true
}

