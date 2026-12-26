"use strict";
// Dated entries are additive. Closed-day settlements, checkpoint history and bank balances are not replayed.
function validPast(d){return typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(ordinal(d))&&dayAdd(d,0)===d&&d<gameDay()&&diff(gameDay(),d)<=3650}
function pastFactor(d){return state.collapse.events.some(e=>diff(d,e.date)>=1&&diff(d,e.date)<=3)?.5:1}
function pastQual(d){const q=qualifying(d);return {attrs:new Set(q.map(a=>a.attr)),end:q.length>=2,will:q.some(a=>exceeded(a,d))}}
function creditPastQualification(d,before){
 if(d<state.attrStart)return;const after=pastQual(d);
 for(const k of after.attrs)if(!before.attrs.has(k)){state.qualDays[k]++;if(state.qualDays[k]%10===0)addAttr(d,k,1,"10 qualifying "+k+" days · late entry")}
 const penalties=state.adjustments.some(x=>x.date===d&&x.xp<0);
 if(after.end&&!before.end&&!penalties){state.journey.endDays++;if(state.journey.endDays%10===0)addAttr(d,"END",1,"10 consistency days · late entry")}
 if(after.will&&!before.will){state.journey.willDays++;if(state.journey.willDays%10===0)addAttr(d,"WIL",1,"10 days beyond commitment · late entry")}
}
function finishPast(d,message){syncHighest();save();render();notify(message);return true}
function addPastSession(d,id,minutes,note=""){
 if(!validPast(d)||!Number.isInteger(minutes)||minutes<1||minutes>1440)return false;
 if(id===ENT){state.logs.push({id:uid(),activity:ENT,date:d,minutes,xp:0,note:note.slice(0,300)});return finishPast(d,"Past entertainment recorded; bank unchanged")}
 const a=active().find(x=>x.id===id);if(!a||a.schedule==="walking")return false;
 const before=pastQual(d),combined=a.carry+minutes,earned=Math.floor(combined/a.step)*a.rate*pastFactor(d);
 a.carry=combined%a.step;a.xp+=earned;a.lifetimeXp+=earned;if(!a.last||d>a.last)a.last=d;
 // A late first session starts the forward penalty clock, not retroactive penalties.
 if(a.activation===null)a.activation=d>=state.journey.start?d:gameDay();
 if(a.starts===null)a.starts=gameDay();
 if(a.schedule==="exercise"&&state.exercise.start===null){state.exercise.start=gameDay();state.exercise.history.push({date:gameDay(),stage:state.exercise.stage})}
 state.logs.push({id:uid(),activity:id,date:d,minutes,xp:earned,note:note.slice(0,300)});creditPastQualification(d,before);
 return finishPast(d,"Past session logged · +"+fmt(earned)+" XP")
}
function addPastSteps(d,id,total){
 if(!validPast(d)||!Number.isInteger(total)||total<6000||total>100000||total%1000)return false;
 const a=active().find(x=>x.id===id&&x.schedule==="walking");if(!a)return false;
 const old=state.logs.find(l=>l.activity===id&&l.date===d&&l.steps!==undefined);
 if(total<=stepTotal(id,d))return false;
 const before=pastQual(d),newXP=walkingXP(total)*pastFactor(d),earned=newXP-(old?.xp||0);
 if(earned<0)return false;
 a.xp+=earned;a.lifetimeXp+=earned;if(!a.last||d>a.last)a.last=d;
 if(a.activation===null)a.activation=d>=state.journey.start?d:gameDay();
 if(old){old.steps=total;old.xp=newXP}else state.logs.push({id:uid(),activity:id,date:d,minutes:0,steps:total,xp:newXP,note:"Daily step band"});
 creditPastQualification(d,before);return finishPast(d,"Past walking updated · +"+fmt(earned)+" XP")
}
function careCreditTotals(points){const totals=Object.fromEntries(Object.keys(careXPNames).map(k=>[k,0]));for(const x of points){const k=careXPGroup(x.label);if(k&&x.p>0)totals[k]+=Math.round(x.p*100)}return totals}
function carePositive(points){return Math.min(.10,points.filter(x=>x.p>0).reduce((n,x)=>n+x.p,0))}
function addPastCare(d,key,value){
 if(!validPast(d)||d<state.careStart)return false;
 const c=careRecord(d),before=carePoints(d),oldTotals=careCreditTotals(before);let update={};
 if(key==="bath"){if(c.bath)return false;update.bath=true}
 else if(key==="brush"){if(!Number.isInteger(value)||value<=brushCount(d)||value>3)return false;update.brushCount=value}
 else if(key==="wear"||key==="mirror"){if(c[key]>=0||!Number.isInteger(value)||value<0||value>(key==="wear"?3:2))return false;update[key]=value}
 else{const item=state.careItems.find(x=>x.id===key&&!x.archived);if(!item||!Number.isInteger(value)||value<=careItemCount(d,item)||value>(twiceCare(item.group)?2:1))return false;
 const pair=[["skin_cream_partial","skin_cream_full"],["skin_scrub_partial","skin_scrub_full"]].find(x=>x.includes(key));if(pair){const other=state.careItems.find(x=>x.id===pair.find(k=>k!==key));if(other&&value+careItemCount(d,other)>2)return false}
 update[careKey(key)]=true;if(twiceCare(item.group))update[careSecondKey(key)]=value===2;
 }
 state.care[d]={...c,...update};
 const after=carePoints(d),totals=careCreditTotals(after);
 const positive=Math.round((carePositive(after)-carePositive(before))*100)/100;
 if(positive>0)addAttr(d,"CHA",positive,"Care · late daily practice");
 if(key==="wear"||key==="mirror"){const label=key==="wear"?"Invisalign":"Self-perception",negative=after.find(x=>x.label.startsWith(label)&&x.p<0);if(negative)addAttr(d,"CHA",negative.p,negative.label+" · late entry")}
 let xp=0;for(const k of Object.keys(totals)){const delta=Math.max(0,totals[k]-oldTotals[k]),saved=state.careXP[k],combined=saved.carry+delta,earned=Math.floor(combined/CARE_XP_COST)*pastFactor(d);saved.carry=combined%CARE_XP_COST;saved.xp+=earned;if(earned)adjust(d,careXPNames[k]+" · late care XP",earned);xp+=earned}
 return finishPast(d,"Past care recorded · +"+fmt(xp)+" XP")
}
function pastDialog(selected=dayAdd(gameDay(),-1)){
 const max=dayAdd(gameDay(),-1),min=dayAdd(gameDay(),-3650);
 if(!validPast(selected))selected=max;
 openDialog('<h2>Past day logs</h2><p class="muted">Add missed entries without changing today. Previously settled deductions, entertainment bank, exercise stages and Collapse history stay as they were.</p><div class="field"><label for="pastDate">Date</label><input id="pastDate" type="date" min="'+min+'" max="'+max+'" value="'+selected+'" required></div><div id="pastSummary" class="past-summary"></div><form id="pastForm"><div class="field"><label for="pastType">What did you do?</label><select id="pastType">'+active().map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join("")+'<option value="'+ENT+'">Entertainment</option><option value="__care">Personal care</option></select></div><div id="pastFields"></div><button type="submit" class="primary" style="width:100%">Save past entry</button></form>');
 const d=()=>$("pastDate").value;
 function summary(){
 const date=d(),logs=state.logs.filter(l=>l.date===date),care=careRecord(date);
 const list=logs.map(l=>{const a=state.activities.find(x=>x.id===l.activity);return '<div class="history"><span>'+esc(l.activity===ENT?"Entertainment":a?.name||"Activity")+'</span><span>'+esc(l.steps!==undefined?fmt(l.steps)+" steps":duration(l.minutes))+(l.activity===ENT?"":" · +"+fmt(l.xp)+" XP")+'</span></div>'}).join("");
 const names=[care.bath?"Bathing":null,brushCount(date)?"Brushing ×"+brushCount(date):null,...state.careItems.filter(x=>careItemCount(date,x)).map(x=>x.name+" ×"+careItemCount(date,x)),care.wear>=0?"Invisalign logged":null,care.mirror>=0?"Self-perception logged":null].filter(Boolean);
 $("pastSummary").innerHTML='<div class="eyebrow">Already recorded</div>'+(list||'<p class="muted">No activity sessions.</p>')+(names.length?'<p class="muted">Care: '+esc(names.join(", "))+'</p>':'');
 }
 function careField(){const k=$("pastCareItem").value,date=d(),c=careRecord(date),item=state.careItems.find(x=>x.id===k);let choices=[];
 if(k==="bath")choices=c.bath?[]:[[1,"Completed"]];
 else if(k==="brush")choices=[1,2,3].filter(n=>n>brushCount(date)).map(n=>[n,n+" total today"]);
 else if(k==="wear")choices=c.wear>=0?[]:["Under 8 hours","8 to under 15 hours","15–20 hours","Over 20 hours"].map((x,i)=>[i,x]);
 else if(k==="mirror")choices=c.mirror>=0?[]:["Negative","Neutral","Great"].map((x,i)=>[i,x]);
 else if(item)choices=[1,...(twiceCare(item.group)?[2]:[])].filter(n=>n>careItemCount(date,item)).map(n=>[n,n+" total today"]);
 $("pastCareVal").innerHTML=choices.length?choices.map(([v,n])=>'<option value="'+v+'">'+esc(n)+'</option>').join(""):'<option value="">Already recorded</option>';
 }
 function fields(){
 const id=$("pastType").value,date=d(),a=active().find(x=>x.id===id);summary();
 if(id==="__care"){$("pastFields").innerHTML='<p class="muted">Enter the total completed on that date. Previously recorded care counts cannot be removed here.</p><label for="pastCareItem">Care action</label><select id="pastCareItem"><option value="bath">Bathing</option><option value="brush">Brush teeth</option><option value="wear">Invisalign</option><option value="mirror">Self-perception</option>'+state.careItems.filter(x=>!x.archived).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.group+" · "+x.name)+'</option>').join("")+'</select><div class="field"><label for="pastCareVal">Total / choice</label><select id="pastCareVal"></select></div>'+(date<state.careStart?'<p class="muted">Care tracking was not active on this date.</p>':'');$("pastCareItem").onchange=careField;careField();}
 else if(a?.schedule==="walking"){$("pastFields").innerHTML='<div class="field"><label for="pastValue">Daily step total (completed thousands)</label><select id="pastValue">'+Array.from({length:95},(_,i)=>(i+6)*1000).filter(n=>n>stepTotal(id,date)).map(n=>'<option value="'+n+'">'+fmt(n)+' steps</option>').join("")+'</select></div><p class="muted">Only the increase over any previously saved step band earns XP.</p>';}
 else{const hrs=a?.step===60;$("pastFields").innerHTML='<div class="field"><label for="pastValue">'+(hrs?"Hours completed":"Minutes completed")+'</label><input id="pastValue" type="number" min="'+(hrs?.5:1)+'" max="'+(hrs?24:1440)+'" step="'+(hrs?.5:1)+'" required></div><div class="field"><label for="pastNote">Note (optional)</label><input id="pastNote" maxlength="300"></div><p class="muted">'+(id===ENT?"Recorded for history only; past entertainment allowance is not recalculated.":"Uses the activity XP rate currently configured, including any historical recovery multiplier.")+'</p>';}
 }
 $("pastDate").onchange=fields;$("pastType").onchange=fields;fields();
 $("pastForm").onsubmit=e=>{e.preventDefault();const date=d(),id=$("pastType").value,a=active().find(x=>x.id===id);if(!validPast(date))return notify("Choose a date before the current game day");let ok=false;
 if(id==="__care"){if($("pastCareVal").value!=="")ok=addPastCare(date,$("pastCareItem").value,Number($("pastCareVal").value))}
 else if(a?.schedule==="walking")ok=addPastSteps(date,id,Number($("pastValue").value));
 else if($("pastValue").value!=="")ok=addPastSession(date,id,Math.round(Number($("pastValue").value)*(a?.step===60?60:1)),$("pastNote").value);
 if(ok)fields();else notify("No new valid entry to save")};
}
