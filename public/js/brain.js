"use strict";

// A route describes one way to approach a quest. It is never used for scoring.
const brainRoutes = {
  readlearn: [
    "vision language memory",
    "Reading for meaning",
    "Your eyes can keep moving while the thread of a paragraph slips away. Connecting the words to an idea and recalling it later are different tasks.",
    "At 13–15 minutes, cover the page. Say one idea in your own words. Check it, then reread only the part you missed.",
  ],
  study: [
    "attention planning memory",
    "Retrieving an idea",
    "Choosing a question gives attention a target. Trying to answer from memory gives you retrieval practice and reveals what needs another look.",
    "Close your notes. Explain one point from yesterday, then check what you left out.",
  ],
  meditation: [
    "attention memory planning",
    "Returning attention",
    "Keeping an intention in mind can help you notice when attention moves away. Redirecting it is part of focused meditation.",
    "Pick one sound. When you notice your mind has wandered, gently return to it.",
  ],
  create: [
    "memory planning movement",
    "Turning ideas into actions",
    "Making something can involve recalling examples, planning a sequence and adjusting your movements as you see the result.",
    "Make two versions of a small detail and compare them.",
  ],
  journal: [
    "memory language planning",
    "Organizing experience",
    "Recalling an event and putting it into words gives you a chance to separate what happened from how you interpreted it.",
    "Describe one moment, then write what you want to remember about it.",
  ],
  walking: [
    "vision movement balance",
    "Navigating a route",
    "Walking can combine visual information about the ground with coordinated steps and balance adjustments.",
    "On a familiar path, notice how your steps adjust to a change in the surface.",
  ],
  exercise: [
    "planning movement balance",
    "Coordinating movement",
    "A movement sequence combines a plan with feedback about where your body is and how it moves.",
    "Choose a familiar movement and notice one adjustment between repetitions.",
  ],
  stretch: [
    "attention movement balance",
    "Noticing position",
    "Moving into a stretch can draw attention to body position and the small adjustments involved in holding it.",
    "Notice a difference between the two sides without trying to stretch farther.",
  ],
  cleanorganize: [
    "vision planning movement",
    "Sequencing everyday tasks",
    "Deciding where objects belong involves scanning a space, choosing an order and carrying out the next step.",
    "Pick one surface and decide what belongs there before you begin.",
  ],
  officework: [
    "attention planning language",
    "Keeping a goal in mind",
    "A work task can involve filtering distractions, organizing information and explaining a decision.",
    "Before switching tasks, leave yourself one sentence about the next step.",
  ],
  other: [
    "attention planning",
    "Deliberate practice",
    "What you practise depends on how you approach the task. A log records that you showed up.",
    "Choose one small part to repeat and notice what changes.",
  ],
};

const brainExamples = {
  attention:
    "Networks across the frontal and parietal lobes help direct attention back to a task.",
  planning:
    "Regions of the frontal lobes help you hold a goal in mind and decide what to do next.",
  movement:
    "The motor cortex helps direct voluntary movements, from writing a word to taking a step.",
  balance: "The cerebellum helps coordinate movements and fine-tune balance.",
  vision:
    "Visual areas in the occipital lobes process features like the edges of a printed letter.",
  language:
    "Temporal and frontal regions work together to connect words with meaning.",
  memory:
    "The hippocampus helps form new memories of facts and experiences. Remembering draws on a wider network.",
};

function brainRoute(a) {
  if (isCleaning(a)) return brainRoutes.cleanorganize;
  for (const key of [a.schedule, norm(a.name)])
    if (Object.hasOwn(brainRoutes, key)) return brainRoutes[key];
  return brainRoutes.other;
}

function brainHistory(activity, through) {
  const days = new Map();
  let minutes = 0,
    steps = 0;
  for (const l of state.logs) {
    if (l.activity !== activity.id || l.date > through || l.cleanBank < 0)
      continue;
    if (!(l.minutes > 0 || l.steps > 0 || l.journal)) continue;
    const amount = l.steps || l.minutes || 1;
    days.set(l.date, (days.get(l.date) || 0) + amount);
    minutes += l.minutes || 0;
    steps += l.steps || 0;
  }
  return { days, minutes, steps };
}

let brainThrough = null;
function renderBrain() {
  const picker = $("brainQuest");
  const quests = state.activities.filter(
    (a) => !a.archived || state.logs.some((l) => l.activity === a.id),
  );
  const quest =
    quests.find((a) => a.id === picker.value) ??
    quests.find((a) => norm(a.name) === "readlearn") ??
    quests[0];
  if (!quest) {
    picker.innerHTML = "";
    $("brainArt").innerHTML = "";
    $("brainInfo").textContent = "Add a quest to explore practice pathways.";
    return;
  }
  picker.innerHTML = quests
    .map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`)
    .join("");
  picker.value = quest.id;
  const today = gameDay();
  const start = state.logs.reduce(
    (d, l) => (l.date < d ? l.date : d),
    state.journey.start < today ? state.journey.start : today,
  );
  if (!brainThrough || brainThrough < start || brainThrough >= today)
    brainThrough = null;
  const date = brainThrough || today;
  const slider = $("brainTime");
  slider.max = Math.max(0, diff(today, start));
  slider.value = diff(date, start);
  slider.disabled = start === today;
  slider.setAttribute("aria-valuetext", date);
  $("brainDate").textContent = (brainThrough ? "Through " : "Today · ") + date;
  $("brainPrev").disabled = date === start;
  $("brainNext").disabled = $("brainNow").disabled = date === today;
  const move = (d) => {
    brainThrough = d;
    renderBrain();
  };
  slider.oninput = () => move(dayAdd(start, Number(slider.value)));
  $("brainPrev").onclick = () => move(dayAdd(date, -1));
  $("brainNext").onclick = () => move(dayAdd(date, 1));
  $("brainNow").onclick = () => move(null);
  picker.onchange = renderBrain;

  const { days, minutes, steps } = brainHistory(quest, date);
  const [path, title, explanation, prompt] = brainRoute(quest);
  const route = path.split(" ");
  $("brainArt").innerHTML = brainDrawing(route, days.size);
  const walking = quest.schedule === "walking",
    journal = quest.schedule === "journal";
  const amount = (n) =>
    walking ? fmt(n) + " steps" : journal ? (n ? "Logged" : "—") : n + " min";
  const total = walking
    ? amount(steps)
    : minutes >= 60
      ? duration(minutes)
      : minutes + " min";
  const dates = Array.from({ length: 14 }, (_, i) => dayAdd(date, i - 13));
  const peak = Math.max(1, ...dates.map((d) => days.get(d) || 0));
  const bars = dates
    .map((d) => {
      const value = days.get(d) || 0;
      const label = d + " · " + (d < start ? "Before start" : amount(value));
      return `<span role="img" aria-label="${label}" title="${label}" style="height:${value ? (journal ? 100 : Math.max(10, (100 * value) / peak)) : 5}%;background:${value ? "var(--mint)" : "var(--line)"}"></span>`;
    })
    .join("");
  $("brainInfo").innerHTML = `
    <div class="brain-numbers">
      <div><strong>${amount(days.get(date) || 0)}</strong>On this date</div>
      <div><strong>${days.size}</strong>Practice days</div>
      <div><strong>${total}</strong>Total logged</div>
    </div>
    <div class="brain-bars">${bars}</div>
    <div class="row between muted"><span>Last 14 days</span><span>${dates.filter((d) => days.has(d)).length} days logged</span></div>
    <h2>${title}</h2><p>${explanation}</p>
    <div class="brain-keys">${route
      .map(
        (key) => `<details>
      <summary style="color:${brainNodes[key][5]}">${brainNodes[key][4]}</summary>
      <p>${brainExamples[key]}</p></details>`,
      )
      .join("")}</div>
    <div class="brain-tip"><div class="eyebrow">Try next time</div>${prompt}</div>
    ${days.size ? "" : '<p class="muted">No practice logged through this date. The dotted path is a preview.</p>'}`;
}
