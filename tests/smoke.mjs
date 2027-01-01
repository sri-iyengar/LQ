import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const publicDir = path.join(root, "public");
const index = fs.readFileSync(path.join(publicDir, "index.html"), "utf8");
const scripts = [...index.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
assert.equal(new Set(scripts).size, scripts.length);
assert.equal(scripts.at(-1), "js/events.js");

function run(sources) {
  const elements = new Map();
  const create = () => ({
    hidden: false,
    value: "",
    textContent: "",
    innerHTML: "",
    style: {},
    classList: { toggle() {} },
    setAttribute() {},
    addEventListener() {},
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
    getContext() {
      return { fillRect() {}, fillText() {} };
    },
  });
  const storage = new Map();
  const ctx = vm.createContext({
    console,
    Date,
    Math,
    Number,
    JSON,
    Set,
    Array,
    String,
    localStorage: { getItem: (k) => storage.get(k) || null, setItem: (k, v) => storage.set(k, v) },
    document: {
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, create());
        return elements.get(id);
      },
      querySelectorAll() {
        return [];
      },
      addEventListener() {},
      activeElement: null,
    },
    window: { addEventListener() {}, scrollTo() {} },
    setInterval() {},
    setTimeout() {},
    clearTimeout() {},
    confirm() {
      return true;
    },
  });
  for (const [filename, source] of sources) vm.runInContext(source, ctx, { filename });
  const t = (s) => vm.runInContext(s, ctx);
  // Recovery transactions, protection and corrections run against both builds.
  t(`const rest = (d=gameDay()) => {
    const before=JSON.stringify(state), p=recoveryPreview(d);
    if (!p || !commitRecovery(p.draft,before)) throw Error("Cannot protect "+d);
  };
  const restNext=()=>advanceDay(dayAdd(gameDay(),1));
  const restStudy=()=>state.activities.find(a=>a.schedule==="study");
  state=fresh("2027-01-29");state.activities.filter(a=>a.schedule!=="stretch").forEach(a=>a.rule="none");state.highest=START+15;
  rest();restNext();rest();restNext();rest();restNext()`);
  assert.equal(t("recoveryBalance().total"),5);
  assert.equal(t("recoveryBalance().bank"),1);
  t('rest();restNext();rest();restNext();rest();advanceDay("2027-03-01")');
  assert.equal(t("recoveryBalance().bank"),2);
  t('state.gameDay="2027-07-01"');
  assert.equal(t("recoveryBalance().total"),9);
  assert(t('!buyRecovery() && eggs()===15 && validate(state)'));
  t('state=fresh("2027-01-01");state.highest=START+15');
  assert(t('buyRecovery("one") && !buyRecovery("one") && eggs()===12'));
  assert(t('Array.from({length:4},()=>buyRecovery()).every(Boolean) && !buyRecovery() && eggs()===0'));
  t('state=migrate(JSON.parse(JSON.stringify(state)));for(let i=0;i<9;i++){rest();restNext()}');
  assert(t('recoveryBalance().total===0 && !recoveryPreview(gameDay()) && validate(state)'));
  assert(t('!state.adjustments.length && !state.attrChanges.length && !state.collapse.events.length'));
  t(`state=fresh("2027-01-01");state.bank=110;state.collapse.peak=17;
    logActivity(ENT,900);setCare("wear",0);setCare("mirror",0);setCare("habitSlips",1);
    const preRest=xpTotal();recoveryDialog();$("confirmRecovery").onclick()`);
  assert(t('recoveryDay(gameDay()) && xpTotal()===preRest && !recoveryPreview(gameDay())'));
  assert(t('snapshotText().includes("Recovery Mode") && entSettlement().used===900 && !entSettlement().penalty'));
  assert(t('historyRows(historyReport("today"),false).some(r=>r[2]==="Recovery")'));
  t('restNext();addPastCare("2027-01-01","habitSlips",2);addPastSession("2027-01-01",restStudy().id,30)');
  assert(t('state.bank===110 && !state.collapse.events.length && state.qualDays.INT===1 && state.journey.continuity.days["2027-01-01"].includes(restStudy().id)'));
  assert(t('state.attrChanges.every(e=>e.points>=0) && state.adjustments.every(e=>e.xp>=0) && validate(state)'));
  t(`state=fresh("2027-02-01");state.activities.filter(a=>a.schedule!=="stretch").forEach(a=>a.rule="none");
    for(let i=0;i<9;i++){logActivity(restStudy().id,30);restNext()}
    rest();restNext();rest();restNext()`);
  assert(t('state.qualDays.INT===9 && !state.attrScores.WIL && adjacentDays(gameDay(),-1,restStudy().id)===9'));
  t('rest();logActivity(restStudy().id,30);restNext()');
  assert(t('state.qualDays.INT===10 && state.attrScores.WIL===1.5 && state.attrScores.INT===1'));
  t('rest("2027-02-02")');
  assert(t('state.qualDays.INT===10 && state.attrScores.WIL===1.5 && state.attrScores.INT===1 && validate(state)'));
  t(`state=fresh("2027-03-01");state.bank=30;state.highest=START+5;
    state.collapse.peak=14;logActivity(ENT,900);setCare("wear",0);restNext();
    logActivity(restStudy().id,30);const reduced=restStudy().lifetimeXp`);
  assert(t('state.collapse.events.length===1 && eggs()===0 && reduced===0.75'));
  t('rest("2027-03-01")');
  assert(t('!state.collapse.events.length && eggs()===5 && restStudy().lifetimeXp===1.5 && state.bank===30'));
  assert(t('!state.adjustments.some(e=>e.xp<0) && !state.attrChanges.some(e=>e.points<0) && validate(state)'));
  assert(t('state.logs[0].minutes===900 && !recoveryPreview("2027-03-01")'));
  t('state=fresh("2026-12-26");advanceDay("2027-01-01");delete state.recovery;state=migrate(state)');
  assert(t('recoveryPreview("2026-12-31").estimated && validate(state)'));
  t('rest("2026-12-31")');
  assert(t('validate(state) && recoveryBalance().monthly===4 && recoveryBalance().bank===0 && journeyEnd()==="2028-01-01" && !state.adjustments.some(e=>e.date==="2026-12-31" && e.xp<0)'));
  t(`const playRecoveryHistory=(retro)=>{
    state=fresh("2027-01-01");
    const date="2027-01-04";
    for(let i=0;i<17;i++){
      const a=state.activities.find(x=>x.schedule==="walking");
      logActivity(restStudy().id,33);
      logActivity(state.activities.find(x=>x.schedule==="exercise").id,20);
      logSteps(a,4000);
      if(i===3){
        setCare("wear",0);logActivity(ENT,900);setCare("habitSlips",1);
        if(!retro)rest(date);
      }
      if(i%3===0)setCare("comfortSteps",5);
      if(i%2===0)setCare("bath",true);
      restNext();
    }
    if(retro)rest(date);
    if(!validate(state))throw Error("Invalid recovery history");
    return JSON.stringify({
      xp:xpTotal(),attr:state.attrScores,qual:state.qualDays,end:state.journey.endDays,
      collapse:state.collapse,bank:state.bank,highest:state.highest,exercise:state.exercise,
      activities:state.activities.map(a=>[a.xp,a.carry,a.lost,a.missedDates]),
      per:state.attrChanges.filter(e=>e.perSource).map(e=>[e.date,e.points])
    })
  }`);
  assert.deepEqual(JSON.parse(t("playRecoveryHistory(true)")),JSON.parse(t("playRecoveryHistory(false)")));
  t(`state=fresh("2027-01-01");state.collapse.peak=16;restNext();
    logActivity(restStudy().id,30);logSteps(state.activities.find(a=>a.schedule==="walking"),4000);
    setJournal(state.activities.find(a=>a.schedule==="journal").id,gameDay(),true);
    setCare("bath",true);rest()`);
  assert(t('state.collapse.until==="2027-01-05" && xpFactor()===1 && xpTotal()===2.7 && validate(state)'));
  t('restNext()');
  assert(t('xpFactor()===0.5 && pastFactor("2027-01-02")===1'));
  t('state=fresh("2027-01-30");advanceDay("2027-02-01");rest("2027-01-30")');
  assert(t('recoveryBalance().bank===3 && recoveryBalance().monthly===4'));
  t('state=fresh("2026-12-26");advanceDay("2026-12-31");rest();restNext()');
  assert(t('recoveryBalance().bank===0 && recoveryBalance().monthly===4 && journeyDates().label==="Day 6 of 371"'));
  assert(t('$("planFinish").textContent==="Plan finish · 1 Jan 2028" && $("planExtension").textContent==="+1 day from recovery"'));
  t('state.entertainmentDays=[{date:gameDay(),hours:10}];rest();restNext()');
  assert(t('$("planFinish").textContent==="Plan finish · 2 Jan 2028" && $("planExtension").textContent==="+2 days from recovery"'));
  assert(t('entertainmentPlan(state.entertainmentDays,gameDay()).next==="2027-01-12" && validate(state)'));
  assert(t('!validate({...state,recovery:{...state.recovery,entries:state.recovery.entries.concat(state.recovery.entries.at(-1))}})'));
  // Missing one day pauses the streak, even with a voluntary sub-goal step log.
  t(`state=fresh("2027-01-01");const recoveryWalk=()=>state.activities.find(a=>a.schedule==="walking");
    for(let i=0;i<9;i++){logSteps(recoveryWalk(),4000);restNext()}
    rest();logSteps(recoveryWalk(),4000);restNext();
    logSteps(recoveryWalk(),5000);restNext();
    rest();logSteps(recoveryWalk(),4000);restNext()`);
  assert(t('walkingProgress(recoveryWalk(),gameDay()).goal===5000 && walkingProgress(recoveryWalk(),gameDay()).consecutive===1'));
  t('state=fresh("2027-01-01");state.highest=START+2;rest();restNext()');
  assert(t('!buyRecovery() && eggs()===2 && state.recovery.entries.length===1'));
  t('state=fresh("2027-01-01");advanceDay("2027-01-03");rest("2027-01-02")');
  assert(t('recentMisses(restStudy(),gameDay()).join()==="2027-01-01" && !state.adjustments.some(e=>e.date==="2027-01-02")'));
  t('restNext()');
  assert(t('state.adjustments.some(e=>e.date==="2027-01-03" && e.questId===restStudy().id && e.xp===-0.5)'));
  // Recovery edits must be atomic and keep original observations.
  t(`const changeRest=(target,remove)=>{
    const before=JSON.stringify(state), result=recoveryPreview(target,remove);
    if (!result || JSON.stringify(state)!==before || !commitRecovery(result.draft,before))
      throw Error("Failed recovery edit "+remove);
    return result.refund;
  };
  state=fresh("2027-01-01");logActivity(ENT,900);setCare("wear",0);setCare("mirror",0);
  setCare("habitSlips",2);rest();$("undoRecovery").onclick();$("cancelRecovery").onclick()`);
  assert(t('recoveryDay(gameDay()) && recoveryBalance().monthly===3'));
  t('$("undoRecovery").onclick();$("confirmRecovery").onclick()');
  assert(t('!recoveryDay(gameDay()) && entSettlement().penalty===9 && recoveryBalance().monthly===4 && !recoveryPreview(null,gameDay())'));
  t(`restNext();
    const ordinaryScores=()=>JSON.stringify([xpTotal(),state.attrScores,state.collapse,state.bank,state.qualDays,journeyEnd()]);
    const originalScores=ordinaryScores();
    rest("2027-01-01");changeRest(null,"2027-01-01")`);
  assert.deepEqual(JSON.parse(t("ordinaryScores()")), JSON.parse(t("originalScores")));
  assert(t('state.logs[0].minutes===900 && state.care["2027-01-01"].habitSlips===2 && validate(state)'));
  t(`rest("2027-01-01");selectDate("2027-01-01");$("editRecovery").onclick();
    $("recoveryTarget").value=gameDay();$("reviewRecovery").onclick();$("confirmRecovery").onclick()`);
  assert(t('recoveryDay(gameDay()) && !recoveryDay("2027-01-01") && recoveryBalance().monthly===3 && state.logs[0].date==="2027-01-01" && validate(state)'));
  t('changeRest("2027-01-01",gameDay())');
  assert(t('!recoveryPreview("2027-01-01","2027-01-01") && !recoveryPreview("2027-01-03","2027-01-01") && xpTotal()===0.004'));
  t(`state=fresh("2027-01-01");state.highest=START+18;
     for(let i=0;i<5;i++)buyRecovery("stock"+i);
     for(let i=0;i<5;i++){rest();restNext()}
     buyRecovery("replacement")`);
  assert(t('eggs()===0 && recoveryBalance().bank===5'));
  assert.equal(t('changeRest(null,"2027-01-05")'),3);
  assert(t('eggs()===3 && recoveryBalance().bank===5 && !buyRecovery("replacement") && !recoveryPreview(null,"2027-01-05") && validate(state)'));
  t('state=migrate(JSON.parse(localStorage.getItem(KEY)));rest()');
  assert(t('eggs()===3 && recoveryBalance().bank===4 && validate(state)'));
  t('state=fresh("2027-01-31");rest();restNext();changeRest(gameDay(),"2027-01-31")');
  assert(t('recoveryBalance().monthly===3 && recoveryBalance().bank===4 && journeyEnd()==="2028-01-01"'));
  t('state=fresh("2027-01-01");state.collapse.peak=16;restNext();logActivity(restStudy().id,30);rest();changeRest(null,gameDay())');
  assert(t('state.collapse.until==="2027-01-04" && xpFactor()===0.5 && restStudy().lifetimeXp===0.75 && validate(state)'));
  t(`state=fresh("2027-01-01");setTab("todos");
    changeTodo("add",null,"Small task");const todoKey=state.todos[0].id;
    changeTodo("edit",todoKey,"<Errand>");changeTodo("done",todoKey)`);
  assert(t('xpTotal()===0.05 && !changeTodo("done",todoKey) && validate(state)'));
  assert(t('!state.logs.length && !qualifying(gameDay()).length && !state.attrChanges.length && $("todoDone").innerHTML.includes("&lt;Errand&gt;")'));
  assert(t('changeTodo("undo",todoKey) && xpTotal()===0 && !changeTodo("undo",todoKey)'));
  t('rest();changeTodo("done",todoKey);changeTodo("add",null,"Later");restNext();state=migrate(JSON.parse(localStorage.getItem(KEY)))');
  assert(t('xpTotal()===0.05 && !state.attrChanges.length && !changeTodo("undo",todoKey) && changeTodo("delete",state.todos[1].id) && validate(state)'));
  t(`state=fresh("2027-01-01");changeTodo("add",null,"ekhata","Huge");
    const projectId=state.todos[0].id;
    changeTodo("step",projectId,"Find documents");changeTodo("step",projectId,"Submit");
    changeTodo("toggle",projectId,"0");changeTodo("next",projectId);
    state=migrate(JSON.parse(localStorage.getItem(KEY)));render();
    const secondId=state.todos[1].id`);
  assert(t('validate(state) && state.todos[1].size==="Huge" && xpTotal()===0.05'));
  assert(t('$("todoOpen").innerHTML.includes("ekhata Part 2") && $("todoDone").innerHTML.includes("ekhata Part 1")'));
  assert(t('state.todos[0].steps.length===1 && state.todos[1].steps[0].title==="Submit"'));
  assert(t('changeTodo("next",secondId) && todoName(state.todos[2])==="ekhata Part 3" && validate(state)'));
  assert(t('!changeTodo("undo",projectId) && changeTodo("undo",secondId) && changeTodo("undo",projectId)'));
  assert(t('state.todos.length===1 && state.todos[0].steps.length===2 && xpTotal()===0 && validate(state)'));
  t('changeTodo("effort",projectId);state=migrate(JSON.parse(localStorage.getItem(KEY)));render()');
  assert(t('$("todoOpen").innerHTML.includes("+0.15 XP") && changeTodo("next",projectId) && validate(state)'));
  assert(t('xpTotal()===0.15 && !state.todos[1].highEffort && !changeTodo("effort",projectId)'));
  assert(t('changeTodo("done",state.todos[1].id) && xpTotal()===0.2 && validate(state)'));
  assert(t('changeTodo("undo",state.todos[1].id) && changeTodo("undo",projectId) && xpTotal()===0'));
  t(`saveMood("Going through the motions");saveMood('Mixed "<day>"');
    state=migrate(JSON.parse(localStorage.getItem(KEY)));render()`);
  assert(t('validate(state) && xpTotal()===0 && hasDayEntries(gameDay())'));
  assert(t('$("myMoods").innerHTML.includes("&lt;day&gt;") && !$("calendar").innerHTML.includes("<day>")'));
  assert(t('historyRows(historyReport("today"),true).at(-1).some(cell=>String(cell).includes("Going through the motions"))'));
  assert(t('saveMood("Going through the motions",true) && state.moods[gameDay()].length===1'));
  t('removeDayCare(gameDay())');
  assert(t('!hasDayEntries(gameDay()) && validate(state)'));
  t('state=fresh("2026-12-26");setJournal(active().find(a=>a.schedule==="journal").id,gameDay(),true);advanceDay("2026-12-31");rest();restNext();setTab("today")');
  assert(t('$("tasks").innerHTML.includes(`4 misses in a row · <strong class="miss-warning">Miss today: −1 XP, −0.25 END`) && !$("tasks").innerHTML.includes("Last deduction") && gapDays(active().find(a=>a.schedule==="journal"),gameDay())===5'));
  t('restNext();restNext()');
  assert.equal(t('active().find(a=>a.schedule==="journal").lost'),3);
  t('setJournal(active().find(a=>a.schedule==="journal").id,gameDay(),true);restNext()');
  assert(t('gapDays(active().find(a=>a.schedule==="journal"),gameDay())===1'));
  // Brain is a read-only projection, including late logs and non-timed quests.
  t('state=fresh("2026-12-26");setTab("brain")');
  assert(t('$("brainTime").disabled && $("brainInfo").innerHTML.includes("preview")'));
  assert(t('$("brainArt").innerHTML.includes("study-preview") && $("brainInfo").innerHTML.match(/class="untried"/g).length===12'));
  assert(t('combinedBrain(active(),gameDay()).questCount===0 && combinedBrain(active(),gameDay()).days.size===0'));
  assert(t('$("brainDaySummary").textContent.includes("Day 1 of 371") && !$("brainArt").innerHTML.includes("practice-dot")'));
  assert(t('[1,10,30,100].every((n,i,a)=>!i || practiceWidth(n)>practiceWidth(a[i-1]))'));
  assert(t('brainLinks([{route:["attention","memory"],practiced:true,dates:["a","b"]},{route:["memory","attention"],practiced:true,dates:["b","c"]}])[0].dates.size===3'));
  t(`const brainBook=state.activities.find(a=>norm(a.name)==="readlearn");
    const brainWalk=state.activities.find(a=>a.schedule==="walking");
    const brainJournal=state.activities.find(a=>a.schedule==="journal");
    const brainClean=state.activities.find(isCleaning);
    state.gameDay="2026-12-28";
    state.logs=[
      [brainBook,0,10],[brainBook,2,15],[brainBook,2,15],
      [brainWalk,1,0,{steps:4200}],[brainJournal,1,0,{journal:true}],
      [brainClean,0,45,{cleanBank:30}],[brainClean,1,0,{cleanBank:-15}]
    ].map(([a,n,minutes,extra])=>({id:uid(),activity:a.id,date:dayAdd(state.journey.start,n),minutes,xp:0,...extra}));
    render();const beforeBrain=JSON.stringify(state)`);
  assert(t('$("brainQuest").value==="" && $("brainArt").innerHTML.includes("3 practice days")'));
  assert(t('$("brainArt").innerHTML.includes("brain-link shared") && $("brainInfo").innerHTML.includes("2026-12-28 · 1 quest")'));
  assert(t('combinedBrain(state.activities,gameDay()).days.get("2026-12-27")===2'));
  assert(t('$("brainDaySummary").textContent.includes("Day 3 of 371") && $("brainArt").innerHTML.match(/practice-dot/g).length===3'));
  assert(t('$("brainSessionDots").innerHTML.match(/<i title/g).length===2'));
  t('state.logs.push({activity:brainJournal.id,date:"2026-12-27",minutes:5,journalTime:true})');
  assert.equal(t('practiceSessions("2026-12-27",new Set([brainJournal.id])).length'),1);
  t("state.logs.pop()");
  assert(t('brainLinks([{route:["vision","language"],practiced:true},{route:["language","vision"],practiced:true}]).length===1'));
  t('$("brainTime").value="0";$("brainTime").oninput()');
  assert(t('!$("brainArt").innerHTML.includes("brain-link shared") && !$("brainInfo").innerHTML.includes("Walking")'));
  assert(t('$("brainArt").innerHTML.match(/practice-dot/g).length===1 && $("brainSessionList").innerHTML.includes("45 min")'));
  t('$("brainNow").onclick();$("brainQuest").value=brainBook.id;$("brainQuest").onchange()');
  assert(t('$("brainInfo").innerHTML.includes("30 min") && $("brainArt").innerHTML.includes("2 practice days")'));
  assert(t('brainHistory(brainWalk,gameDay()).steps===4200 && brainHistory(brainJournal,gameDay()).days.size===1'));
  assert(t('brainHistory(brainClean,gameDay()).minutes===45 && brainHistory(brainClean,gameDay()).days.size===1'));
  t('$("brainTime").value="1";$("brainTime").oninput()');
  assert(t('$("brainInfo").innerHTML.includes("10 min") && !$("brainInfo").innerHTML.includes("30 min")'));
  t('$("brainQuest").value=brainWalk.id;$("brainQuest").onchange()');
  assert(t('$("brainInfo").innerHTML.includes("4,200 steps")'));
  t('$("brainNow").onclick();setTab("today")');
  assert(t('JSON.stringify(state)===beforeBrain && !brainThrough'));
  t('state=fresh("2026-12-26");state.gameDay="2026-12-28";const warningJournal=active().find(a=>a.schedule==="journal")');
  assert(!t('ruleStatusHtml(warningJournal).includes("miss-warning")'));
  assert.equal(t("ruleStatus(warningJournal)"), "2 misses in a row · Miss today: No XP or END loss · Next penalty at 4 misses");
  t('state.gameDay="2026-12-30"');
  assert.equal(t("ruleStatus(warningJournal)"), "4 misses in a row · Miss today: −1 XP, −0.25 END");
  t('state.gameDay="2026-12-29"');
  t("render()");
  assert.match(t('$("tasks").innerHTML'), /Journaling<\/label>\s*<div class="muted ">Not logged · 0 XP<\/div>\s*<div class="muted tiny">3 misses in a row · <strong class="miss-warning">Miss today/);
  assert(t('ruleStatus(warningJournal).includes("Miss today: −1 XP, −0.25 END")'));
  assert.match(t("ruleStatusHtml(warningJournal)"), /class="miss-warning">Miss today: −1 XP, −0.25 END<\/strong>/);
  t("setJournal(warningJournal.id,gameDay(),true)");
  assert.equal(t("ruleStatus(warningJournal)"), "Today complete");
  assert(t('$("tasks").innerHTML.includes("Logged today · ✓ · 1 XP")'));
  assert(!t('ruleStatus(warningJournal).includes("Miss today")'));

  // A live record opens one dialog. Only its 24-hour badge survives reloading.
  t("state=fresh();state.extraXP=threshold(1);syncHighest();save();render()");
  assert(t('$("celebration").open && !$("newLevel").hidden'));
  assert.equal(t('$("levelJourney").textContent'), "−35 → −34");
  t('$("celebration").close();state=migrate(JSON.parse(localStorage.getItem(KEY)));render()');
  assert(t('validate(state) && !$("celebration").open && !$("newLevel").hidden'));
  assert(!t("validate({...state,levelUpAt:'invalid'})"));
  t("refreshLevelBadge(state.levelUpAt+86400000)");
  assert(t('$("newLevel").hidden'));
  t("state.extraXP=0;syncHighest();state.extraXP=threshold(1);syncHighest();render()");
  assert(!t('$("celebration").open'));
  t("state.extraXP=threshold(36);syncHighest();render()");
  assert.equal(t('$("levelJourney").textContent'), "−34 → 1");
  t('$("celebration").close()');
  // Eggs stay spendable until explicitly exchanged. Old saves have no freeze fields.
  t(`function freezeGame(n=2) {
    state=fresh("2026-12-27");
    state.extraXP=threshold(n);
    syncHighest();
    save();
    render();
  }
  const questId=name=>active().find(a=>a.name===name).id;
  const freezeQuest=name=>changeFreeze(gameDay(),"quest:"+questId(name));
  const nextFreezeDay=()=>advanceDay(dayAdd(gameDay(),1));`);
  // Same-date minimums, extra blocks, carry, and cumulative rounding.
  t(`const skillByName=name=>active().find(a=>a.name===name);
    const playMinutes=(name,m)=>logActivity(questId(name),m);
    const resetTimed=()=>{state=fresh("2026-12-27")}`);
  // Two independent stretch goals. A partial first session starts no penalty clock.
  t(`resetTimed();
    const morning=()=>skillByName("Morning stretches"),evening=()=>skillByName("Evening stretches");
    const stretchTime=(quest,m)=>logActivity(quest().id,m);
    const stretchReset=()=>{resetTimed();for(const a of active())if(a.schedule!=="stretch")a.rule="none"};
    state.activities=state.activities.filter(a=>a.schedule!=="stretch");
    const beforeStretch=JSON.stringify(state.activities);
    state=migrate(migrate(JSON.parse(JSON.stringify(state))));
    render()`);
  assert(t("validate(state) && active().filter(a=>a.schedule==='stretch').length===2"));
  assert(t("beforeStretch===JSON.stringify(state.activities.slice(0,-2))"));
  assert.match(t('$("tasks").innerHTML'), /Starts after 5 min/);
  t("logDialog(morning().id)");
  assert.equal(Number(t('$("minutes").value')), 5);
  t('closeDialog();stretchReset();stretchTime(morning,4);advanceDay("2027-01-06")');
  assert(
    t(
      "morning().activation===null && morning().starts===null && morning().lost===0 && evening().lost===0",
    ),
  );
  t("stretchTime(morning,2);stretchTime(morning,3)");
  assert(
    t("morning().activation===gameDay() && morning().starts===gameDay() && morning().xp===0.25"),
  );
  assert(t("evening().activation===null && state.exercise.start===null"));
  t("editTime(state.logs.at(-1).id,2)");
  assert(t("morning().activation===null && morning().starts===null && morning().xp===0"));
  t("editTime(state.logs.at(-1).id,8);stretchTime(evening,5)");
  assert(t("morning().xp===0.5 && evening().xp===0.25 && timeBudget(gameDay()).used===15"));
  t("nextFreezeDay()");
  assert.equal(t("state.qualDays.STR"), 1);
  assert(
    t("state.journey.continuity.days['2027-01-06'].includes(morning().id) && validate(state)"),
  );
  t("nextFreezeDay();nextFreezeDay()");
  assert(t("morning().lost===0 && evening().lost===0"));
  assert.match(t("ruleStatus(morning())"), /Miss today: −0.5 XP/);
  t("nextFreezeDay()");
  assert(t("morning().lost===0.5 && evening().lost===0"));
  t("nextFreezeDay()");
  assert(t("morning().lost===2 && evening().lost===0.5"));
  assert.equal(t("roundAttribute(state.attrScores.END)"), -0.6);
  assert(t("validate(state) && state.exercise.start===null"));
  t(`stretchReset();
    for(let i=0;i<7;i++){
      if(i!==1 && i!==4)stretchTime(morning,5);
      if(i%2===0)stretchTime(evening,5);
      nextFreezeDay();
    }`);
  assert(t("morning().lost===0 && evening().lost===0"));
  t("nextFreezeDay();nextFreezeDay()");
  assert(t("morning().lost===1 && evening().lost===1"));
  t('stretchReset();state.gameDay="2027-01-08";addPastSession("2027-01-04",morning().id,5)');
  assert(
    t(
      'morning().starts===gameDay() && did(morning(),"2027-01-04") && recentMisses(morning(),gameDay()).length===0',
    ),
  );
  t(`stretchReset();state.collapse.events.push({date:"2026-12-26",lostEggs:0,lostBank:0,rollback:0});
    state.collapse.until="2026-12-29";stretchTime(evening,5)`);
  assert(t("evening().xp===0.125 && validate(migrate(JSON.parse(localStorage.getItem(KEY))))"));
  t(
    'freezeGame();buyFreeze("task");stretchTime(morning,5);nextFreezeDay();freezeQuest("Morning stretches");nextFreezeDay()',
  );
  assert(t("recentMisses(morning(),gameDay()).length===0 && validate(state)"));
  for (const [name, sequence] of [
    [
      "Meditate",
      [
        [9, 0],
        [1, 1],
        [1, 1.1],
        [4, 1.5],
      ],
    ],
    [
      "Clean / Organize",
      [
        [14, 0],
        [1, 1],
        [4, 1],
        [1, 1.33],
        [5, 1.67],
        [5, 2],
      ],
    ],
    [
      "Read / Learn",
      [
        [14, 0],
        [1, 0.75],
        [5, 1],
      ],
    ],
    [
      "Study",
      [
        [20, 0],
        [10, 1.5],
        [9, 1.5],
        [1, 2],
      ],
    ],
    [
      "Exercise",
      [
        [9, 0],
        [1, 1],
        [10, 2],
      ],
    ],
    [
      "Office work",
      [
        [30, 0],
        [30, 0.5],
        [60, 1],
      ],
    ],
    [
      "Create",
      [
        [19, 0],
        [1, 1],
        [150, 8.5],
        [10, 9],
        [540, 9],
      ],
    ],
  ]) {
    t("resetTimed()");
    for (const [minutes, expected] of sequence) {
      const preview = t(`timedAward(skillByName("${name}"),gameDay(),${minutes}).xp`);
      assert(t(`playMinutes("${name}",${minutes})`));
      assert.equal(t("state.logs.at(-1).xp"), preview);
      assert.equal(t("xpTotal()"), expected, name);
      assert(t("validate(migrate(JSON.parse(localStorage.getItem(KEY))))"));
    }
  }
  assert.equal(t("timeBudget(gameDay()).used"), 720);
  assert(t('$("tasks").innerHTML.includes("9 XP cap reached")'));
  assert.equal(t('skillByName("Create").carry'), 0);
  t('resetTimed();playMinutes("Create",720)');
  assert.equal(t("xpTotal()"), 9);
  assert(t("editTime(state.logs[0].id,19)"));
  assert.equal(t("xpTotal()"), 0);
  t('playMinutes("Create",1);editTime(state.logs[0].id,719)');
  assert.equal(t("xpTotal()"), 9);
  assert(t("editTime(state.logs[0].id,0)"));
  assert.equal(t("xpTotal()"), 0);
  // Study labels share one parent, including timers, imports and closed days.
  t(`resetTimed();const studyParent=questId("Study");logDialog(studyParent);
    const chooseStudy=(track,mode)=>{$("sessionTrack").value=track;$("sessionTrack").onchange();$("sessionMode").value=mode};
    chooseStudy("theory","recall");$("minutes").value=20;$("logForm").onsubmit({preventDefault(){}})`);
  assert(t('state.logs[0].study==="theory.recall" && xpTotal()===0'));
  t('logDialog(studyParent);chooseStudy("career","code");$("startTimer").onclick();state.timer.started-=600001');
  assert(t('validate(state) && state.timer.study==="career.code"'));
  t('state=migrate(JSON.parse(JSON.stringify(state)));$("finishTimer").onclick()');
  assert(t('state.logs[1].study==="career.code" && xpTotal()===1.5 && timeBudget(gameDay()).used===30'));
  assert(t('did(skillByName("Study"),gameDay()) && validate(state)'));
  assert(!t('validate({...state,logs:[{...state.logs[0],study:"theory.debug"}]})'));
  assert(!t('validate({...state,logs:[{...state.logs[0],activity:LIFE}]})'));
  assert(t('historyRows(historyReport("today"),false)[2].slice(-2).join()==="Study Career,Apply · Solve / code"'));
  assert(t('historyRows(historyReport("today"),true)[1].slice(4,7).join()==="30,10,20"'));
  t(`const studyBefore=JSON.stringify(state);$("brainQuest").value=studyParent;setTab("brain")`);
  assert(t('$("brainInfo").innerHTML.includes("30 min") && $("brainArt").innerHTML.includes("reasoning")'));
  assert(t('combinedBrain(active(),gameDay()).questCount===1 && combinedBrain(active(),gameDay()).days.get(gameDay())===1'));
  assert(!t('brainLinks(combinedBrain(active(),gameDay()).paths).some(e=>e.uses>1)'));
  assert(t('$("brainInfo").innerHTML.match(/class="untried"/g).length===10'));
  t('$("brainQuest").value="";renderBrain()');
  assert(t('$("brainInfo").innerHTML.match(/class="logged"/g).length===2 && $("brainArt").innerHTML.includes("study-preview")'));
  assert(t('brainLinks(combinedBrain(active(),gameDay()).paths).some(e=>e.uses===1 && e.studyPreview)'));
  assert(t('studyPaths(new Map([["",30]])).filter(p=>!p.practiced).length===12'));
  assert(t('studyPaths(new Map(),"theory").length===5 && studyPaths(new Map(),"career").length===7'));
  t('$("brainQuest").value=studyParent;renderBrain()');
  t('$("exploreTrack").value="theory";$("exploreTrack").onchange();$("exploreMode").value="recall";$("exploreMode").onchange()');
  assert(t('$("brainInfo").innerHTML.includes("20 min") && !$("brainInfo").innerHTML.includes("Solve / code")'));
  assert(t('$("brainSessionDots").innerHTML.includes("1 session on") && $("brainSessionList").innerHTML.includes("Recall")'));
  assert(t('JSON.stringify(state)===studyBefore'));
  t('setTab("today");timeDialog(state.logs[1].id);$("editStudyMode").value="debug";$("editTimeForm").onsubmit({preventDefault(){}})');
  assert(t('state.logs[1].study==="career.debug" && xpTotal()===1.5'));
  t('state.gameDay="2026-12-28";studyLabelDialog(state.logs[0].id);$("labelMode").value="answer";$("saveStudyLabel").onclick()');
  assert(t('state.logs[0].study==="theory.answer" && xpTotal()===1.5'));
  assert.equal(t('savePastDay("2026-12-27",[{kind:"time",id:studyParent,value:10,study:"career.interview"}])'),"");
  assert(t('state.logs.at(-1).study==="career.interview" && xpTotal()===2 && validate(state)'));
  assert(t('studyRehearsals(skillByName("Study"),gameDay(),"career").includes("Last 2026-12-27")'));
  assert(!t('studyRehearsals(skillByName("Study"),"2026-12-26","career").includes("Last")'));
  assert(t('editTime(state.logs.at(-1).id,10)===false'));
  t('selectDate("2026-12-27");logDialog(studyParent);chooseStudy("theory","reread");$("minutes").value=10;$("logForm").onsubmit({preventDefault(){}})');
  assert(t('state.logs.at(-1).study==="theory.reread" && xpTotal()===2.5 && validate(state)'));
  t('selectDate(gameDay())');
  assert(t('studyPractice(skillByName("Study"),"2026-12-26").minutes===0'));
  t('resetTimed();playMinutes("Study",20);state.gameDay="2026-12-28";playMinutes("Study",30)');
  assert.equal(t("xpTotal()"), 1.5);
  t('addPastSession("2026-12-27",questId("Study"),10)');
  assert.equal(t("xpTotal()"), 3);
  t(
    'addPastSession("2026-12-27",questId("Create"),720);addPastSession("2026-12-27",questId("Create"),20)',
  );
  assert.equal(t('skillByName("Create").xp'), 9);
  t('playMinutes("Create",20)');
  assert.equal(t('skillByName("Create").xp'), 10);
  t('resetTimed();playMinutes("Clean / Organize",20);editTime(state.logs[0].id,25)');
  assert.equal(t("xpTotal()"), 1.67);
  t('adjust(gameDay(),"Penalty",-1,skillByName("Clean / Organize"))');
  assert(t("validate(state)"));
  // PER starts on the open date, including qualifying work already logged.
  t(`resetTimed();
    const livePER=()=>attributeProjection(gameDay()).PER;
    const settledPER=()=>state.attrScores.PER;
    playMinutes("Study",90);
    delete state.perStart;delete state.attrScores.PER;
    addAttr("2026-12-26","WIL",2,"Previous streak");
    addAttr("2026-12-26","END",1,"Previous consistency")`);
  assert(t("validate(state)"));
  t("state=migrate(JSON.parse(JSON.stringify(state)));render()");
  assert.equal(t("state.perStart"), "2026-12-27");
  assert.equal(t("livePER()"), 0.06);
  assert(
    t('$("attrRadar").innerHTML.includes(">PER<") && $("tasks").innerHTML.includes("+0.06 PER")'),
  );
  assert.match(t("snapshotText()"), /Perseverance 0.06/);
  assert.equal(t('scoreDays(gameDay(),"attr")[0].totals.get("PER")'), 0.06);
  t("editTime(state.logs[0].id,40);nextFreezeDay()");
  assert.equal(t("settledPER()"), 0.01);
  t(
    'addPastSession("2026-12-26",questId("Study"),90);addPastSession("2026-12-27",questId("Study"),20)',
  );
  assert.equal(t("settledPER()"), 0.03);
  assert.equal(t('previewDayDeletion("2026-12-27").draft.attrScores.PER'), 0);
  assert(t("validate(state) && !validate({...state,attrScores:{...state.attrScores,PER:99}})"));
  t("state=migrate(JSON.parse(localStorage.getItem(KEY)))");
  assert.equal(t("livePER()"), 0.03);
  for (const [name, minutes, expected] of [
    ["Clean / Organize", 45, 0.06],
    ["Read / Learn", 25, 0.01],
    ["Create", 200, 0.18],
    ["Exercise", 30, 0.1],
    ["Meditate", 20, 0.05],
    ["Morning stretches", 7, 0.01],
    ["Evening stretches", 8, 0.01],
    ["Office work", 240, 0.01],
    ["Journaling", 90, 0],
  ]) {
    t(`resetTimed();playMinutes("${name}",${minutes})`);
    assert.equal(t("livePER()"), expected, name);
  }
  t('resetTimed();logSteps(skillByName("Walking"),6000)');
  assert.equal(t("livePER()"), 0.02);
  t('logSteps(skillByName("Walking"),4000);logActivity(LIFE,120);logActivity(ENT,60)');
  assert.equal(t("livePER()"), 0);
  t(`resetTimed();state.gameDay="2027-04-01";playMinutes("Meditate",40)`);
  assert.equal(t("livePER()"), 0);
  t('playMinutes("Meditate",16)');
  assert.equal(t("livePER()"), 0.13);
  t(`resetTimed();changeRepeatCount("comfortSteps",19);changeRepeatCount("habitCorrections",5);
    changeRepeatCount("habitSlips",2);nextFreezeDay()`);
  assert.equal(t("settledPER()"), 0.1);
  assert.equal(t("state.attrScores.WIL"), 0.99);
  t(`addAttr(gameDay(),"END",0.5,"Partial");addAttr(gameDay(),"WIL",0.5,"Streak")`);
  assert.equal(t("settledPER()"), 0.1);
  t(`addAttr(gameDay(),"END",-0.1,"Loss");addAttr(gameDay(),"END",0.5,"Consistency");
     addAttr(gameDay(),"WIL",1.5,"Streak");save();state=migrate(JSON.parse(localStorage.getItem(KEY)))`);
  assert.equal(t("settledPER()"), 0.4);
  assert(t('validate(state) && perseveranceProgress("WIL").due===0'));
  t('addPastCare("2026-12-27","comfortSteps",39)');
  assert.equal(t("settledPER()"), 0.5);
  assert(!t('addPastCare("2026-12-27","comfortSteps",39)'));
  assert.equal(t("settledPER()"), 0.5);
  // Bank actual extra cleaning once. Redeemed minutes qualify without adding clock time.
  t(`resetTimed();
    const cleaner=()=>skillByName("Clean / Organize");
    const cleanBalance=()=>cleaningBank(cleaner()).balance;
    const cleanLog=(minutes,mode="bank")=>logActivity(cleaner().id,minutes,"",undefined,mode);
    const redeemClean=()=>cleanLog(0,"use");
    logDialog(cleaner().id);$("minutes").value="25";$("minutes").oninput()`);
  assert.match(t('$("bankExtra").textContent'), /Bank 10 min/);
  t('$("logForm").onsubmit({preventDefault(){},submitter:{id:"bankExtra"}})');
  assert.equal(t("cleanBalance()"), 10);
  assert.equal(t("cleaner().xp"), 1);
  assert.equal(t("timeBudget(gameDay()).used"), 25);
  assert(!t("redeemClean()"));
  assert(!t('logActivity(questId("Study"),45,"",undefined,"bank")'));
  t("nextFreezeDay();state=migrate(JSON.parse(localStorage.getItem(KEY)))");
  assert(t("validate(state)"));
  assert.match(t('$("tasks").innerHTML'), /5 min left after use/);
  t('useCleaningDialog(cleaner().id);$("confirmUseClean").onclick()');
  assert.equal(t("timeBudget(gameDay()).used"), 0);
  assert.equal(t("cleaner().xp"), 1);
  assert.equal(t("cleanBalance()"), 0);
  assert(!t("did(cleaner(),gameDay())"));
  t('cleanLog(5,"earn")');
  assert(t("did(cleaner(),gameDay()) && validate(state)"));
  assert.equal(t("cleaner().xp"), 2);
  assert.equal(t("timeBudget(gameDay()).used"), 5);
  assert.equal(t('historyReport("week").totals.get(cleaner().id)'), 30);
  t("resetTimed();cleanLog(45);nextFreezeDay();redeemClean()");
  assert.equal(t("settledPER()"), 0.06);
  assert.equal(t("livePER()"), 0.06);
  assert(t("did(cleaner(),gameDay()) && validate(state)"));
  assert(!t("redeemClean()"));
  assert.equal(t("cleanBalance()"), 15);
  assert.equal(t("timeBudget(gameDay()).used"), 0);
  assert.equal(t("cleaner().xp"), 2);
  assert.throws(() => t('previewDayDeletion("2026-12-27")'), /Cleaning Bank/);
  t('timeDialog(state.logs.at(-1).id);$("returnCleaning").onclick()');
  assert.equal(t("cleanBalance()"), 30);
  assert.equal(t("cleaner().xp"), 1);
  t("redeemClean();nextFreezeDay();redeemClean();nextFreezeDay()");
  assert.equal(t("cleanBalance()"), 0);
  assert.equal(t("cleaner().xp"), 3);
  assert.equal(t("recentMisses(cleaner(),gameDay()).length"), 0);
  assert.equal(t("adjacentDays(gameDay(),-1,cleaner().id)"), 3);
  assert(t("validate(state)"));
  t("resetTimed();cleanLog(135)");
  assert.equal(t("cleanBalance()"), 105);
  assert.equal(t("cleaner().xp"), 2);
  assert(!t("validate({...state,logs:[{...state.logs[0],cleanBank:106}]})"));
  assert(!t("validate({...state,logs:[{...state.logs[0],minutes:0,cleanBank:-15}]})"));
  t("editTime(state.logs[0].id,25)");
  assert.equal(t("cleanBalance()"), 10);
  assert.equal(t("cleaner().xp"), 1);
  t("editTime(state.logs[0].id,25,undefined,false)");
  assert.equal(t("cleaner().xp"), 1.67);
  assert.equal(t("cleanBalance()"), 0);
  t(
    'resetTimed();cleanLog(10,"earn");cleanLog(20);nextFreezeDay();cleanLog(5,"earn");redeemClean()',
  );
  assert.equal(t("cleaner().xp"), 2);
  assert.equal(t("cleanBalance()"), 5);
  t("editTime(state.logs.at(-2).id,15)");
  assert.equal(t("cleanBalance()"), 15);
  assert(t("validate(state)"));
  t(
    'resetTimed();state.timer={activity:cleaner().id,started:Date.now()-2700000};$("finishTimer").onclick();$("bankClean").onclick()',
  );
  assert(t("!state.timer && cleanBalance()===30 && validate(state)"));
  t("nextFreezeDay();nextFreezeDay()");
  assert.equal(t("cleanBalance()"), 30);
  assert.equal(t("recentMisses(cleaner(),gameDay()).length"), 1);
  t('resetTimed();state.gameDay="2027-04-01";playMinutes("Meditate",15)');
  assert.equal(t("xpTotal()"), 0);
  t('playMinutes("Meditate",16)');
  assert.equal(t("xpTotal()"), 3.1);
  t(`resetTimed();const reader=()=>skillByName("Read / Learn");
    playMinutes("Read / Learn",14)`);
  assert(t('reader().xp===0 && reader().carry===0'));
  t('playMinutes("Read / Learn",1)');
  assert(t('reader().xp===0.75 && reader().carry===0'));
  t('playMinutes("Read / Learn",2)');
  assert(t('reader().xp===0.85 && reader().carry===0 && validate(state)'));
  t(`resetTimed();playMinutes("Read / Learn",17);
    Object.assign(reader(),{xp:0.5,lifetimeXp:0.5,carry:7});
    Object.assign(state.logs.at(-1),{xp:0.5,carryDelta:7});
    state=migrate(migrate(state))`);
  assert(t('reader().xp===0.85 && reader().lifetimeXp===0.85 && !reader().carry && state.logs.at(-1).xp===0.85 && validate(state)'));
  assert(t('scoreMinutes(reader(),gameDay(),17,0.5,[],0).xp===0.425'));
  assert(t('timedRewardHint(reader(),gameDay(),20)==="Earn 1 XP · 0.05 XP per minute · 15 min daily minimum"'));
  assert.equal(t("ruleStatus(reader())"), "Goal met. Missed days reset to zero.");
  t('state.gameDay="2026-12-31";render()');
  assert(t('$("tasks").innerHTML.includes("0 of 15 min today")'));
  assert.equal(t('ruleStatus(reader())'), "Read 15 min today to reset the count. 3 days missed so far. No penalty today. At 6 missed days, you lose 1 XP and 0.25 END.");
  assert.equal(t('previewDayChange("2027-01-02").changes.filter(e=>e.label.includes(reader().name)).length'), 0);
  t('state.gameDay="2027-01-02"');
  assert(t('ruleStatusHtml(reader()).includes(\'<strong class="miss-warning">If you finish today below goal, you lose 1 XP and 0.25 END.</strong>\')'));
  assert.equal(t('previewDayChange("2027-01-03").changes.filter(e=>e.label.includes(reader().name)).map(e=>e.amount).join()'), "-1,-0.25");
  t('state.gameDay="2027-01-03"');
  assert(t('ruleStatus(reader()).includes("At 12 missed days")'));
  t('playMinutes("Read / Learn",10)');
  assert(t('ruleStatus(reader()).includes("Read 5 more min today")'));
  t(`resetTimed();logDialog(reader().id);$("startTimer").onclick();
    state.timer.started-=15*60000;tick()`);
  assert(t('state.timer && !state.logs.length && $("timerGoal").textContent.includes("Timer still running")'));
  const oldConfirm = ctx.confirm;
  ctx.confirm = () => false;
  t('$("finishTimer").onclick()');
  assert(t("state.timer && !state.logs.length"));
  ctx.confirm = oldConfirm;
  t('state.timer.started-=5*60000;tick();$("finishTimer").onclick()');
  assert(t('!state.timer && state.logs.length===1 && state.logs[0].minutes===20 && reader().xp===1'));
  t('resetTimed();logDialog(reader().id)');
  assert.equal(t('Number($("minutes").value)'), 15);
  t('$("minutes").value="0";$("minutes").oninput()');
  assert(t('$("startCountdown").disabled'));
  t(`$("minutes").value="20";$("minutes").oninput();$("startCountdown").onclick();
    state=migrate(JSON.parse(localStorage.getItem(KEY)));render()`);
  assert(t('validate(state) && state.timer.targetMinutes===20 && $("timerMode").textContent==="Time left"'));
  assert(!t('validate({...state,timer:{...state.timer,targetMinutes:-1}})'));
  t("state.timer.started-=15*60000;tick()");
  assert(t('$("timerAlert").hidden && $("timerTime").textContent==="05:00"'));
  t("state.timer.started-=5*60000;tick()");
  assert(t('!$("timerAlert").hidden && $("timerGoal").hidden && $("timerTime").textContent==="20:00" && !state.logs.length'));
  t('state.timer.started-=3*60000;tick();$("finishTimer").onclick()');
  assert(t('!state.timer && state.logs[0].minutes===23 && reader().xp===1.15 && validate(state)'));
  t('resetTimed();playMinutes("Read / Learn",15);nextFreezeDay();playMinutes("Read / Learn",15)');
  assert.equal(t('skillByName("Read / Learn").xp'), 1.5);
  t(`resetTimed();state.collapse.events.push({date:"2026-12-26",lostEggs:0,lostBank:0,rollback:0});
     state.collapse.until="2026-12-29";
     playMinutes("Meditate",11);playMinutes("Clean / Organize",20);
     playMinutes("Clean / Organize",10);playMinutes("Create",720)`);
  assert.equal(t('skillByName("Meditate").xp'), 0.55);
  assert.equal(t('skillByName("Clean / Organize").xp'), 1);
  assert.equal(t('skillByName("Create").xp'), 4.5);
  assert(t('timedRewardHint(skillByName("Create"),gameDay(),10).includes("4.5 XP daily cap")'));
  assert(t("validate(state)"));
  t(`state=fresh("2026-12-25");state.officeHolidays=["2026-12-25","2026-12-29"];
    const officeTest=()=>skillByName("Office work");
    advanceDay("2026-12-31")`);
  assert(t('officeTest().lost===0 && gapDays(officeTest(),gameDay())===3 && validate(state)'));
  t('advanceDay("2027-01-04")');
  assert(t('officeTest().lost===1 && state.adjustments.some(e=>e.date==="2026-12-31" && e.label.startsWith("Office work"))'));
  t('state=fresh("2026-12-26");playMinutes("Office work",60)');
  assert(t('officeTest().xp===0.5 && officeDayOff(officeTest(),gameDay())'));
  assert(!t('validate({...state,officeHolidays:["2026-02-31"]})'));
  t('resetTimed();playMinutes("Office work",35);nextFreezeDay();playMinutes("Office work",25)');
  assert.equal(t('skillByName("Office work").xp'), 0.5);
  t('resetTimed();officeTest().minimum=60;state=migrate(state);playMinutes("Office work",179)');
  assert(t('!did(officeTest(),gameDay()) && officeTest().xp===1 && requirements(officeTest(),dayAdd(gameDay(),-1)).min===60'));
  t('playMinutes("Office work",1)');
  assert(t('did(officeTest(),gameDay()) && officeTest().xp===1.5 && validate(state)'));
  t('resetTimed();playMinutes("Study",20);nextFreezeDay();playMinutes("Study",30)');
  assert.equal(t('skillByName("Study").xp'), 1.5);
  t('addPastSession("2026-12-27",questId("Study"),10)');
  assert.equal(t('skillByName("Study").xp'), 3);
  t(
    'resetTimed();playMinutes("Meditate",10);delete state.logs[0].carryDelta;state=migrate(JSON.parse(JSON.stringify(state)));playMinutes("Meditate",1)',
  );
  assert.equal(t("xpTotal()"), 1.1);
  assert(t("validate(state)"));
  // Export all sessions in the range, with overlaps merged only for the budget.
  assert.equal(
    t('historyRanges.map(([key])=>historyStart("2027-01-15",key)).join()'),
    "2027-01-15,2027-01-09,2026-12-16,2026-11-16,2026-10-16,2026-07-16",
  );
  assert.equal(t('historyStart("2028-03-31","1")'), "2028-03-01");
  t(`state=fresh("2026-12-20");state.gameDay="2026-12-27";
    state.logs=[
      {date:gameDay(),activity:LIFE,minutes:60,started:60000,xp:0,note:"=2+2"},
      {date:"2026-12-20",activity:LIFE,minutes:25,xp:0},
      {date:"2026-12-21",activity:questId("Study"),minutes:30,xp:1.5,note:'a,"b"\\nc'},
      {date:gameDay(),activity:ENT,minutes:60,started:31*60000,xp:0},
      {date:gameDay(),activity:questId("Walking"),minutes:0,steps:4000,xp:1},
      {date:gameDay(),activity:questId("Journaling"),minutes:0,journal:true,xp:1}
    ];
    const beforeExport=JSON.stringify(state), exportWeek=historyReport("week");
    const exportDays=historyRows(exportWeek,true), exportText=historyCSV(historyRows(exportWeek,false))`);
  assert.equal(t("exportDays.length"), 8);
  assert.equal(t("exportDays[1].slice(0,8).join()"), "2026-12-21,30,930,0,0,0,30,30");
  assert.equal(t("exportDays.at(-1).slice(0,8).join()"), "2026-12-27,90,870,0,60,60,0,0");
  assert.equal(t("exportWeek.logs.length"), 5);
  assert(t("exportText").includes('"a,""b""\nc"'));
  assert(t("exportText").includes('"\'=2+2"'));
  assert(t("exportText").includes('"Steps","",4000'));
  let downloaded;
  ctx.Blob = Blob;
  ctx.URL = { createObjectURL: () => "blob:test" };
  ctx.document.createElement = () => ({
    click() {
      downloaded = this.download;
    },
    remove() {},
  });
  ctx.document.body = { appendChild() {} };
  t('$("exportHistory").onclick();$("historyRange").value="today";$("historyRange").onchange()');
  assert.match(t('$("historySummary").innerHTML'), /4 entries/);
  for (const [button, file] of [
    ["saveSessions", "sessions"],
    ["saveDaily", "daily"],
  ]) {
    t(`$("${button}").onclick()`);
    assert.equal(downloaded, `Life_Quest_${file}_2026-12-27_to_2026-12-27.csv`);
  }
  assert(t("beforeExport===JSON.stringify(state)"));
  // A daily quest must not pair today's minutes with the accumulated XP balance.
  t(
    'state=fresh("2026-12-26");logActivity(questId("Create"),60);nextFreezeDay();logActivity(questId("Create"),30)',
  );
  assert.equal(t('active().find(a=>a.name==="Create").xp'), 4.5);
  assert(t('$("tasks").innerHTML.includes("30 min today · ✓ · 1.5 XP")'));
  t('logActivity(questId("Create"),10)');
  assert(t('$("tasks").innerHTML.includes("40 min today · ✓ · 2 XP")'));
  t('selectDate("2026-12-26")');
  assert(t('$("tasks").innerHTML.includes("60 min recorded · ✓ · 3 XP")'));
  t(`selectDate(null);
    state=fresh();
    logActivity(questId("Study"),190);
    recordCareXP(gameDay(),"face","Face care",4.05);
    adjust(gameDay(),WEAR_XP_LABEL,0.25);
    adjust(gameDay(), "Entertainment exceeded allowance",-0.5);
    mode="lifetime";renderSkills()`);
  assert.equal(t('$("currentXp").textContent'), "13.3");
  assert.equal(t('$("lifetimeXp").textContent'), "13.8");
  assert.equal(t('$("lostXp").textContent'), "0.5");
  assert(t('$("xpBreakdown").textContent.includes("Skills 9.5 XP · Care 4.3 XP")'));
  assert(t('$("skillList").innerHTML.includes("3h 10m recorded")'));
  assert(t('$("skillList").innerHTML.includes("4.05 XP")'));
  assert(t('$("skillList").innerHTML.includes("0.25 XP")'));
  t(`const archivedStudy=active().find(a=>a.name==="Study");
     adjust(gameDay(),"Study · missed interval",-1,archivedStudy);
     archivedStudy.archived=true;renderSkills()`);
  assert(t('$("skillList").innerHTML.includes("Study (archived)")'));
  assert(t('$("skillList").innerHTML.includes("9.5 XP")'));
  assert.equal(t('$("currentXp").textContent'), "12.3");
  assert.equal(t('$("lifetimeXp").textContent'), "13.8");
  assert.equal(t('$("lostXp").textContent'), "1.5");
  // Fixed entertainment blocks begin only on the first confirmed claim.
  t(`closeDialog();state=fresh("2026-12-28");state.bank=120;render();
    const entPlan=()=>entertainmentPlan(state.entertainmentDays,gameDay());
    const claimEnt=hours=>{previewEntertainmentDay(hours);if($("dialog").open)$("confirmEntDay").onclick()}`);
  assert(t('!entPlan().started && !$("claimLight").disabled && !$("claimTen").disabled'));
  assert.equal(t("entSettlement().available"), 480);
  t(`const beforeFatigue=xpTotal();
    const markFatigue=value=>{$("fatigued").checked=value;$("fatigued").onchange()};
    markFatigue(true);markFatigue(true);selectDate("2026-12-27")`);
  assert(t('!$("fatigued").checked && state.fatiguedDates.length===1'));
  t('markFatigue(true);state=migrate(JSON.parse(localStorage.getItem(KEY)));render()');
  assert(t('$("fatigued").checked && !$("fatigued").disabled && state.fatiguedDates.length===2'));
  t('const markDelay=value=>{$("procrastinated").checked=value;$("procrastinated").onchange()};markDelay(true);markDelay(true)');
  assert(t('$("fatigued").checked && $("procrastinatedCount").textContent==="1 day marked all time"'));
  assert(t('["Fatigued","Procrastinated"].every(label=>$("history").innerHTML.includes(label))'));
  t('$("historyFilter").value="life";render()');
  assert(!t('$("history").innerHTML.includes("Care reflection")'));
  t('$("historyFilter").value="reflections";render()');
  assert.equal(t('$("history").innerHTML.match(/Care reflection/g).length'), 2);
  assert.equal(t('historyRows(historyReport("today"),true).at(-1).slice(-REFLECTIONS.length).slice(0,2).join()'), "Yes,");
  assert.equal(t('historyRows(historyReport("week"),false).filter(row=>row[2]==="Care reflection").length'), 3);
  t('$("historyFilter").value="all"');
  t("markFatigue(false);state=migrate(JSON.parse(localStorage.getItem(KEY)));render()");
  assert(t('!$("fatigued").checked && $("procrastinated").checked && validate(state)'));
  assert(t('!$("history").innerHTML.includes("Fatigued") && $("history").innerHTML.includes("Procrastinated")'));
  assert(!t("validate({...state,procrastinatedDates:['2026-12-29']})"));
  t("markDelay(false);selectDate(gameDay())");
  assert(t('!$("procrastinated").checked && state.procrastinatedDates.length===0'));
  assert(t('$("fatigued").checked && xpTotal()===beforeFatigue && validate(state)'));
  assert(!t("validate({...state,fatiguedDates:[gameDay(),gameDay()]})"));
  t(`selectDate("2026-12-27");
    for (const {id} of REFLECTIONS.slice(2)) {$(id).checked=true;$(id).onchange()}
    setMentalRating(0);state=migrate(JSON.parse(localStorage.getItem(KEY)));render()`);
  assert(t('validate(state) && xpTotal()===beforeFatigue && state.mentalRatings[viewDate()]===0'));
  assert(t('REFLECTIONS.slice(2).every(({id})=>$(id).checked && !$(id).disabled)'));
  assert(t('historyRows(historyReport("week"),true).at(-2).slice(2-REFLECTIONS.length).every(x=>x==="Yes")'));
  assert(!t('validate({...state,mentalRatings:{[gameDay()]:3}})'));
  t('setMentalRating(-1);selectDate(gameDay())');
  assert(t('!$("focused").checked && !Object.keys(state.mentalRatings).length'));
  t("state.bank=0;logActivity(ENT,360)");
  assert.equal(t("entSettlement().penalty"), 0);
  t("logActivity(ENT,1)");
  assert.equal(t("entSettlement().penalty"), 0.02);
  t("logActivity(ENT,114)");
  assert.equal(t("entSettlement().penalty"), 1.92);
  t("state.bank=60");
  assert.equal(t("entSettlement().penalty"), 0.92);
  t("state.bank=0;nextFreezeDay()");
  assert(t('validate(state) && penaltyHistory().some(e=>e.category==="Entertainment" && e.xp===-1.92)'));
  t('state=fresh("2026-12-28");state.bank=120;render();logActivity(ENT,475);claimEnt(8)');
  assert(t("entPlan().light===2 && entPlan().canClaimTen && validate(state)"));
  assert(t("entSettlement().penalty===0 && entSettlement().available===480"));
  t("nextFreezeDay()");
  assert(t('state.bank===120 && !$("claimTen").disabled && !$("claimLight").disabled'));
  t('state=fresh("2026-12-28");state.bank=120;render();$("claimTen").onclick();$("cancelEntDay").onclick()');
  assert(!t("entPlan().started"));
  t("logActivity(ENT,660);claimEnt(10);claimEnt(8);claimEnt(10)");
  assert.equal(t("state.entertainmentDays.length"), 1);
  assert(t('$("claimTen").disabled && $("claimLight").disabled && entPlan().light===3'));
  assert.equal(t("entPlan().next"), "2027-01-07");
  assert.equal(t("entSettlement().penalty"), 1);
  assert.equal(t("snapshotData().ent.available"), 600);
  t("claimEnt(0)");
  assert(t("!entPlan().started && entSettlement().penalty===3"));
  t("claimEnt(10);state=migrate(JSON.parse(localStorage.getItem(KEY)));nextFreezeDay()");
  assert(
    t('state.bank===120 && validate(state) && !$("claimLight").disabled && $("claimTen").disabled'),
  );
  assert(
    t(
      'state.adjustments.filter(e=>e.label==="Entertainment exceeded allowance" && e.xp===-1).length===1',
    ),
  );
  assert(t('penaltyHistory().some(row=>row.reason.includes("10h allowance"))'));
  t("claimEnt(8);logActivity(ENT,539)");
  assert(t("entSettlement().bank===120 && entSettlement().penalty===0.98"));
  t("state.allowance=240");
  assert.equal(t("entSettlement().penalty"), 1.97);
  t("state.allowance=360;logActivity(ENT,1)");
  assert.equal(t("entSettlement().penalty"), 1);
  t("state.allowance=240");
  assert.equal(t("entSettlement().penalty"), 2);
  t("state.allowance=360;nextFreezeDay();claimEnt(8);nextFreezeDay()");
  assert(t("state.bank===120 && entPlan().light===1"));
  t('state.gameDay="2027-01-06";render()');
  assert(!t("entPlan().canClaimTen"));
  t('state.gameDay="2027-01-07";render()');
  assert(t("entPlan().light===3 && entPlan().canClaimTen"));
  t('claimEnt(8);state.gameDay="2027-01-09";claimEnt(10)');
  assert(t('entPlan().next==="2027-01-17" && entPlan().light===2'));
  t('state.gameDay="2027-01-17";render()');
  assert(t("entPlan().light===4 && entPlan().canClaimTen && validate(state)"));
  t('state.gameDay="2027-01-27";render()');
  assert(t("entPlan().light===6 && entPlan().canClaimTen"));
  t('selectDate("2026-12-28");claimEnt(10)');
  assert(t('$("entDays").hidden && entPlan().canClaimTen'));
  t("selectDate(gameDay())");
  assert(!t("validate({...state,entertainmentDays:[{date:gameDay(),hours:9}]})"));
  assert(
    !t(
      'validate({...state,entertainmentDays:[...state.entertainmentDays,{date:"2027-01-10",hours:10}]})',
    ),
  );
  assert(
    !t(
      'validate({...state,entertainmentDays:[...state.entertainmentDays,{date:"2027-02-01",hours:10}]})',
    ),
  );
  t('state=fresh("2026-12-28");claimEnt(10);for(let i=0;i<4;i++){nextFreezeDay();claimEnt(8)}');
  assert(
    t('state.entertainmentDays.length===4 && entPlan().light===0 && $("claimLight").disabled'),
  );
  t('mode="current";freezeGame(6)');
  assert.equal(t("eggs()"), 6);
  assert.equal(t("freezeBalance().task"), 0);
  t('redeem(state.rewards[0].id);$("confirmRedeem").onclick()');
  assert.equal(t("eggs()"), 1);
  assert(t('buyFreeze("task")'));
  assert(!t('buyFreeze("day")'));
  assert.equal(t("freezeBalance().task"), 3);
  assert(t('freezeQuest("Study")'));
  assert(!t('freezeQuest("Study")'));
  assert(!t('changeFreeze("2026-12-26","day")'));
  assert(t('changeFreeze(gameDay(),"quest:"+questId("Study"),true)'));
  assert.equal(t("freezeBalance().task"), 3);
  assert(!t('changeFreeze(gameDay(),"quest:"+questId("Study"),true)'));
  assert(!t('validate({...state,freezes:{[gameDay()]:["day"]}})'));
  assert(!t('validate({...state,freezes:{[gameDay()]:["care:bath","care:bath"]}})'));
  assert(!t('validate({...state,freezes:{"2026-12-26":["care:bath"]}})'));
  t(
    'freezeGame(3);buyFreeze("day");buyFreeze("task");state.bank=135;state.collapse.peak=xpTotal()+20;changeFreeze(gameDay(),"day")',
  );
  assert(!t('freezeQuest("Study")'));
  t(
    'logActivity(ENT,900);setCare("wear",0);setCare("mirror",0);setCare("bath",true);logActivity(questId("Study"),30)',
  );
  assert.equal(t("entSettlement().penalty"), 0);
  assert.equal(t("wearXP(carePoints(gameDay()))"), 0);
  assert(t('changeFreeze(gameDay(),"day",true)'));
  assert.equal(t("wearXP(carePoints(gameDay()))"), -0.5);
  assert(t("entSettlement().penalty>0"));
  assert(t('changeFreeze(gameDay(),"day")'));
  t("state=migrate(JSON.parse(localStorage.getItem(KEY)));nextFreezeDay()");
  assert.equal(t("state.adjustments.filter(x=>x.xp<0).length"), 0);
  assert.equal(t("state.attrChanges.filter(x=>x.points<0).length"), 0);
  assert.equal(t("state.attrScores.CHA"), 0.01);
  assert.equal(t("state.qualDays.INT"), 1);
  assert.equal(t("xpTotal()"), t("threshold(3)+1.7"));
  assert.equal(t("state.bank"), 135);
  assert.equal(t("state.collapse.events.length"), 0);
  assert(!t('changeFreeze("2026-12-27","day",true)'));
  t("nextFreezeDay()");
  assert.equal(t("state.collapse.events.length"), 1);
  assert.equal(t("eggs()"), 0);
  assert.equal(t("freezeBalance().task"), 3);
  assert(t("validate(state)"));
  // A task freeze protects only that commitment, including its streak.
  t(
    'freezeGame();buyFreeze("task");freezeQuest("Walking");changeFreeze(gameDay(),"care:wear");setCare("wear",0);nextFreezeDay()',
  );
  assert.equal(t('active().find(a=>a.name==="Walking").lost'), 0);
  assert.equal(t("state.attrScores.CHA"), 0);
  assert.equal(t("freezeBalance().task"), 1);
  assert(t('freezeQuest("Study")'));
  assert(!t('freezeQuest("Journaling")'));
  t("nextFreezeDay()");
  assert.equal(t('active().find(a=>a.name==="Study").lost'), 0);
  assert.equal(t('active().find(a=>a.name==="Walking").lost'), 1);
  t("nextFreezeDay()");
  assert.equal(t('active().find(a=>a.name==="Study").lost'), 0.5);
  assert(t("validate(state)"));
  t(
    'freezeGame();buyFreeze("task");buyFreeze("day");const freezeWalk=()=>active().find(a=>a.schedule==="walking");logSteps(freezeWalk(),4000);nextFreezeDay();freezeQuest("Walking");nextFreezeDay();changeFreeze(gameDay(),"day");nextFreezeDay()',
  );
  assert.equal(t("walkingProgress(freezeWalk(),gameDay()).consecutive"), 1);
  assert.equal(t("adjacentDays(gameDay(),-1,freezeWalk().id)"), 1);
  assert.equal(t("adjacentDays(gameDay(),-1)"), 0);
  assert.equal(t('careGap(gameDay(),"bath")'), 3);
  t("logSteps(freezeWalk(),4000);nextFreezeDay()");
  assert.equal(t("walkingProgress(freezeWalk(),gameDay()).consecutive"), 2);
  assert.equal(t("adjacentDays(gameDay(),-1,freezeWalk().id)"), 2);
  // A frozen date bridges the days on both sides but doesn't count as a completion.
  t(`freezeGame();buyFreeze("day");
    const frozenJournal=()=>setJournal(questId("Journaling"),gameDay(),true,()=>true);
    for(let i=0;i<11;i++){
      if(i===5)changeFreeze(gameDay(),"day");
      else frozenJournal();
      closeDay(gameDay(),true);
      state.gameDay=dayAdd(gameDay(),1);
    }`);
  assert.equal(t("state.attrScores.WIL"), 1.5);
  assert.equal(t("state.qualDays.WIS"), 10);
  assert(t('setJournal(questId("Journaling"),"2027-01-01",true)'));
  assert.equal(t("state.attrScores.WIL"), 1.5);
  assert.equal(t("state.qualDays.WIS"), 11);
  assert(t("validate(state)"));
  t(`freezeGame();buyFreeze("task");logActivity(questId("Exercise"),10);nextFreezeDay();
    freezeQuest("Exercise");advanceDay("2027-01-03")`);
  assert.equal(t("state.exercise.penalties.length"), 0);
  t("nextFreezeDay()");
  assert.equal(t("state.exercise.penalties.length"), 1);
  t(
    `freezeGame();buyFreeze("day");nextFreezeDay();changeFreeze(gameDay(),"day");advanceDay("2026-12-31")`,
  );
  assert.equal(t("active().find(a=>a.name==='Journaling').lost"), 0);
  t("nextFreezeDay()");
  assert.equal(t("active().find(a=>a.name==='Journaling').lost"), 1);
  t(
    "freezeGame(1);const originalWrite=localStorage.setItem;localStorage.setItem=()=>{throw Error()}",
  );
  assert(!t('buyFreeze("task")'));
  assert.equal(t("eggs()"), 1);
  assert.equal(t("freezeBalance().task"), 0);
  t(
    'localStorage.setItem=originalWrite;save();$("buyTasks").onclick();$("manageFreeze").onclick();$("freezeTarget").value="quest:"+questId("Study");$("applyTask").onclick()',
  );
  assert(t('$("freezeStatus").textContent.includes("Study")'));
  assert(t('$("dialogBody").innerHTML.includes("Undo")'));
  t("closeDialog()");
  t('state=fresh("2026-12-20");render();const journal=()=>active().find(a=>a.name==="Journaling")');
  assert(t('$("tasks").innerHTML.includes("data-journal")'));
  assert(t("setJournal(journal().id,gameDay(),true)"));
  assert(!t("setJournal(journal().id,gameDay(),true)"));
  assert.equal(t("timeBudget(gameDay()).used"), 0);
  assert.equal(t("xpTotal()"), 1);
  assert(t("did(journal(),gameDay()) && journeyProgress().logged.has(gameDay())"));
  assert.equal(t("attributeProjection(gameDay()).WIL"), 0);
  assert(!t("validate({...state,logs:[...state.logs,...state.logs]})"));
  assert(t("setJournal(journal().id,gameDay(),false)"));
  assert.equal(t("xpTotal()"), 0);
  t(
    "logActivity(journal().id,60);logActivity(journal().id,10);state=migrate(JSON.parse(localStorage.getItem(KEY)))",
  );
  assert.equal(t("journal().xp"), 1);
  assert.equal(t("timeBudget(gameDay()).used"), 70);
  assert(t("editTime(state.logs.at(-1).id,5)"));
  assert.equal(t("timeBudget(gameDay()).used"), 65);
  assert.equal(t("snapshotData().earned"), 1);
  t('advanceDay("2026-12-21")');
  assert.equal(t("state.qualDays.WIS"), 1);
  assert.equal(t("state.journey.willDays"), 0);
  assert(!t('setJournal(journal().id,"2026-12-20",true)'));
  t(
    'setJournal(journal().id,gameDay(),true);state.timer={activity:journal().id,started:Date.now()-60001};$("finishTimer").onclick()',
  );
  assert.equal(t("journal().xp"), 2);
  assert.equal(t("timeBudget(gameDay()).used"), 1);
  t(
    'state=fresh("2026-12-20");state.gameDay="2026-12-22";const journalRows=pastDayFields("2026-12-21").rows.filter(r=>r.id===journal().id)',
  );
  assert.equal(
    t('savePastDay("2026-12-21",journalRows.map(r=>({...r,value:r.kind==="time"?60:1})))'),
    "",
  );
  assert.equal(t("journal().xp"), 1);
  assert.equal(t('timeBudget("2026-12-21").used'), 60);
  assert.equal(t("state.journey.willDays"), 0);
  t('addPastSession("2026-12-20",journal().id,10)');
  assert.equal(t("state.journey.willDays"), 0);
  t('addPastSession("2026-12-20",journal().id,5);addPastSession("2026-12-20",journal().id,20)');
  assert.equal(t("state.journey.willDays"), 0);
  assert.equal(t("state.qualDays.WIS"), 2);
  assert.equal(t("journal().xp"), 2);
  assert.equal(
    t('previewDayDeletion("2026-12-21").draft.activities.find(a=>a.id===journal().id).xp'),
    1,
  );
  t(
    'state=fresh("2026-12-20");journal().schedule="fixed";journal().stretch=15;logActivity(journal().id,25);logActivity(journal().id,10);state=migrate(JSON.parse(localStorage.getItem(KEY)))',
  );
  assert(t("validate(state)"));
  assert(!t("setJournal(journal().id,gameDay(),true)"));
  t("logActivity(journal().id,30)");
  assert.equal(t("journal().xp"), 3);
  assert.equal(t("attributeProjection(gameDay()).WIL"), 0);
  assert.equal(t("journal().carry"), 5);
  assert.equal(t("timeBudget(gameDay()).used"), 65);
  t('state=fresh("2026-12-20");advanceDay("2026-12-24")');
  assert.equal(t("journal().lost"), 1);
  t(
    'state=fresh("2026-12-26");state.collapse.events.push({date:"2026-12-25",lostBank:0,lostEggs:0,rollback:0});state.collapse.until="2026-12-28";logActivity(journal().id,10);logActivity(journal().id,5)',
  );
  assert.equal(t("journal().xp"), 0.5);
  assert.equal(t("attributeProjection(gameDay()).WIL"), 0);
  assert(t("validate(state)"));
  // Overall and individual streaks pay independently, once per full block.
  t(`function streakFixture(plan) {
    state=fresh("2026-12-01");
    for(const choice of plan) {
      const d=gameDay();
      if(choice==="J" || choice==="B") setJournal(journal().id,d,true,()=>true);
      if(choice==="S" || choice==="B") logActivity(active().find(a=>a.schedule==="study").id,30);
      closeDay(d,true);
      state.gameDay=dayAdd(d,1);
    }
  }`);
  t('streakFixture("JSJSJSJSJS")');
  assert.equal(t("state.attrScores.WIL"), 0.5);
  t('streakFixture("BBBBBBBBBB")');
  assert.equal(t("state.attrScores.WIL"), 2.5);
  assert(t('continuityLabel().startsWith("0/10")'));
  assert(t('continuityLabel(journal()).startsWith("0/10")'));
  t(
    'streakFixture("JSJSJSJSJS");for(let i=2;i<=10;i+=2)setJournal(journal().id,dayAdd("2026-12-01",i-1),true)',
  );
  assert.equal(t("state.attrScores.WIL"), 1.5);
  assert.equal(t('state.attrChanges.filter(x=>x.attr==="WIL").length'), 2);
  t('streakFixture("JJJJJJJJJ");setJournal(journal().id,gameDay(),true)');
  assert.equal(t("attributeProjection(gameDay()).WIL"), 1.5);
  assert.equal(t("state.attrScores.WIL"), 0);
  t("setJournal(journal().id,gameDay(),false)");
  assert.equal(t("attributeProjection(gameDay()).WIL"), 0);
  t('streakFixture("JJJJJ-JJJJ")');
  assert.equal(t("state.attrScores.WIL"), 0);
  assert(t('setJournal(journal().id,"2026-12-06",true)'));
  assert.equal(t("state.attrScores.WIL"), 1.5);
  assert(t('addPastSession("2026-12-06",journal().id,60)'));
  assert.equal(t("state.attrScores.WIL"), 1.5);
  assert(t("validate(migrate(JSON.parse(localStorage.getItem(KEY))))"));
  t('streakFixture("JJJJJJJJJJ-JJJJJJJJJJ");setJournal(journal().id,"2026-12-11",true)');
  assert.equal(t("state.attrScores.WIL"), 3);
  assert(t("validate(state)"));
  t(
    'state=fresh("2026-12-20");state.journey.willDays=19;delete state.journey.continuity;state.attrScores.WIL=1;state=migrate(state);setJournal(journal().id,"2026-12-19",true);setJournal(journal().id,gameDay(),true)',
  );
  assert.equal(t("attributeProjection(gameDay()).WIL"), 1.5);
  assert.equal(t("state.attrScores.WIL"), 1);
  assert(
    !t(
      'validate({...state,journey:{...state.journey,continuity:{start:gameDay(),days:{[gameDay()]:["bad"]}}}})',
    ),
  );
  // Monday through Sunday. Qualifying days separate misses without resetting them.
  t(
    'state=fresh("2026-12-21");const study=()=>active().find(a=>a.schedule==="study");const studyCharges=()=>state.adjustments.filter(e=>e.label.startsWith("Study ·"))',
  );
  for (const [i, minutes] of [30, 0, 30, 10, 30, 0, 0].entries()) {
    if (minutes) t(`logActivity(study().id,${minutes})`);
    if (i === 3) {
      assert(t('ruleStatus(study()).includes("−0.5 XP, −0.1 END")'));
      assert.equal(t("studyCharges().length"), 0);
    }
    t("advanceDay(dayAdd(gameDay(),1));state=migrate(JSON.parse(localStorage.getItem(KEY)))");
    assert(t("validate(state)"));
  }
  assert.equal(t("studyCharges().map(e=>e.date).join()"), "2026-12-24,2026-12-26,2026-12-27");
  assert.equal(t("study().lost"), 4);
  assert.equal(
    t(
      'state.attrChanges.filter(e=>e.label.startsWith("Study ·") && e.attr==="END").reduce((n,e)=>n+e.points,0)',
    ),
    -0.9,
  );
  assert.equal(t("recentMisses(study(),gameDay()).length"), 4);
  assert.equal(t("active().filter(usesRollingMisses).length"), 5);
  assert(!t("advanceDay(gameDay())"));
  assert.equal(t("studyCharges().length"), 3);
  // The seventh date counts, the eighth does not.
  for (const distance of [6, 7]) {
    t('state=fresh("2026-12-21");advanceDay("2026-12-22")');
    for (let i = 1; i < distance; i++)
      t("logActivity(study().id,30);advanceDay(dayAdd(gameDay(),1))");
    t("advanceDay(dayAdd(gameDay(),1))");
    assert.equal(t("studyCharges().length"), distance === 6 ? 1 : 0);
  }
  // A late qualifying entry clears a pending miss before the next close.
  t(
    'state=fresh("2026-12-21");advanceDay("2026-12-22");addPastSession("2026-12-21",study().id,30);advanceDay("2026-12-23")',
  );
  assert.equal(t("studyCharges().length"), 0);
  t('advanceDay("2026-12-26")');
  assert.equal(t("studyCharges().length"), 3);
  t(
    'state=fresh("2026-12-21");state.gameDay="2026-12-23";adjust("2026-12-22","Study · missed 2-day interval",-1,study());advanceDay("2026-12-24")',
  );
  assert.equal(t("studyCharges().length"), 1);
  assert.equal(t("study().missedDates.join()"), "2026-12-23");
  t(
    'state=fresh("2026-12-21");const custom={...study(),id:"custom",name:"Practice",schedule:"fixed",minimum:15,starts:"2026-12-22"};state.activities.push(custom);advanceDay("2026-12-23")',
  );
  assert.equal(t("custom.lost"), 0);
  t(
    'logActivity(custom.id,15);advanceDay("2026-12-24");logActivity(custom.id,14);advanceDay("2026-12-25")',
  );
  assert.equal(t("custom.lost"), 0.5);
  assert.equal(t("custom.missedDates.join()"), "2026-12-22,2026-12-24");
  // Skipping a week escalates per quest. Day eight drops day one from the window.
  t('state=fresh("2026-12-21");advanceDay("2026-12-28")');
  for (const name of ["Study", "Meditate", "Clean / Organize"]) {
    assert.equal(t(`skillByName("${name}").lost`), 22);
    assert.equal(
      t(`state.adjustments.filter(e=>e.label.startsWith("${name} ·")).map(e=>e.xp).join()`),
      "-0.5,-1.5,-2,-4,-6,-8",
    );
    assert.equal(
      t(
        `state.attrChanges.filter(e=>e.attr==="END" && e.label.startsWith("${name} ·")).map(e=>e.points).join()`,
      ),
      "-0.1,-0.4,-0.4,-0.4,-0.4,-0.4",
    );
  }
  assert(t('ruleStatus(study()).includes("−8 XP")'));
  assert(t("validate(state)"));
  t("nextFreezeDay()");
  assert.equal(t("study().lost"), 30);
  assert.equal(t("study().missedDates.length"), 7);
  assert.equal(t('penaltyHistory().find(row=>row.category==="Study").attribute.points'), -0.4);
  // A miss expires even after a mild charge. The next miss is mild again.
  t('state=fresh("2026-12-21");advanceDay("2026-12-23")');
  for (let i = 0; i < 5; i++) t("logActivity(study().id,30);nextFreezeDay()");
  assert.equal(t("recentMisses(study(),gameDay()).join()"), "2026-12-22");
  t("nextFreezeDay()");
  assert.equal(t("studyCharges().map(e=>e.xp).join()"), "-0.5,-0.5");
  // Existing saves can have one unused miss, including one from before the update.
  t(`state=fresh("2026-12-26");state.gameDay="2026-12-27";
    study().unpairedMiss="2026-12-26";
    state=migrate(JSON.parse(JSON.stringify(state)));
    logActivity(study().id,30);nextFreezeDay()`);
  assert.equal(t("recentMisses(study(),gameDay()).join()"), "2026-12-26");
  assert(t('ruleStatus(study()).includes("1 miss in 7 days · Clears in 5 days")'));
  assert.equal(t('missCountdown(["2026-12-22","2026-12-26"])'), "One clears tomorrow");
  assert(t('ruleStatusHtml(study()).includes("miss-warning")'));
  assert.equal(t("studyCharges().length"), 0);
  assert(t("validate(state)"));
  t("nextFreezeDay()");
  assert.equal(t("studyCharges().length"), 1);
  assert(t('addPastSession("2026-12-26",study().id,30)'));
  assert.equal(t("recentMisses(study(),gameDay()).join()"), "2026-12-28");
  assert.equal(t("studyCharges().length"), 1);
  assert(t("validate(state)"));
  for (const invalid of [["2026-12-28", "2026-12-28"], ["2026-12-29"], ["bad"]]) {
    assert(
      !t(
        `validate({...state,activities:state.activities.map(a=>({...a,missedDates:${JSON.stringify(invalid)}}))})`,
      ),
    );
  }
  t('state=fresh("2026-12-20");logDialog(ENT)');
  assert(t('$("timeChoices").innerHTML.includes(">60 min</button>")'));
  assert(!t('$("timeChoices").innerHTML.includes(" hr")'));
  t('$("minutesUnit").value="hr";$("minutesUnit").onchange()');
  assert.equal(t('$("minutes").value'), "");
  assert(t('$("timeChoices").innerHTML.includes(">4 hr</button>")'));
  assert(!t('$("timeChoices").innerHTML.includes(" min")'));
  t('$("timeChoices").onclick({target:{dataset:{duration:"4"}}})');
  assert.equal(t('Number($("minutes").value)'), 4);
  assert.equal(t('$("minutesUnit").value'), "hr");
  t('$("logForm").onsubmit({preventDefault(){}})');
  assert.equal(t("entSettlement().used"), 240);
  assert.equal(t("timeBudget(gameDay()).remaining"), 720);
  assert.equal(t("xpTotal()"), 0);
  t(
    'timeDialog(state.logs[0].id);$("editMinutesUnit").value="hr";$("editMinutesUnit").onchange();$("editMinutes").value="1.5";$("editTimeForm").onsubmit({preventDefault(){}})',
  );
  assert.equal(t("entSettlement().used"), 90);
  assert(t('$("fillLife").textContent.includes("14h 30m")'));
  t('$("fillLife").onclick();$("fillLife").onclick()');
  assert(t('$("lifeDetails").open && $("fillLife").disabled'));
  assert.equal(t("state.logs.length"), 2);
  assert.equal(t("timeFor(LIFE,gameDay())"), 870);
  assert.equal(t("timeBudget(gameDay()).remaining"), 0);
  assert.equal(t("entSettlement().used"), 90);
  assert.equal(t("xpTotal()"), 0);
  t(
    'timeDialog(state.logs.at(-1).id);$("editLifeNote").value="Lunch <&> errands";$("editTimeForm").onsubmit({preventDefault(){}})',
  );
  assert(t('$("lifeSessions").innerHTML.includes("Lunch &lt;&amp;&gt; errands")'));
  t("state=migrate(JSON.parse(localStorage.getItem(KEY)));timeDialog(state.logs.at(-1).id)");
  assert.equal(t('$("editLifeNote").value'), "Lunch <&> errands");
  t(
    '$("editLifeNote").value="";$("editMinutes").value="850";$("editTimeForm").onsubmit({preventDefault(){}})',
  );
  assert.equal(t("state.logs.at(-1).note"), "");
  assert.equal(t("timeBudget(gameDay()).remaining"), 20);
  assert(!t('$("fillLife").disabled'));
  t(
    'logDialog(LIFE);$("minutes").value="17";$("minutesUnit").value="hr";$("minutesUnit").onchange()',
  );
  assert.equal(t('$("minutes").value'), "");
  t('$("minutesUnit").value="min";$("minutesUnit").onchange()');
  assert.equal(t('durationMinutes("minutes")'), 17);
  assert(!t('$("timeChoices").innerHTML.includes(" hr")'));
  t('$("minutesUnit").value="hr";$("minutesUnit").onchange()');
  t('$("minutes").value="2.25";$("minutesUnit").value="min";$("minutesUnit").onchange()');
  assert.equal(t('Number($("minutes").value)'), 135);
  t(
    'logDialog(active().find(a=>a.schedule==="study").id);$("minutesUnit").value="hr";$("minutesUnit").onchange();$("minutes").value="1.5";$("minutes").oninput()',
  );
  assert(t('$("xpHint").textContent.includes("Earn 4.5 XP")'));
  t(
    'const hourRow={key:"example",kind:"time",id:LIFE,saved:90};bindDuration("example",90,{saved:90});$("exampleUnit").value="hr";$("exampleUnit").onchange()',
  );
  assert.equal(t("pastChanges([hourRow]).length"), 0);
  t('$("example").value="4"');
  assert.equal(t("pastChanges([hourRow])[0].value"), 150);
  t('state=fresh("2026-12-20");render()');
  assert.equal(t("timeBudget(gameDay()).remaining"), 960);
  t("state.timer={activity:LIFE,started:Date.now()-60001}");
  assert(t("validate(state)"));
  t('$("finishTimer").onclick()');
  assert.equal(t("timeFor(LIFE,gameDay())"), 1);
  assert(t("editTime(state.logs[0].id,0)"));
  assert(t('logActivity(LIFE,60,"",60000)'));
  assert(t('logActivity(ENT,60,"",31*60000)'));
  assert.equal(t("timeBudget(gameDay()).used"), 90);
  assert.equal(t("timeFor(ENT,gameDay())"), 60);
  assert.equal(t("minutesFor()"), 0);
  assert.equal(t("xpTotal()"), 0);
  assert(t("editTime(state.logs[0].id,15)"));
  assert.equal(t("timeBudget(gameDay()).used"), 75);
  t('const studyId=active().find(a=>a.schedule==="study").id;logActivity(studyId,30)');
  assert.equal(t("timeBudget(gameDay()).used"), 105);
  assert(t("editTime(state.logs.at(-1).id,15)"));
  assert.equal(t("xpTotal()"), 0);
  assert.equal(t("timeBudget(gameDay()).used"), 90);
  assert(t("editTime(state.logs.at(-1).id,0)"));
  assert.equal(t("xpTotal()"), 0);
  t(
    'logActivity(LIFE,900);setCare("bath",true);logSteps(active().find(a=>a.schedule==="walking"),4000)',
  );
  assert.equal(t("timeBudget(gameDay()).excess"), 15);
  assert(t('$("fillLife").disabled'));
  assert(t('snapshotText().includes("15m over budget")'));
  assert(t('addPastSession("2026-12-19",LIFE,80)'));
  assert.equal(t('timeBudget("2026-12-19").used'), 80);
  assert(t('$("lifeTime").textContent.includes("Life sessions (2)")'));
  assert.equal(t('$("lifeSessions").innerHTML.match(/data-editminutes/g).length'), 2);
  assert(!t('$("lifeSessions").innerHTML.includes("Entertainment")'));
  t('$("historyFilter").value="life";$("historyFilter").onchange()');
  assert.equal(t('$("history").innerHTML.match(/data-editminutes/g).length'), 3);
  assert(!t('$("history").innerHTML.includes("Entertainment")'));
  assert.equal(t("timeBudget(gameDay()).used"), 975);
  assert(t('snapshotText().includes("0h unaccounted")'));
  t('selectDate("2026-12-19")');
  assert(t('$("lifeSessions").innerHTML.includes("80 min")'));
  assert(t('$("budgetRemaining").textContent.includes("14h 40m")'));
  assert(t("editTime(state.logs.at(-1).id,30)"));
  assert.equal(t("timeBudget(viewDate()).used"), 30);
  assert(t('$("lifeSessions").innerHTML.includes("30 min")'));
  t('$("fillLife").onclick()');
  assert.equal(t("timeFor(LIFE,viewDate())"), 960);
  assert.equal(t("timeBudget(gameDay()).used"), 975);
  assert.equal(t("state.logs.at(-1).minutes"), 930);
  t('$("historyFilter").value="all";$("historyFilter").onchange()');
  t("selectDate(gameDay())");
  assert(t("validate(migrate(JSON.parse(localStorage.getItem(KEY))))"));
  t('state=fresh(dayAdd(day(),-3));render();$("newDay").onclick()');
  assert.equal(t("state.adjustments.length"), 0);
  assert(t('logActivity(active().find(a=>a.schedule==="study").id,30)'));
  t('const untouchedDay=JSON.stringify(state);$("advanceOne").onclick()');
  assert(t('$("dialogBody").innerHTML.includes("15h 30m unaccounted")'));
  t('$("keepDay").onclick()');
  assert(t("JSON.stringify(state)===untouchedDay"));
  t('$("newDay").onclick();$("advanceOne").onclick();$("closeGameDay").onclick()');
  assert.equal(t("gameDay()"), t("dayAdd(day(),-2)"));
  assert.equal(t("timeBudget(gameDay()).remaining"), 960);
  assert(!t("editTime(state.logs[0].id,0)"));
  t('$("newDay").onclick();$("advanceAll").onclick()');
  t('const projectedClose=previewDayChange(day());$("closeGameDay").onclick()');
  assert.equal(t("projectedClose.total"),t("xpTotal()"));
  assert.equal(t("projectedClose.bank"),t("state.bank"));
  assert.equal(t("gameDay()"), t("day()"));
  t('state=fresh("2026-12-20");advanceDay("2026-12-29")');
  assert(t("penaltyHistory().length>10"));
  assert(t('penaltyHistory().some(x=>x.category==="Walking" && x.attribute.attr==="STR")'));
  assert.equal(t('$("penalties").innerHTML.match(/class="history"/g).length'), 10);
  t('$("nextPenalty").onclick()');
  assert.equal(t("penaltyPage"), 1);
  t('$("penaltySize").value="50";$("penaltySize").onchange()');
  assert.equal(t("penaltyPage"), 0);
  // A reversal stays visible. Rendering history must never post another score.
  const beforeHistory = t("xpTotal()");
  t("state.adjustments.filter(e=>e.xp<0).at(-1).reversed=true;renderPenalties();renderPenalties()");
  assert.equal(t('$("penalties").innerHTML.match(/>Reversed</g).length'), 1);
  assert.equal(t("xpTotal()"), beforeHistory);
  assert(t('penaltyHistory().some(row=>row.xp===0 && row.attribute.attr==="CHA")'));
  t(
    'state=fresh("2026-12-20"); state.gameDay="2026-12-23";selectDate("2026-12-21");setTab("care")',
  );
  assert.equal(t('$("careDate").textContent'), "2026-12-21");
  t('changeBrushCount(1);changeCareCount("face_wash",1);setCare("wear",0);setTab("today")');
  t('const beforeCareHistory=JSON.stringify(state);$("historyFilter").value="care";render()');
  assert(t('$("history").innerHTML.includes("Under 8 hours") && $("history").innerHTML.includes("Brushing")'));
  assert(t('historyRows(historyReport("week"),false).some(r=>r[1]==="Invisalign" && r[7]==="Under 8 hours" && r[5]==="")'));
  assert(t('JSON.stringify(state)===beforeCareHistory'));
  t('$("historyFilter").value="all";render()');
  assert(t('$("history").innerHTML.includes("Invisalign") && $("history").innerHTML.includes("Face care")'));
  assert.equal(t('brushCount("2026-12-21")'), 1);
  assert.equal(t("brushCount(gameDay())"), 0);
  assert.equal(t('careRecord("2026-12-21").wear'), 0);
  assert.equal(t('careItemCount("2026-12-21",state.careItems.find(x=>x.id==="face_wash"))'), 1);
  assert.equal(t("gameDay()"), "2026-12-23");
  t('$("backToday").onclick()');
  assert.equal(t("viewDate()"), "2026-12-23");
  t('state=fresh("2026-12-20");state.gameDay="2026-12-22";save()');
  const batchDate = "2026-12-21";
  const batchRows = t('pastDayFields("2026-12-21").rows');
  const batch = [
    { ...batchRows.find((row) => row.label === "Study"), value: 30, note: "Catch up" },
    { ...batchRows.find((row) => row.kind === "steps"), value: 4000 },
    ...["bath", "brush", "face_wash", "wear"].map((id) => ({
      ...batchRows.find((row) => row.id === id),
      value: 1,
    })),
  ];
  const submit = (entries) => t(`savePastDay("${batchDate}",${JSON.stringify(entries)})`);
  const prior = t("JSON.stringify(state)");
  assert(submit([...batch, batch.at(-1)]));
  assert.equal(t("JSON.stringify(state)"), prior);
  assert.equal(t("localStorage.getItem(KEY)"), prior);
  assert.equal(submit(batch), "");
  assert.equal(t("localStorage.getItem(KEY)"), t("JSON.stringify(state)"));
  assert.equal(t('pastDayFields("2026-12-21").rows.find(row=>row.label==="Study").saved'), 30);
  assert.equal(t('brushCount("2026-12-21")'), 1);
  assert.equal(t("state.logs.length"), 2);
  assert.equal(t("gameDay()"), "2026-12-22");
  assert(t("validate(state)"));
  // Backfilled sessions and Care can be removed without replaying settled penalties.
  t('selectDate("2026-12-21");$("deleteDay").onclick()');
  assert(t('$("dialogBody").innerHTML.includes("4,000 steps")'));
  const beforeDelete = t("JSON.stringify(state)");
  t('$("cancelDeletion").onclick()');
  assert.equal(t("JSON.stringify(state)"), beforeDelete);
  assert.equal(t("localStorage.getItem(KEY)"), beforeDelete);
  const protectedState =
    "JSON.stringify([state.bank,state.collapse,state.highest,state.redemptions,state.qualDays,state.journey])";
  const kept = t(protectedState);
  t('$("deleteDay").onclick();$("confirmDeletion").onclick()');
  assert.equal(t("hasDayEntries(viewDate())"), false);
  assert.equal(t("xpTotal()"), -0.25);
  assert.equal(t("state.attrScores.CHA"), -0.1);
  assert.equal(
    t('penaltyHistory().find(p=>p.category==="Invisalign").reason'),
    "8 to under 15 hours",
  );
  assert.equal(t(protectedState), kept);
  assert.equal(t("previewDayDeletion(viewDate())"), null);
  assert.equal(t("previewDayDeletion(gameDay())"), null);
  assert(t("validate(migrate(JSON.parse(localStorage.getItem(KEY))))"));
  assert.equal(submit(batch), "");
  assert.equal(t(protectedState), kept);
  assert.equal(t("xpTotal()"), 2.75);
  assert.equal(t("state.attrScores.CHA"), 0.15);
  t(
    'selectDate(gameDay());state=fresh("2026-12-24");logActivity(active().find(a=>a.schedule==="study").id,35);setCare("wear",3);setCare("bath",true);advanceDay("2026-12-25");logActivity(LIFE,40);selectDate("2026-12-24");$("deleteDay").onclick()',
  );
  const savedDay = t("JSON.stringify(state)");
  t(
    'const writeStorage=localStorage.setItem;localStorage.setItem=()=>{throw Error()};$("confirmDeletion").onclick();localStorage.setItem=writeStorage',
  );
  assert.equal(t("JSON.stringify(state)"), savedDay);
  t('$("deleteDay").onclick();$("confirmDeletion").onclick()');
  assert.equal(t("timeBudget(gameDay()).used"), 40);
  assert.equal(t("xpTotal()"), -1);
  assert.equal(t('active().find(a=>a.schedule==="study").carry'), 0);
  assert(t("validate(state)"));
  t("selectDate(gameDay())");
  t('state=fresh("2026-12-26");setCare("wear",0);setCare("bath",true)');
  assert.equal(t('$("careScore").textContent'), "-0.15");
  assert.equal(t("xpTotal()"), 0.2);
  t("changeBrushCount(1)");
  assert.equal(t('$("careScore").textContent'), "-0.1");
  assert.equal(t("xpTotal()"), 0.3);
  t('changeCareCount("face_wash",1)');
  assert.equal(t('$("careScore").textContent'), "0");
  assert.equal(t("xpTotal()"), 0.5);
  assert.equal(t("snapshotData().earned"), 0.5);
  assert.equal(t('scoreDays()[0].totals.get("XP")'), 0.5);
  assert.equal(t('$("careXPValue").textContent'), "0.5 XP");
  t('advanceDay("2026-12-27")');
  assert.equal(t("state.attrScores.CHA"), 0);
  assert.equal(t("state.careXP.essentials.xp"), 0.3);
  assert.equal(t("state.careXP.face.xp"), 0.2);
  assert.equal(t("state.extraXP"), 0.25);
  assert(t('addPastCare("2026-12-26","face_wash",2)'));
  assert(!t('addPastCare("2026-12-26","face_wash",2)'));
  assert.equal(t("state.extraXP"), 0.45);
  assert.equal(t("state.attrScores.CHA"), 0.1);
  assert(t("validate(state)"));
  t("renderCare()");
  assert.equal(t('$("careScore").textContent'), "0");
  assert.equal(t('$("careXPValue").textContent'), "0 XP");
  assert(!t('$("careChecks").innerHTML.includes("0.3 XP")'));
  t('setCare("wear",1)');
  assert.equal(t('$("careScore").textContent'), "-0.01");
  assert.equal(t('$("careXPValue").textContent'), "0 XP");
  assert.match(t('$("careXPNote").textContent'), /Invisalign -0\.25 XP at day close/);
  t("changeBrushCount(1)");
  assert.equal(t('$("careScore").textContent'), "-0.009");
  assert.equal(t('$("careXPValue").textContent'), "0.1 XP");
  assert(t('$("careChecks").innerHTML.includes("0.1 XP today")'));
  t('selectDate("2026-12-26")');
  assert.equal(t('$("careXPValue").textContent'), "+0.45 XP");
  t("selectDate(gameDay())");

  t(`state=fresh("2026-12-27");
    changeCareCount("face_wash",1);changeCareCount("face_wash",1);
    changeCareCount("face_oil",1);changeCareCount("skin_oil",1);
    advanceDay("2026-12-28");selectDate("2026-12-27");
    const originalCare=JSON.stringify(state), beforeRemoval=xpTotal(), beforeCHA=state.attrScores.CHA;
    const washCount=()=>careItemCount(viewDate(),state.careItems.find(x=>x.id==="face_wash"));
    const minusWash=()=>changeCareCount("face_wash",-1);
    const removeWash=()=>{minusWash();$("removeOneCare").onclick()};
    minusWash()`);
  assert.match(t('$("dialogBody").innerHTML'), /2 → 1 sessions · −0.2 XP · −0.01 CHA/);
  t('$("cancelCareRemoval").onclick()');
  assert(t("JSON.stringify(state)===originalCare"));
  t('removeWash();$("removeOneCare").onclick()');
  assert.equal(t("washCount()"), 1);
  assert.equal(t("roundXP(beforeRemoval-xpTotal())"), 0.2);
  assert.equal(t("roundAttribute(beforeCHA-state.attrScores.CHA)"), 0.01);
  assert(t("careRecord(viewDate()).careitem_face_oil && careRecord(viewDate()).careitem_skin_oil"));
  assert(
    t(
      `["collapse","highest","bank","redemptions"].every(k=>JSON.stringify(state[k])===JSON.stringify(JSON.parse(originalCare)[k]))`,
    ),
  );
  assert(t('state.adjustments.some(a=>a.label==="Face care · Wash · care XP" && a.xp===0.2)'));
  t(
    'state=migrate(JSON.parse(localStorage.getItem(KEY)));changeCareCount("face_wash",1);removeWash()',
  );
  assert.equal(t("washCount()"), 1);
  assert.equal(t("roundXP(beforeRemoval-xpTotal())"), 0.2);
  t("removeWash()");
  assert.equal(t("washCount()"), 0);
  t('addPastCare(viewDate(),"face_wash",2);removeWash()');
  assert.equal(t("washCount()"), 1);
  assert.equal(t("roundXP(beforeRemoval-xpTotal())"), 0.2);
  assert(t("validate(state)"));
  t("selectDate(gameDay())");

  t('state=fresh("2026-12-26");setCare("socialization",true);setCare("socialization",true)');
  assert(t('$("careChecks").innerHTML.includes("Socialization")'));
  assert.equal(t("xpTotal()"), 0.4);
  assert.equal(t("attributeProjection(gameDay()).CHA"), 0.2);
  assert.equal(t("timeBudget(gameDay()).used"), 0);
  t("state=migrate(JSON.parse(localStorage.getItem(KEY)));upgradeCareXP()");
  assert.equal(t("xpTotal()"), 0.4);
  t('setCare("socialization",false)');
  assert.equal(t("xpTotal()"), 0);
  t('setCare("socialization",true);advanceDay("2026-12-27")');
  assert.equal(t("state.attrScores.CHA"), 0.2);
  assert.equal(t("state.extraXP"), 0.4);
  assert(!t('addPastCare("2026-12-26","socialization",1)'));
  assert(t('pastDayFields("2026-12-25").rows.some(r=>r.id==="socialization")'));
  assert(t('addPastCare("2026-12-25","socialization",1)'));
  assert.equal(t("state.extraXP"), 0.8);
  assert.equal(t("state.attrScores.CHA"), 0.4);
  assert(t('state.adjustments.at(-1).label.startsWith("Socialization")'));
  assert.equal(t('previewDayDeletion("2026-12-25").draft.extraXP'), 0.4);
  assert(t("validate(state)"));

  // Old socialization booleans and unlimited counts share the same save format.
  t(
    'state=fresh("2026-12-26");setCare("socialization",true);state=migrate(JSON.parse(localStorage.getItem(KEY)));upgradeCareXP()',
  );
  assert.equal(t('repeatCount(gameDay(),"socialization")'), 1);
  t(
    'changeRepeatCount("socialization",1);changeRepeatCount("comfortSteps",1);changeRepeatCount("comfortSteps",1)',
  );
  assert.equal(t("xpTotal()"), 1);
  assert.equal(t("attributeProjection(gameDay()).CHA"), 0.4);
  assert.equal(t("attributeProjection(gameDay()).WIL"), 0.1);
  assert(t('$("careChecks").innerHTML.includes("+0.05 WIL")'));
  t(
    'changeRepeatCount("comfortSteps",-1);state=migrate(JSON.parse(localStorage.getItem(KEY)));upgradeCareXP()',
  );
  assert.equal(t("xpTotal()"), 0.9);
  t(
    'state.journey.willDays=9;delete state.journey.continuity;state=migrate(state);logActivity(study().id,30);advanceDay("2026-12-27")',
  );
  assert.equal(t("state.attrScores.WIL"), 0.55);
  assert.equal(t("state.attrScores.CHA"), 0.4);
  assert.equal(t("state.extraXP"), 0.9);
  assert(t('addPastCare("2026-12-26","comfortSteps",101)'));
  assert(!t('addPastCare("2026-12-26","comfortSteps",101)'));
  assert(t('addPastCare("2026-12-26","socialization",5)'));
  assert.equal(t("state.attrScores.WIL"), 5.55);
  assert.equal(t("state.attrScores.CHA"), 1);
  assert.equal(t("state.extraXP"), 12.1);
  assert.equal(t('previewDayDeletion("2026-12-26").draft.attrScores.WIL'), 0.5);
  assert(t("validate(state)"));
  assert(!t("validate({...state,care:{[gameDay()]:{comfortSteps:-1}}})"));
  assert(!t("validate({...state,care:{[gameDay()]:{socialization:1.5}}})"));
  // Each optional counter supports corrections, late totals and day deletion.
  for (const key of t("Object.keys(repeatableCare)")) {
    t(`state=fresh("2026-12-26");render()`);
    assert(t(`$("careChecks").innerHTML.includes('data-repeat="${key}"')`));
    assert.equal(t(`repeatCount(gameDay(),"${key}")`), 0);
    const { attr, points, baseXP = points * 2 } = t(`repeatableCare["${key}"]`);
    t(`changeRepeatCount("${key}",1);changeRepeatCount("${key}",1);changeRepeatCount("${key}",-1)`);
    assert.equal(t("xpTotal()"), baseXP);
    assert.equal(t(`attributeProjection(gameDay()).${attr}`), points);
    t("state=migrate(JSON.parse(localStorage.getItem(KEY)));upgradeCareXP();nextFreezeDay()");
    assert.equal(t("state.extraXP"), baseXP);
    assert.equal(t(`state.attrScores.${attr}`), points);
    assert(t(`addPastCare("2026-12-26","${key}",4)`));
    assert(!t(`addPastCare("2026-12-26","${key}",4)`));
    assert.equal(t("state.extraXP"), baseXP * 4);
    assert.equal(t(`state.attrScores.${attr}`), points * 4);
    assert.equal(t(`previewDayDeletion("2026-12-26").draft.attrScores.${attr}`), 0);
    assert.equal(t('previewDayDeletion("2026-12-26").draft.extraXP'), 0);
    assert(t("validate(state)"));
  }
  // A slip gives tiny positive XP and a signed WIL entry, including on late days.
  t('resetTimed();changeRepeatCount("habitSlips",1)');
  assert(t('$("careChecks").innerHTML.includes("-0.005 WIL · +0.002 XP")'));
  assert(t('$("careQuestScore").textContent.includes(" · -0.005 WIL pending")'));
  assert.equal(t("snapshotData().earned"), 0.002);
  assert.equal(t('$("lifetimeXp").textContent'), "0.002");
  assert(t("validate(JSON.parse(localStorage.getItem(KEY)))"));
  assert(!t("validate({...state,extraXP:0.0001})"));
  t('changeRepeatCount("habitCorrections",1)');
  assert.equal(t("xpTotal()"), 0.022);
  assert.equal(t("attributeProjection(gameDay()).WIL"), 0.005);
  t('changeRepeatCount("habitSlips",1)');
  assert.equal(t("xpTotal()"), 0.024);
  assert.equal(t("attributeProjection(gameDay()).WIL"), 0);
  t('changeRepeatCount("habitCorrections",-1);changeRepeatCount("habitSlips",-1);nextFreezeDay()');
  assert.equal(t('scoreDays("2026-12-27")[0].totals.get("WIL")'), -0.005);
  assert.equal(t('previewDayDeletion("2026-12-27").will'), -0.005);
  assert(t("penaltyHistory().some(row=>row.attribute?.points===-0.005)"));
  t(
    'freezeGame(1);buyFreeze("day");changeFreeze(gameDay(),"day");changeRepeatCount("habitSlips",1);nextFreezeDay()',
  );
  assert.equal(t("state.attrScores.WIL"), 0);
  assert.equal(t("state.extraXP"), t("threshold(1)+0.002"));
  t(`resetTimed();state.collapse.events.push({date:"2026-12-26",lostEggs:0,lostBank:0,rollback:0});
    state.collapse.until="2026-12-29";changeRepeatCount("habitSlips",1)`);
  assert.equal(t("xpTotal()"), 0.001);
  assert(t("validate(state)"));
  // The CHA rate follows the entry's game date. XP still uses the original base.
  t('state=fresh("2026-12-26");changeBrushCount(1);nextFreezeDay()');
  assert.equal(t("state.attrScores.CHA"), 0.05);
  t(
    'changeBrushCount(1);changeCareCount("face_wash",1);changeRepeatCount("socialization",1);changeRepeatCount("habitCorrections",1)',
  );
  assert.equal(t("attributeProjection(gameDay()).CHA"), 0.161);
  assert.equal(t("attributeProjection(gameDay()).WIL"), 0.01);
  assert.equal(t("state.extraXP"), 0.82);
  assert(t('$("careChecks").innerHTML.includes("+0.001 CHA · +0.1 XP per session")'));
  assert(t('$("careChecks").innerHTML.includes("+0.10 CHA · +0.4 XP")'));
  const beforeChaReload = t("JSON.stringify(state)");
  t("state=migrate(JSON.parse(localStorage.getItem(KEY)));upgradeCareXP()");
  assert.equal(t("JSON.stringify(state)"), beforeChaReload);
  t("nextFreezeDay()");
  assert.equal(t("state.attrScores.CHA"), 0.161);
  assert.equal(t('scoreDays("2026-12-27")[0].totals.get("CHA")'), 0.111);
  assert.equal(t('previewDayDeletion("2026-12-27").cha'), 0.111);
  assert(t('addPastCare("2026-12-26","brush",2)'));
  assert.equal(t("state.attrScores.CHA"), 0.211);
  assert(t('addPastCare("2026-12-27","brush",2)'));
  assert.equal(t("state.attrScores.CHA"), 0.212);
  assert.equal(t("state.extraXP"), 1.02);
  assert(t('addPastCare("2026-12-27","socialization",2)'));
  assert.equal(t("state.attrScores.CHA"), 0.312);
  assert.equal(t("state.extraXP"), 1.42);
  assert(t('addPastCare("2026-12-27","mirror",0)'));
  assert.equal(t("state.attrScores.CHA"), 0.302);
  assert.equal(t("state.extraXP"), 1.42);
  assert(t("validate(state)"));
  t(
    'state=fresh("2026-12-27");changeBrushCount(3);changeCareCount("face_toner",1);changeCareCount("face_toner",1)',
  );
  assert.equal(t("attributeProjection(gameDay()).CHA"), 0.005);
  assert.equal(t("xpTotal()"), 0.5);
  t('setCare("mirror",1);changeRepeatCount("comfortSteps",1)');
  assert.equal(t("attributeProjection(gameDay()).CHA"), 0.006);
  assert.equal(t("attributeProjection(gameDay()).WIL"), 0.05);
  assert.equal(t("xpTotal()"), 0.6);
  t('state=fresh("2026-12-27");advanceDay("2026-12-30")');
  assert(t('state.attrChanges.some(x=>x.attr==="CHA" && x.points===-0.02)'));
  // Previously banked fractions and edits to the open day must survive every reload.
  t(
    'state=fresh("2026-12-26");state.careXP.essentials.carry=5;state.careXP.face.carry=10;state.careXP.hair.carry=10;state.care[gameDay()]={bath:true,brushCount:1,careitem_face_wash:true}',
  );
  assert(t("upgradeCareXP()"));
  assert.equal(t("xpTotal()"), 1);
  assert.equal(t("state.careXP.face.carry"), 0);
  t("save();state=migrate(JSON.parse(localStorage.getItem(KEY)))");
  assert(!t("upgradeCareXP()"));
  assert.equal(t("xpTotal()"), 1);
  t('changeCareCount("face_wash",-1);setCare("bath",false);changeBrushCount(-1)');
  assert.equal(t("xpTotal()"), 0.5);
  t('setCare("mirror",2);setCare("mirror",0);setCare("mirror",-1)');
  assert.equal(t("xpTotal()"), 0.5);
  t('setCare("bath",true);setCare("bath",false);setCare("bath",true)');
  assert.equal(t("xpTotal()"), 0.7);
  t(
    'setCare(careKey("hair_wash"),true);changeCareCount("skin_cream_full",1);setCare(careKey("extra_clothes"),true)',
  );
  assert.equal(t("xpTotal()"), 1.2);
  assert(t("validate(JSON.parse(localStorage.getItem(KEY)))"));
  t(
    'state=fresh("2026-12-26");state.collapse.events.push({date:"2026-12-25",lostBank:0,lostEggs:0,rollback:0});state.collapse.until="2026-12-28";changeBrushCount(1)',
  );
  assert.equal(t("xpTotal()"), 0.05);
  t('changeRepeatCount("comfortSteps",1);changeRepeatCount("socialization",1)');
  assert.equal(t("xpTotal()"), 0.3);
  assert(t("validate(state)"));
  t('state=fresh("2026-12-26");render()');
  assert.equal(t("journeyDates().label"), "Day 1 of 371");
  assert.equal(t("journeyProgress().stars.length"), 0);
  const seed = t("gardenScene(journeyProgress())");
  t('state.gameDay="2026-12-27"');
  assert.notEqual(t("gardenScene(journeyProgress())"), seed);
  t('setCare("wear",0); setCare("bath",true)');
  assert.equal(t("journeyProgress().stars.length"), 1);
  assert(t('addPastCare("2026-12-26","brush",1)'));
  assert.equal(t("journeyProgress().stars.length"), 2);
  t("render()");
  const beforePreview = t("JSON.stringify(state)");
  const actualGarden = t('$("gardenScene").innerHTML');
  assert.equal(t('$("gardenSlider").value'), -35);
  assert.equal(t("journeyProgress().best"), -35);
  // Even a full year of neutral logs can only add stars.
  t(`const beforeYear = state;
    state = fresh("2027-01-01");
    state.gameDay = "2027-12-31";
    state.logs = Array.from({length:365}, (_,i)=>({
      date:dayAdd("2027-01-01",i), activity:LIFE, minutes:60
    }));
    render()`);
  assert.equal(t("journeyProgress().stars.length"), 365);
  assert.equal(t('$("gardenTitle").textContent'), "Seed in the soil");
  assert(!t("journeyProgress().sprouted"));
  t("state=beforeYear;render()");
  assert(t('$("gardenSlider").disabled && $("gardenSlider").max === START'));
  for (const level of [-34, -32, -30, -28, -20, -10, 0, 1, 10, 20, 25, 35, 39, 42, 45]) {
    t(`$("gardenSlider").value=${level};$("gardenSlider").oninput()`);
    assert.equal(t(`gardenStage(${level})[0]`), level);
    assert.equal(t('$("gardenScene").innerHTML'), actualGarden);
  }
  assert(t('$("gardenPreview").textContent.includes("Current")'));
  assert(!t('$("gardenMilestone").textContent.includes("Swelling seed")'));
  t('$("gardenReset").onclick()');
  assert.equal(t('$("gardenScene").innerHTML'), actualGarden);
  assert.equal(t("JSON.stringify(state)"), beforePreview);
  assert(
    t(
      "Array.from({length:45-START},(_,i)=>gardenScene(journeyProgress(),START+i)!==gardenScene(journeyProgress(),START+i+1)).every(Boolean)",
    ),
  );
  t("state.extraXP=threshold(1);syncHighest();render()");
  assert.equal(t('$("gardenTitle").textContent'), "Swelling seed");
  assert.equal(t('$("gardenSlider").value'), -34);
  assert(t('!$("gardenSlider").disabled && $("gardenSlider").max === -34'));
  const earnedState = t("JSON.stringify(state)");
  t('$("gardenSlider").value=-35;$("gardenSlider").oninput()');
  assert(t('$("gardenPreview").textContent.includes("Earlier preview")'));
  assert.equal(t('$("gardenScene").innerHTML'), actualGarden);
  t('$("gardenReset").onclick()');
  assert.equal(t('$("gardenSlider").value'), -34);
  t('$("gardenSlider").value=45;$("gardenSlider").oninput()');
  assert.equal(t('$("gardenSlider").value'), -34);
  assert.equal(t("JSON.stringify(state)"), earnedState);
  assert.equal(
    t('$("gardenLevel").textContent'),
    t("fmt(roundXP(threshold(3)-xpTotal()))+' XP to go'"),
  );
  t("state.extraXP=threshold(1-START)-1");
  assert(!t("journeyProgress().sprouted"));
  t("state.extraXP++;syncHighest()");
  assert(t("journeyProgress().sprouted"));
  t("state.extraXP-=10");
  assert(t("journeyProgress().sprouted"));
  t("render()");
  assert.equal(t('$("gardenSlider").value'), 1);
  t('state.gameDay="2027-12-31";render()');
  assert.equal(t('$("gardenRemaining").textContent'), "Final day");
  assert(t('snapshotText().includes("Day 371 of 371 · 31 Dec 2027")'));
  t('state.gameDay="2028-01-01"');
  assert.equal(t("journeyDates().label"), "Journey ended");
  t('state=fresh("2026-01-01");render(); const walker = active().find(a=>a.schedule==="walking")');
  assert(
    t('$("walkingCare").innerHTML.includes("+0.5 XP per additional 1,000 steps above your goal")'),
  );
  assert(t('$("walkingCare").innerHTML.includes("Today → Walking → Log steps")'));
  t("logDialog(walker.id)");
  assert(t('$("dialogBody").innerHTML.includes("1 XP for 4,000 steps · +0.5 XP")'));
  assert(t('$("dialogBody").innerHTML.includes("Save steps")'));
  t("closeDialog()");
  assert.equal(t('$("careQuest").textContent'), "Not logged today");
  assert(t('$("careChecks").innerHTML.includes("+0.05 CHA · +0.1 XP per session")'));
  assert(t('$("careChecks").innerHTML.includes("+0.10 CHA")'));
  assert(!t('$("careChecks").innerHTML.includes("credits")'));
  assert(!t('$("careChecks").innerHTML.includes("toward next XP")'));
  t('setCare("wear", 3)');
  assert.equal(t('$("careQuest").textContent'), "1 entry today · ✓ · 0 XP");
  assert(t('$("careQuestScore").textContent.includes("+0.5 XP")'));
  t('setCare("habitCorrections",17)');
  assert.equal(t('$("careQuest").textContent'), "18 entries today · ✓ · 0.34 XP");
  t('setCare("habitCorrections",0)');
  const goal = () => t("requirements(walker, gameDay()).min");
  const nextDay = () => t("advanceDay(dayAdd(gameDay(),1))");
  for (let day = 1; day <= 31; day++) {
    const target = day <= 10 ? 4000 : day <= 20 ? 5000 : 6000;
    assert.equal(goal(), target);
    t(`logSteps(walker,${target})`);
    assert.equal(goal(), target);
    assert(t("did(walker,gameDay())"));
    assert.equal(t("state.logs.at(-1).xp"), t("xpFactor()"));
    nextDay();
  }
  assert.equal(goal(), 6000);
  assert(t("validate(state)"));
  assert.equal(t('walkingProgress(walker,"2026-01-10").goal'), 4000);
  assert.equal(t('walkingProgress(walker,"2026-01-11").goal'), 5000);
  // A missed day breaks the streak without undoing the first promotion.
  t('state.logs=state.logs.filter(log=>log.date<"2026-01-20")');
  assert.equal(goal(), 5000);
  assert.equal(t("walkingProgress(walker,gameDay()).consecutive"), 0);
  t(
    'state=fresh("2026-01-01");state.gameDay="2026-01-11";const lateWalk=active().find(a=>a.schedule==="walking")',
  );
  t("logSteps(lateWalk,4000)");
  for (let day = 9; day >= 0; day--)
    assert(t(`addPastSteps(dayAdd("2026-01-01",${day}),lateWalk.id,4000)`));
  assert.equal(t("state.logs[0].xp"), 0);
  assert.equal(t("walkingProgress(lateWalk,gameDay()).goal"), 5000);
  assert.equal(t("lateWalk.xp"), 10);
  assert.equal(t("walkingXP(4000,5000)"), 0);
  assert.equal(t("walkingXP(6000,5000)"), 1.5);
  // Penalties apply on day one, even on a Saturday.
  t('state=fresh("2026-12-26"); state.care["2026-12-26"]={wear:0}');
  assert.equal(t("state.penaltyStart"), "2026-12-26");
  assert.equal(t('carePoints(gameDay()).find(p=>p.label.startsWith("Invisalign")).p'), -0.25);
  assert.equal(t('requirements(active().find(a=>a.schedule==="walking"),gameDay()).min'), 4000);
  t('state.penaltyStart="2026-12-27"; state=migrate(state)');
  assert.equal(t("state.penaltyStart"), "2026-12-26");
  assert(t("validate(state)"));
  for (const [wear, expected] of [-0.025, -0.01, 0.001, 0.01].entries()) {
    t(`state.care["2026-12-27"]={wear:${wear}}`);
    assert.equal(
      t('carePoints("2026-12-27").find(p=>p.label.startsWith("Invisalign")).p'),
      expected,
    );
  }
  assert.equal(t("wearXP(carePoints(gameDay()))"), -0.25);
  t('state=fresh("2025-02-10");advanceDay("2025-02-11");state.penaltyStart="2025-02-16"');
  assert(t('addPastCare("2025-02-10","wear",0)'));
  assert.equal(t("state.extraXP"), -0.25);
  t(
    'state=fresh("2026-12-26");setCare("wear",0);advanceDay("2026-12-27");state=migrate(JSON.parse(localStorage.getItem(KEY)))',
  );
  assert.equal(t("state.extraXP"), -0.25);
  assert(t('pastDayFields("2026-12-26").html.includes("Under 8 hours · -0.25 XP")'));
  assert(t('$("alignerChoices").innerHTML.includes("Under 8 hours · -0.5 XP")'));
  for (const [wear, xp] of [-0.5, -0.25, 0.25, 0.5].entries()) {
    t('state=fresh("2026-12-27")');
    t(`setCare("wear",${wear})`);
    assert.equal(t("xpTotal()"), 0);
    assert.equal(t("wearXP(carePoints(gameDay()))"), xp);
    t('advanceDay("2026-12-28")');
    assert.equal(t("state.extraXP"), xp);
    assert.equal(t('scoreDays("2026-12-27")[0].totals.get("XP")'), xp - 1);
    assert.equal(t('$("lostXp").textContent'), String(1 + Math.max(0, -xp)));
    assert.equal(t("state.careXP.essentials.carry"), 0);
    assert(t("validate(JSON.parse(localStorage.getItem(KEY)))"));

    t('state=fresh("2026-12-27");advanceDay("2026-12-28")');
    assert(t(`addPastCare("2026-12-27","wear",${wear})`));
    assert(!t('addPastCare("2026-12-27","wear",0)'));
    assert(t('addPastCare("2026-12-27","bath",1)'));
    assert.equal(t("state.extraXP"), Math.round((xp + 0.2) * 100) / 100);
    assert(t("validate(state)"));
  }
  t('state=fresh("2026-12-27");setCare("wear",3);setCare("wear",-1);advanceDay("2026-12-28")');
  assert.equal(t("state.extraXP"), 0);
  t('state=fresh("2026-12-26");advanceDay("2026-12-28");');
  assert.equal(t('active().find(a=>a.schedule==="walking").xp'), -2);
  assert(t("validate(state)"));
  const bank = t("state.bank"),
    collapse = t("JSON.stringify(state.collapse.events)");
  const before = t("xpTotal()");
  assert(t('addPastSession("2026-12-26",active().find(x=>x.schedule==="study").id,480,"exam")'));
  assert.equal(t("xpTotal()") - before, 24);
  assert(t('addPastSteps("2026-12-26",active().find(x=>x.schedule==="walking").id,6000)'));
  assert(!t('addPastSteps("2026-12-26",active().find(x=>x.schedule==="walking").id,6000)'));
  assert(t('addPastSteps("2026-12-26",active().find(x=>x.schedule==="walking").id,8000)'));
  assert(t('addPastCare("2026-12-26","bath",1)'));
  assert(!t('addPastCare("2026-12-26","bath",1)'));
  assert(t('addPastCare("2026-12-26","brush",2)'));
  assert(t('addPastSession("2026-12-26",ENT,120)'));
  assert.equal(t("state.bank"), bank);
  assert.equal(t("JSON.stringify(state.collapse.events)"), collapse);
  assert(t('gameDay()==="2026-12-28"&&validate(state)'));
  assert(t('snapshotText().includes("LIFE QUEST")'));
  assert(t("validate(JSON.parse(localStorage.getItem(KEY)))"));
  // Every recorded change appears once. A corrected step total replaces the old one.
  assert.equal(
    t('scoreDays().reduce((sum, day) => sum + (day.totals.get("XP") || 0), 0)'),
    t("xpTotal()"),
  );
  assert.equal(
    t('scoreDays("2026-12-26","xp")[0].entries.filter(e=>e.reason.endsWith("steps")).length'),
    1,
  );
  assert(t('scoreDays("", "attr").every(day=>!day.totals.has("XP"))'));
  assert.equal(t('scoreDays("2020-01-01").length'), 0);
  t('$("scoreDate").value="2026-12-26"; $("scoreDate").onchange()');
  assert(t('$("scoreLog").innerHTML.includes("8,000 steps")'));
  t('$("resetScores").onclick()');
  assert.equal(t('$("scoreDate").value'), "");
  return t("snapshotText()");
}
const sourceSnapshot = run(
  scripts.map((name) => [name, fs.readFileSync(path.join(publicDir, name), "utf8")]),
);
execFileSync(process.execPath, [path.join(root, "scripts/build.mjs")], { stdio: "inherit" });
const bundle = fs.readFileSync(path.join(root, "dist/Life_Quest.html"), "utf8");
assert(!/<script\b[^>]*\bsrc=|<link\b[^>]*\brel="stylesheet"/i.test(bundle));
const bundleSnapshot = run(
  [...bundle.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m, i) => ["bundle-script-" + i, m[1]]),
);
assert.equal(bundleSnapshot, sourceSnapshot);
console.log(
  "PASS: split and standalone builds match, saved state validates, historical logging works, XP and snapshots agree.",
);
