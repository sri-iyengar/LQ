"use strict";
// Manage activity, reward, milestone and care dialogs.
function milestoneDialog(id) {
  const m = state.milestones.find((x) => x.id === id);
  openDialog(
    "<h2>" +
      (m ? "Edit milestone" : "New milestone") +
      '</h2><form id="milestoneForm"><div class="field"><label for="mileName">Demonstrable achievement</label><input id="mileName" required maxlength="120" value="' +
      esc(m?.name || "") +
      '" placeholder="Pass an IGNOU exam"></div><div class="field"><label for="mileAttr">Attribute</label><select id="mileAttr">' +
      ATTRS.slice(0, 5)
        .map(([k, label]) => '<option value="' + k + '">' + label + "</option>")
        .join("") +
      '</select></div><div class="field"><label for="mileEvidence">Evidence / result</label><input id="mileEvidence" maxlength="500" value="' +
      esc(m?.evidence || "") +
      '" placeholder="What proves you achieved it?"></div><div class="checkline"><input id="mileDone" type="checkbox" ' +
      (m?.completed ? "checked" : "") +
      '><label for="mileDone">Milestone completed</label></div><button class="primary" type="submit">Save milestone</button></form>',
  );
  $("mileAttr").value = m?.attr || "INT";
  $("milestoneForm").onsubmit = (e) => {
    e.preventDefault();
    const name = $("mileName").value.trim();
    if (!name) return;
    if ($("mileDone").checked && !$("mileEvidence").value.trim())
      return notify("Add evidence before marking mastery complete");
    const data = {
      name,
      attr: $("mileAttr").value,
      evidence: $("mileEvidence").value.trim(),
      completed: $("mileDone").checked ? m?.completed || gameDay() : null,
    };
    if (m) Object.assign(m, data);
    else state.milestones.push({ id: uid(), ...data });
    save();
    closeDialog();
    render();
  };
}

function careItemDialog(group) {
  if (!Object.hasOwn(careGroupNames, group)) return;
  openDialog(
    "<h2>Add " +
      esc(careGroupNames[group]) +
      ' checkbox</h2><form id="careItemForm"><div class="field"><label for="careItemName">Action name</label><input id="careItemName" maxlength="80" required placeholder="e.g. Hair mask"></div><p class="muted">Each session adds +' +
      fmt(careAttributeValue(viewDate(), 0.05)) +
      ' CHA and +0.10 base XP. Face and body care can be counted up to twice each day; other actions have one daily checkbox.</p><button class="primary" type="submit">Add checkbox</button></form>',
  );
  $("careItemForm").onsubmit = (e) => {
    e.preventDefault();
    const name = $("careItemName").value.trim();
    if (!name) return;
    if (state.careItems.some((x) => x.group === group && norm(x.name) === norm(name)))
      return notify("This action already exists");
    if (state.careItems.length >= 200) return notify("Maximum 200 care actions");
    state.careItems.push({
      id: "custom_" + uid(),
      group,
      name,
      points: 0.05,
      custom: true,
      archived: false,
    });
    save();
    closeDialog();
    render();
    notify("Checkbox added");
  };
}
function skinDialog() {
  careItemDialog("skin");
}

function openDialog(html) {
  $("dialogBody").innerHTML = html;
  if (!$("dialog").open) $("dialog").showModal();
}
function closeDialog() {
  $("dialog").close();
}

function officeDaysDialog() {
  openDialog(`<h2>Office holidays</h2>
    <p class="muted">Weekends and holidays pause the Office penalty clock. Work still earns XP. Editing a date does not reopen settled scores.</p>
    <label>Holiday date<input type="date" id="officeDate" value="${viewDate()}"></label>
    <button class="primary" id="markHoliday">Add holiday</button>
    <div id="holidayList"></div>`);
  function update(date, remove) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(ordinal(date)) ||
      dayAdd(date, 0) !== date
    )
      return;
    const previous = state.officeHolidays;
    const dates = new Set(previous);
    if (remove) dates.delete(date);
    else dates.add(date);
    state.officeHolidays = [...dates].sort();
    save({ requireBrowserSave: true });
    if (!storageOK) {
      state.officeHolidays = previous;
      notify("Could not save holidays.");
    }
    render();
    list();
  }
  function list() {
    $("holidayList").innerHTML = (state.officeHolidays || [])
      .map(
        (d) =>
          `<div class="row between skillrow">${d}${isWeekend(d) ? " · Weekend" : ""}<button data-removeholiday="${d}">Remove</button></div>`,
      )
      .join("");
  }
  $("markHoliday").onclick = () => update($("officeDate").value, false);
  $("holidayList").onclick = (e) => update(e.target.dataset.removeholiday, true);
  list();
}
function logDialog(id) {
  const date = viewDate(),
    past = date !== gameDay();
  const ent = id === ENT,
    a =
      id === LIFE
        ? { name: "Life", icon: "◷", step: 1 }
        : ent
          ? { name: "Entertainment", icon: "🎮", step: 10, rate: 0, carry: 0 }
          : state.activities.find((a) => a.id === id);
  if (!a) return;
  if (a.schedule === "walking") {
    const factor = past ? pastFactor(date) : xpFactor(date);
    openDialog(
      "<h2>🚶 Walking · " +
        date +
        '</h2><form id="stepsForm"><label for="stepTotal">Daily step total (round down to the nearest 1,000)</label><select id="stepTotal">' +
        [0, ...walkingBands()]
          .filter((n) => !past || n > stepTotal(id, date))
          .map(
            (n) =>
              '<option value="' +
              n +
              '">' +
              (n ? fmt(n) + " steps" : "Target not reached") +
              "</option>",
          )
          .join("") +
        '</select><p class="muted">' +
        fmt(factor) +
        " XP for " +
        fmt(walkingProgress(a, date).goal) +
        " steps · " +
        walkingBonusLabel(factor) +
        '.</p><button class="primary" type="submit">Save steps</button></form>',
    );
    if (!past)
      $("stepTotal").value = String(
        Math.min(100000, Math.floor(stepTotal(a.id, gameDay()) / 1000) * 1000),
      );
    $("stepsForm").onsubmit = (e) => {
      e.preventDefault();
      const steps = Number($("stepTotal").value);
      if (past ? addPastSteps(date, id, steps) : logSteps(a, steps)) closeDialog();
    };
    return;
  }
  const study = a.schedule === "study";
  const hours = a.step === 60;
  const cleaning = !past && isCleaning(a);
  openDialog(
    "<h2>" +
      esc(a.icon) +
      " " +
      esc(a.name) +
      (cleaning ? "" : " · " + date) +
      '</h2><form id="logForm"><div class="field">' +
      (study ? studyFields("session") : "") +
      durationField("minutes", "Duration") +
      '</div><div class="grid3" id="timeChoices">' +
      '</div><p id="xpHint" class="muted"></p><div class="field"><label for="note">Note (optional)</label><input id="note" maxlength="300" placeholder="' +
      (id === LIFE ? "Optional" : ent ? "Gaming, webtoons, TV…" : "What did you work on?") +
      '"></div><div class="form-actions"><button type="submit" class="primary" id="logSession">Log session</button>' +
      (cleaning ? '<button type="submit" id="bankExtra" hidden>Bank extra</button>' : "") +
      '</div>' +
      (past ? "" : state.timer ? '<p class="muted">A timer is already running.</p>' :
        `<div class="timer-options">
          <div class="name">Start a timer</div>
          <div class="form-actions">
            <button type="button" id="startTimer">Count up<small>Open ended</small></button>
            <button type="button" id="startCountdown">Countdown<small id="countdownTarget"></small></button>
          </div>
          <p class="muted">Countdown uses the duration above and alerts you at zero. Both timers keep running until you stop them.</p>
        </div>`) + "</form>",
  );
  const lastTrack =
    study && !past
      ? state.logs.findLast((l) => l.activity === id && l.study)?.study.split(".")[0]
      : undefined;
  const readStudy = study ? bindStudy("session", lastTrack) : () => undefined;
  const mins = () => durationMinutes("minutes");
  const hint = () => {
    if (!past && !state.timer) {
      const target = mins();
      const valid = Number.isInteger(target) && target >= 1 && target <= 1440;
      $("startCountdown").disabled = !valid;
      $("countdownTarget").textContent = valid ? countdownLabel(target) : "Set duration";
    }
    if (a.schedule === "journal") {
      $("xpHint").textContent = journalAward(a, date)
        ? "Already credited. Extra minutes count toward your time budget only."
        : "Logging time also checks off Journaling for " + signedXP(journalXP(date)) + ".";
      return;
    }
    const m = mins() || 0;
    const detail =
      id === LIFE
        ? "Counts toward your time budget only."
        : ent
          ? recoveryDay(date) ? "Fully protected. Your entertainment bank stays unchanged." : past
            ? "History only. Bank unchanged."
            : entertainmentPlan(state.entertainmentDays, date).hours
              ? "Today’s " +
                duration(entSettlement().available) +
                " allowance leaves your entertainment bank untouched."
              : "Uses your shared entertainment allowance."
          : timedRewardHint(a, date, Math.max(0, m));
    $("xpHint").textContent = detail;
    if (cleaning) {
      const choice = cleaningChoice(a, m);
      $("bankExtra").hidden = !choice;
      $("logSession").textContent = choice ? choice.earn : "Log session";
      if (choice) {
        $("bankExtra").textContent = choice.bank;
        $("xpHint").textContent = choice.hint;
      } else {
        $("xpHint").textContent +=
          " · Cleaning bank " + cleaningBank(a).balance + "/" + CLEAN_BANK_LIMIT + " min";
      }
    }
  };
  function renderChoices(asHours) {
    const values = asHours ? [0.5, 1, 2, 4, 6, 8] : [5, 10, 15, 20, 30, 60];
    const unit = asHours ? "hr" : "min";
    $("timeChoices").innerHTML = values
      .map((value) => `<button type="button" data-duration="${value}">${value} ${unit}</button>`)
      .join("");
  }
  const initial =
    a.schedule === "stretch" || isReading(a)
      ? a.minimum
      : cleaning
        ? cleaningBank(a).remaining || a.minimum
        : hours
          ? 60
          : 10;
  bindDuration("minutes", initial, {
    hours,
    onChange: hint,
    onUnit: renderChoices,
  });
  $("timeChoices").onclick = (event) => {
    const value = event.target.dataset.duration;
    if (!value) return;
    $("minutes").value = value;
    $("minutes").oninput();
  };
  $("logForm").onsubmit = (e) => {
    e.preventDefault();
    if (
      past
        ? addPastSession(date, id, mins(), $("note").value, finishLog, readStudy())
        : logActivity(
            id,
            mins(),
            $("note").value,
            undefined,
            cleaning && e.submitter?.id === "bankExtra" ? "bank" : "earn",
            readStudy(),
          )
    )
      closeDialog();
  };
  if (past || state.timer) return;
  function startSession(targetMinutes) {
    if (state.timer) return notify("A timer is already running.");
    if (targetMinutes !== undefined) {
      if (!Number.isInteger(targetMinutes) || targetMinutes < 1 || targetMinutes > 1440)
        return notify("Choose a duration between 1 minute and 24 hours.");
      enableTimerAlert();
    }
    const tag = readStudy();
    state.timer = { activity: id, started: Date.now(), ...(tag ? { study: tag } : {}),
      ...(targetMinutes ? { targetMinutes } : {}) };
    save();
    closeDialog();
    setTab("today");
    notify(targetMinutes ? "Countdown started · " + countdownLabel(targetMinutes) : "Counting up");
  }
  $("startTimer").onclick = () => startSession();
  $("startCountdown").onclick = () => startSession(mins());
}
function activityDialog(id) {
  const a = state.activities.find((a) => a.id === id);
  if (!a && state.activities.length >= activityLimit)
    return notify("Maximum " + activityLimit + " activities");
  openDialog(
    "<h2>" +
      (a ? "Edit activity" : "New activity") +
      '</h2><form id="activityForm"><div class="field"><label for="actName">Activity name</label><input id="actName" maxlength="60" required value="' +
      esc(a?.name || "") +
      '"></div><div class="field"><label for="actIcon">Icon or emoji</label><input id="actIcon" maxlength="12" value="' +
      esc(a?.icon || "✦") +
      '" required></div><div class="field"><label for="actRule">Consistency rule</label><select id="actRule"><option value="none">No penalty</option><option value="weekly">Adaptive exercise only</option><option value="gap">Inactive days per penalty</option></select></div><div class="field" id="targetField"><label for="actTarget">Target / allowed idle days</label><input id="actTarget" type="number" min="0" max="7" required value="' +
      (a?.target ?? 1) +
      '"></div><div class="field"><label for="actAttr">Character attribute</label><select id="actAttr">' +
      ATTRS.slice(0, 5)
        .map(([k, label]) => '<option value="' + k + '">' + label + "</option>")
        .join("") +
      '</select></div><div class="field"><label for="actSchedule">Minimum progression</label><select id="actSchedule"><option value="fixed">Fixed daily minimum</option><option value="walking">Walking step progression</option><option value="exercise">Exercise progression</option><option value="study">Study progression</option><option value="meditation">Meditation progression</option></select></div><div class="field"><label for="actMinimum">Fixed-schedule minimum (minutes)</label><input id="actMinimum" type="number" min="1" max="1440" required value="' +
      Math.min(1440, a?.minimum ?? 10) +
      '"></div><div class="field"><label for="actActivation">Progression activation (blank = first log)</label><input type="date" id="actActivation" value="' +
      esc(a?.activation || "") +
      '"></div><div class="field"><label for="actStarts">Penalties start (blank = first log)</label><input type="date" id="actStarts" value="' +
      esc(a?.starts || "") +
      '"></div><div class="field"><label for="actRate">XP rate</label><select id="actRate"><option value="normal">1 XP / 10 minutes</option><option value="slow">0.5 XP / 10 minutes</option><option value="clean">1 XP / 15 minutes</option><option value="work">0.5 XP / hour</option></select></div><div class="form-actions"><button class="primary" type="submit">Save activity</button>' +
      (a
        ? '<button type="button" id="archiveActivity">' +
          (a.archived ? "Restore" : "Archive") +
          "</button>"
        : "") +
      '</div></form><p class="muted" id="activityRules">With an inactivity target of 2, misses in 7 rolling days cost 0, 0.5, 1.5, 2, 4, 6 and 8 XP respectively. The second miss costs 0.10 END and each later miss costs 0.40 END. Other inactivity targets count consecutive misses. Exercise follows its own rolling schedule.</p>',
  );
  $("actRule").value = a?.rule || "none";
  $("actRate").value =
    a?.step === 60 ? "work" : a?.step === 15 ? "clean" : a?.rate === 0.5 ? "slow" : "normal";
  $("actAttr").value = a?.attr || guessAttr($("actName").value);
  if (a?.schedule === "stretch") {
    $("actRule").innerHTML = '<option value="weekly">Rolling seven days</option>';
    $("actSchedule").innerHTML = '<option value="stretch">Stretching</option>';
    $("actRate").innerHTML = '<option value="slow">0.25 XP / 5 minutes</option>';
    for (const field of [
      "actRule",
      "actTarget",
      "actSchedule",
      "actMinimum",
      "actActivation",
      "actRate",
    ])
      $(field).disabled = true;
    $("dialogBody").querySelector('label[for="actTarget"]').textContent =
      "Qualifying days per rolling seven days";
    $("dialogBody").querySelector('label[for="actActivation"]').textContent =
      "Activated after the first 5-minute day";
    $("dialogBody").querySelector('label[for="actStarts"]').textContent =
      "Penalties start (blank = on activation)";
    $("activityRules").textContent =
      "The first " +
      freeMisses(a) +
      " misses in seven days are free. The next costs 0.5 XP and 0.10 END. Further misses escalate independently of Exercise.";
  }
  if (a?.schedule === "journal") {
    $("actSchedule").innerHTML = '<option value="journal">Daily checkbox · 1 base XP</option>';
    $("actSchedule").disabled = true;
    $("actMinimum").closest(".field").hidden = true;
    $("actRate").closest(".field").hidden = true;
  }
  $("actSchedule").value = a?.schedule || "fixed";
  if (!a)
    $("actName").oninput = () => {
      $("actAttr").value = guessAttr($("actName").value);
    };
  const change = () => {
    const r = $("actRule").value;
    $("targetField").hidden = r === "none";
    $("actTarget").min = r === "none" ? 0 : 1;
    $("actTarget").max = r === "weekly" ? 7 : 365;
    if (r === "weekly" && Number($("actTarget").value) < 1) $("actTarget").value = 1;
    if (r === "weekly" && Number($("actTarget").value) > 7) $("actTarget").value = 7;
  };
  $("actRule").onchange = change;
  change();
  $("activityForm").onsubmit = (e) => {
    e.preventDefault();
    const name = $("actName").value.trim(),
      icon = $("actIcon").value.trim(),
      rule = $("actRule").value,
      target = rule === "none" ? 0 : Number($("actTarget").value),
      type = $("actRate").value,
      step = type === "work" ? 60 : type === "clean" ? 15 : 10,
      rate = ["work", "slow"].includes(type) ? 0.5 : 1;
    if (!name || !icon) return;
    const starts = $("actStarts").value || null,
      activation = $("actActivation").value || null,
      schedule = $("actSchedule").value,
      attr = $("actAttr").value,
      minimum = Number($("actMinimum").value),
      stretch = a?.stretch ?? 0;
    if (
      a?.schedule === "walking" &&
      schedule !== "walking" &&
      state.logs.some((l) => l.activity === a.id && l.steps !== undefined)
    )
      return notify("Create a separate minutes-based activity");
    if (rule === "weekly" && schedule !== "exercise" && schedule !== "stretch")
      return notify("Choose continuous inactivity for this activity");
    const extra = { attr, minimum, stretch, schedule, activation };
    if (a) {
      if (
        a.schedule === "study" &&
        schedule !== "study" &&
        (state.logs.some((l) => l.activity === a.id && l.study) ||
          (state.timer?.activity === a.id && state.timer.study))
      )
        return notify("Changing the Study schedule would invalidate saved study labels.");
      if (isCleaning(a) && state.logs.some((l) => l.activity === a.id && l.cleanBank)) {
        const activities = state.activities.map((x) => (x === a ? { ...x, minimum, schedule } : x));
        if (!validCleaningBank({ ...state, activities }))
          return notify("This change would invalidate past Cleaning Bank entries.");
        a.cleaning = true;
      }
      if (norm(a.name) === "create") a.createCap = true;
      if (isOffice(a)) a.office = true;
      if (a.rule !== rule || a.target !== target || a.schedule !== schedule) {
        delete a.unpairedMiss;
        a.missedDates = [];
      }
      if (a.step !== step) a.carry = 0;
      Object.assign(a, { name, icon, rule, target, step, rate, starts }, extra);
    } else
      state.activities.push({
        ...mkActivity(name, icon, rule, target, step, rate, starts),
        ...extra,
      });
    save();
    closeDialog();
    render();
    notify("Activity saved");
  };
  if (a)
    $("archiveActivity").onclick = () => {
      if (state.timer?.activity === a.id) return notify("Finish or cancel the timer first");
      a.archived = !a.archived;
      if (!a.archived) a.starts = dayAdd(gameDay(), 1);
      save();
      closeDialog();
      render();
    };
}

function rewardDialog(id) {
  const r = state.rewards.find((r) => r.id === id);
  openDialog(
    "<h2>" +
      (r ? "Edit reward" : "New reward") +
      '</h2><form id="rewardForm"><div class="field"><label for="rewardName">Reward name</label><input required id="rewardName" maxlength="100" value="' +
      esc(r?.name || "") +
      '"></div><div class="grid2"><div class="field"><label for="rewardEggs">Eggs required</label><input required type="number" id="rewardEggs" min="1" max="100000" value="' +
      (r?.eggs || 5) +
      '"></div><div class="field"><label for="rewardPrice">Budget (₹)</label><input required type="number" id="rewardPrice" min="0" max="1000000000" value="' +
      (r?.price ?? 250) +
      '"></div></div><div class="form-actions"><button class="primary">Save reward</button>' +
      (r ? '<button type="button" class="danger" id="removeReward">Remove</button>' : "") +
      "</div></form>",
  );
  $("rewardForm").onsubmit = (e) => {
    e.preventDefault();
    const name = $("rewardName").value.trim();
    if (!name) return;
    const data = {
      name,
      eggs: Number($("rewardEggs").value),
      price: Number($("rewardPrice").value),
    };
    if (r) Object.assign(r, data);
    else if (state.rewards.length < 100) state.rewards.push({ id: uid(), ...data });
    else return notify("Maximum 100 rewards");
    save();
    closeDialog();
    render();
    notify("Reward saved");
  };
  if (r)
    $("removeReward").onclick = () => {
      state.rewards = state.rewards.filter((x) => x.id !== r.id);
      save();
      closeDialog();
      render();
    };
}
function redeem(id) {
  const r = state.rewards.find((r) => r.id === id);
  if (!r || eggs() < r.eggs) return;
  openDialog(
    "<h2>Redeem reward?</h2><p>" +
      esc(r.name) +
      " · " +
      r.eggs +
      ' golden eggs</p><p class="muted">Your spending limit is ' +
      money(r.price) +
      '. This records a redemption only.</p><div class="form-actions"><button id="confirmRedeem" class="primary">Redeem ' +
      r.eggs +
      ' eggs</button><button id="cancelRedeem">Cancel</button></div>',
  );
  $("confirmRedeem").onclick = () => {
    if (eggs() < r.eggs) return;
    state.redemptions.push({
      id: uid(),
      name: r.name,
      eggs: r.eggs,
      price: r.price,
      date: gameDay(),
    });
    save();
    closeDialog();
    render();
    notify("Reward redeemed!");
  };
  $("cancelRedeem").onclick = closeDialog;
}
