"use strict";

// The finish line is inclusive. Keep the game playable after the journey ends.
function journeyDates() {
  const start = state.journey.start;
  const total = Math.max(0, diff(JOURNEY_END, start) + 1);
  const elapsed = Math.min(total, Math.max(0, diff(gameDay(), start) + 1));
  const finish = new Date(JOURNEY_END + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const label = gameDay() > JOURNEY_END ? "Journey ended" : "Day " + elapsed + " of " + total;
  return { start, total, elapsed, finish, label };
}

function journeyProgress() {
  const dates = journeyDates();
  const logged = new Set(
    state.logs.filter((log) => log.minutes || log.steps || log.journal).map((log) => log.date),
  );
  for (const [date, record] of Object.entries(state.care)) {
    if (
      Object.entries(record).some(([key, value]) =>
        key === "wear" || key === "mirror" ? value >= 0 : !!value,
      )
    )
      logged.add(date);
  }
  const stars = [...logged]
    .filter((date) => date >= dates.start && date <= gameDay() && date <= JOURNEY_END)
    .map((date) => diff(date, dates.start));
  const best = Math.max(getLevel(xpTotal()).level, state.highest);
  // Keep the permanent Level 1 unlock and its extra leaves on older saves.
  const levelLeaves =
    best < SPROUT_LEVEL ? 0 : Math.min(8, 2 + Math.floor((best - SPROUT_LEVEL) / 2));
  const growthDays = stars.length;
  return {
    ...dates,
    logged,
    stars,
    growthDays,
    levelLeaves,
    sprouted: !!levelLeaves || growthDays >= 21,
  };
}

// Stable positions keep every star in place when an earlier day is filled in.
function gardenStar(index, today) {
  // Scatter dates across a grid with a small, repeatable offset per star.
  const slot = (index * 347 + 107) % 608;
  const x = 16 + (slot % 38) * 12 + 4 * Math.sin(index * 17);
  const y = 10 + Math.floor(slot / 38) * 4 + 1.5 * Math.cos(index * 13);
  if (index === today)
    return `<g transform="translate(${x} ${y})">
    <circle r="12" fill="url(#gardenGlow)"/>
    <path fill="#fff6b4" d="M0-7 1.6-1.6 7 0 1.6 1.6 0 7-1.6 1.6-7 0-1.6-1.6Z"/></g>`;
  return `<circle cx="${x}" cy="${y}" r="${0.7 + (index % 4) * 0.24}" fill="#ffe6a4"/>`;
}

function gardenRoots(growth) {
  const roots = [
    "M240 167 C218 187 265 201 233 228 Q227 237 235 254",
    "M235 181 C214 194 200 178 184 202 S147 211 140 234",
    "M244 196 C264 198 282 176 301 199 S350 211 368 226",
    "M193 192 Q175 186 153 198 T99 200",
    "M245 208 Q252 227 271 230 T306 252",
    "M181 206 Q193 222 170 243",
    "M290 191 Q304 173 326 183 T391 185",
    "M223 186 Q212 202 221 217 T204 250",
  ];
  return roots
    .map((path, i) => {
      const start = [0, 0.1, 0.17, 0.29, 0.34, 0.4, 0.48, 0.55][i];
      const length = Math.min(1, Math.max(0, (growth - start) * 2.6));
      return `<path d="${path}" pathLength="1" stroke-dasharray="${length} 1"
      fill="none" stroke="#efbd78" stroke-width="${i === 0 ? 3 : i < 3 ? 2 : 1.2}"/>`;
    })
    .join("");
}

function gardenScene(journey, days = journey.growthDays, leaves = journey.levelLeaves || 0) {
  const { stars, elapsed } = journey;
  const growth = leaves
    ? 1
    : 0.35 * growthBetween(days, 6, 14) + 0.65 * growthBetween(days, 14, 60);
  const moon = 38 + Math.round((400 * ((elapsed - 1) % 29)) / 28);
  return `<svg viewBox="0 0 480 260" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="gardenSky" x2="0" y2="1">
        <stop stop-color="#101f39"/><stop offset=".67" stop-color="#336262"/><stop offset="1" stop-color="#deaf77"/>
      </linearGradient>
      <linearGradient id="gardenSoil" x2="0" y2="1">
        <stop stop-color="#583e37"/><stop offset="1" stop-color="#211e28"/>
      </linearGradient>
      <linearGradient id="gardenLeaf" x2="1" y2="1">
        <stop stop-color="#d6ec88"/><stop offset="1" stop-color="#3f9d76"/>
      </linearGradient>
      <radialGradient id="gardenGlow"><stop stop-color="#ffdc88" stop-opacity=".6"/><stop offset="1" stop-color="#ffdc88" stop-opacity="0"/></radialGradient>
      <radialGradient id="gardenSeed" cx=".35" cy=".25" r=".75">
        <stop stop-color="#ffe7a6"/><stop offset=".5" stop-color="#dc944b"/><stop offset="1" stop-color="#794226"/>
      </radialGradient>
      <pattern id="gardenGrain" width="73" height="38" patternUnits="userSpaceOnUse">
        <path d="M9 7l4 1M46 27l7-2M21 29h2M65 11h3" stroke="#f2bc83" stroke-opacity=".24" stroke-width="2" stroke-linecap="round"/>
      </pattern>
      <g id="gardenBlade">
        <path d="M0 0 Q6 -25 34 -19 Q30 4 0 0" fill="url(#gardenLeaf)"/>
        <path d="M0 0 Q10 -10 29 -17" stroke="#e9f8bc" fill="none"/>
      </g>
      <g id="gardenBlossom" fill="#ffceb9">
        <circle cy="-4" r="3.6"/><circle cx="4" cy="-1" r="3.6"/>
        <circle cx="-4" cy="-1" r="3.6"/><circle cx="2.5" cy="3" r="3.6"/>
        <circle cx="-2.5" cy="3" r="3.6"/><circle r="2.4" fill="#ef9537"/>
      </g>
    </defs>
    <rect width="480" height="135" fill="url(#gardenSky)"/>
    <g transform="translate(${moon} 41)">
      <circle r="48" fill="url(#gardenGlow)"/>
      <path d="M4-15A16 16 0 1 0 15 7A15 15 0 0 1 4-15" fill="#ffedb4"/>
    </g>
    ${stars.map((index) => gardenStar(index, elapsed - 1)).join("")}
    <path d="M0 90Q56 50 140 92T324 88T480 75V140H0" fill="#265156"/>
    <path d="M0 74Q110 125 176 107T301 111Q382 120 480 82V140H0" fill="#173d40"/>
    <path d="M0 119Q97 104 187 125T480 112V260H0" fill="url(#gardenSoil)"/>
    <path d="M0 119Q97 104 187 125T480 112" fill="none" stroke="#7ca775" stroke-width="5"/>
    <rect y="140" width="480" height="120" fill="url(#gardenGrain)"/>
    ${growth ? gardenRoots(growth) : ""}
    ${gardenTree(days, leaves)}
    ${gardenKernel(leaves ? Math.max(30, days) : days)}
  </svg>`;
}

const gardenStages = [
  [0, "Seed in the soil"],
  [1, "Swelling seed"],
  [3, "First crack"],
  [5, "Opening seed"],
  [7, "First root"],
  [14, "Spreading roots"],
  [21, "First shoot"],
  [30, "First leaves"],
  [50, "Sapling"],
  [80, "First branches"],
  [120, "Young tree"],
  [180, "Full canopy"],
  [240, "Flower buds"],
  [300, "First flowers"],
  [365, "Full bloom"],
];
function gardenStage(days) {
  return gardenStages.findLast(([start]) => days >= start);
}

function renderGarden(journey) {
  const { stars, elapsed, total, finish, growthDays } = journey;
  const count = stars.length;
  const earlyLeaves = journey.levelLeaves && count < 30;
  const [start, title] = gardenStage(earlyLeaves ? 30 : count);
  const next = gardenStages.find(([day]) => day > start);
  $("gardenTitle").textContent = title;
  $("gardenDays").textContent = count + (count === 1 ? " day logged" : " days logged");
  const slider = $("gardenSlider");
  const current = Math.min(365, growthDays);
  const fraction = current / 365;
  $("gardenMarker").style.left = `calc(${fraction * 100}% + ${7 - 14 * fraction}px)`;
  function preview(days) {
    const actual = days === current;
    const label = actual ? "Current" : days < current ? "Earlier preview" : "Future preview";
    const leaves = days >= current ? journey.levelLeaves : 0;
    const stage = gardenStage(leaves ? Math.max(30, days) : days);
    $("gardenPreview").textContent = `${label} · Day ${days} · ${stage[1]}`;
    slider.ariaValueText = $("gardenPreview").textContent;
    $("gardenReset").disabled = actual;
    $("gardenScene").innerHTML = gardenScene(journey, actual ? growthDays : days, leaves);
  }
  slider.oninput = () => preview(Number(slider.value));
  $("gardenReset").onclick = () => {
    slider.value = current;
    preview(current);
  };
  $("gardenReset").onclick();
  $("gardenMilestone").textContent = next ? "Next · " + next[1] : "Full bloom";
  const left = next ? next[0] - count : 0;
  $("gardenLevel").textContent = next
    ? left + (left === 1 ? " more logged day" : " more logged days")
    : "All stages reached";
  const base = earlyLeaves ? 0 : start;
  $("gardenFill").style.width = (next ? ((count - base) / (next[0] - base)) * 100 : 100) + "%";
  $("gardenHint").textContent =
    "One star per date with activity or Care. " +
    (earlyLeaves
      ? "Your level unlocked early leaves."
      : growthDays < 30
        ? "Level 1 also unlocks leaves early."
        : "The green mark shows your current stage.");
  $("gardenFinish").textContent = "Finish · " + finish;
  const remaining = total - elapsed;
  $("gardenRemaining").textContent = remaining
    ? remaining + (remaining === 1 ? " day left" : " days left")
    : gameDay() === JOURNEY_END
      ? "Final day"
      : "Journey ended";
}
