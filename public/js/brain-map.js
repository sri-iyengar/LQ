"use strict";

// Hand-drawn side profile. Coordinates are for the illustration only.
const brainNodes = {
  planning: [130, 173, 23, 151, "Planning", "#ffbf77"],
  attention: [246, 97, 119, 39, "Attention", "#f5ce80"],
  reasoning: [232, 169, 36, 95, "Reasoning", "#d6a6ff"],
  movement: [368, 118, 398, 39, "Movement", "#87d9ff"],
  vision: [494, 219, 620, 162, "Vision", "#a4adff"],
  language: [207, 247, 68, 329, "Language", "#fa9cb1"],
  memory: [325, 230, 248, 379, "Memory", "#69ead3"],
  balance: [425, 306, 560, 340, "Balance", "#99e3a1"],
};
const brainOutline =
  "M95 239 Q61 224 74 193 Q57 153 99 131 Q109 92 157 90 Q179 57 221 67 Q251 41 293 62 Q340 41 374 74 Q421 64 445 99 Q486 99 502 143 Q544 158 537 196 Q563 235 526 257 Q512 284 454 270 Q411 288 363 268 Q333 277 303 281 Q262 318 226 296 Q183 307 164 257 Q120 270 95 239Z";
const brainFolds = [
  "M98 131 Q118 111 141 128 T187 124 Q212 108 195 88 M141 128 Q134 140 117 142",
  "M157 90 Q146 112 170 107 M221 67 Q207 95 225 119 Q241 148 211 155 T175 193",
  "M293 62 Q314 82 285 103 Q262 122 284 153 T268 184 M278 89 Q251 90 262 63",
  "M374 74 Q333 84 335 122 Q336 144 310 158 M319 106 Q298 122 310 133",
  "M445 99 Q441 129 409 135 T373 163 Q348 179 325 164 M404 93 Q390 105 399 118",
  "M502 143 Q462 134 449 169 T397 184 Q388 167 404 155",
  "M537 196 Q519 176 498 189 Q475 204 459 193 M481 156 Q462 180 494 172",
  "M526 257 Q506 234 469 250 T429 234 Q436 207 457 217 M479 230 Q454 217 466 205",
  "M74 193 Q106 172 95 154 M95 239 Q98 215 130 221 T171 210 Q213 175 266 195 Q311 210 354 184",
  "M157 159 Q177 134 197 144 M111 203 Q143 186 155 207",
  "M164 257 Q163 224 190 221 M226 296 Q249 282 234 257 T252 212 M187 271 Q209 291 220 269",
  "M303 281 Q305 254 277 249 T274 219 M255 283 Q251 264 272 267",
  "M363 268 Q343 247 366 229 T397 206 Q407 191 425 207 M386 250 Q418 226 401 221",
];
// Merge only adjacent pairs from the same quest. Shared links are undirected.
function brainLinks(paths) {
  const edges = new Map();
  const used = new Map();
  for (const { route, practiced, parent, tag, dates } of paths) {
    for (let i = 1; i < route.length; i++) {
      const from = route[i - 1],
        to = route[i];
      const key = [from, to].sort().join("-");
      if (!edges.has(key))
        edges.set(key, {
          from,
          to,
          uses: 0,
          dates: new Set(),
          bend: i === 1 ? -65 : 34,
        });
      if (!practiced && tag) edges.get(key).studyPreview = true;
      if (practiced) {
        // Several modes of Study share one parent in All quests.
        if (!used.has(key)) used.set(key, new Set());
        const owners = used.get(key);
        owners.add(parent ?? route);
        edges.get(key).uses = owners.size;
        for (const date of dates || []) edges.get(key).dates.add(date);
      }
    }
  }
  return [...edges.values()];
}

// The ring follows the same inclusive calendar as the garden. Practice totals
// remain independent of the journey boundaries and include earlier backfills.
function practiceRing(days, date) {
  const { start, total, end } = journeyDates();
  const index = activeDistance(date, start);
  const selected = index >= 0 && index < total;
  const dots = [];
  const point = (i) => {
    const angle = (2 * Math.PI * i) / total;
    return `cx="${(320 + 345 * Math.sin(angle)).toFixed(2)}" cy="${(202 - 230 * Math.cos(angle)).toFixed(2)}"`;
  };
  // Bound decorative work for imported games with unusually long timelines.
  const stride = Math.max(1, Math.ceil(total / 740));
  for (let i = 0; i < total; i += stride)
    dots.push(`<circle ${point(i)} r="1.6" fill="#425565"/>`);
  for (const d of days.keys()) {
    if (d < start || d > end || d > date) continue;
    dots.push(
      `<circle class="practice-dot" ${point(activeDistance(d, start))} r="2.3" fill="#83ead1" stroke="#101b26" stroke-width=".55"><title>${d}</title></circle>`,
    );
  }
  if (selected) {
    // Point at the date from inside the ellipse without covering adjacent days.
    const angle = (2 * Math.PI * index) / total;
    const x = 320 + 345 * Math.sin(angle),
      y = 202 - 230 * Math.cos(angle);
    dots.push(
      `<path transform="translate(${x} ${y}) rotate(${(360 * index) / total})" d="M0 4 L6 15 H-6 Z" fill="#ffcd78"/>`,
    );
  }
  const label = recoveryDay(date) ? "Recovery Day" : selected ? `Day ${index + 1} of ${total}` : date;
  return { label, svg: dots.join("") };
}

function practiceSessions(date, ids, groups) {
  const entries = state.logs.filter(
    (l) =>
      ids.has(l.activity) &&
      l.date === date &&
      isBrainPractice(l, date) &&
      (!groups || groups.has(l.study || "")),
  );
  // Timed journaling also creates a completion record for the same date.
  const timed = new Set(
    entries.filter((l) => l.journalTime).map((l) => l.activity),
  );
  return entries.filter((l) => !l.journal || !timed.has(l.activity));
}

function renderPracticeMap(paths, days, date, combined, ids, groups) {
  const ring = practiceRing(days, date);
  $("brainArt").innerHTML = brainDrawing(paths, days.size, combined, ring.svg);
  $("brainDaySummary").textContent =
    ring.label +
    " · " +
    days.size +
    (days.size === 1 ? " practice day" : " practice days");
  const sessions = practiceSessions(date, ids, groups);
  const names = new Map(state.activities.map((a) => [a.id, a.name]));
  const labels = sessions.map((l) => {
    const name = l.study ? studyLabel(l.study) : names.get(l.activity);
    const amount = l.steps
      ? fmt(l.steps) + " steps"
      : l.journal
        ? "Completed"
        : l.minutes + " min";
    return esc(name + " · " + amount);
  });
  const count = labels.length;
  $("brainSessionDots").innerHTML =
    `<span>${count} ${count === 1 ? "session" : "sessions"} on ${date}</span>
    <span class="session-beads" aria-hidden="true">${labels.map((label) => `<i title="${label}"></i>`).join("")}</span>`;
  $("brainSessionList").innerHTML =
    labels.map((label) => `<div>${label}</div>`).join("") ||
    "No matching practice logged.";
}

// A visual scale only. No XP or skill calculations depend on it.
function practiceWidth(n) {
  return 1.8 + (4.2 * Math.log(Math.max(1, Math.min(n, 100)))) / Math.log(100);
}

function brainDrawing(paths, count, combined = false, ring = "") {
  const route = [
    ...new Set(
      paths.filter((p) => !combined || p.practiced).flatMap((p) => p.route),
    ),
  ];
  const segments = brainLinks(paths).map(
    ({ from, to, uses, bend, studyPreview, dates }) => {
      const [a, b] = brainNodes[from],
        [x, y] = brainNodes[to];
      const cx = (a + x) / 2,
        cy = (b + y) / 2 + bend;
      // Offset the dotted preview perpendicular to a lit path with the same endpoints.
      const scale = 21 / Math.hypot(x - a, y - b);
      const preview =
        studyPreview && uses
          ? `M${a} ${b} Q${cx - (y - b) * scale} ${cy + (x - a) * scale} ${x} ${y}`
          : "";
      return {
        uses,
        width: practiceWidth(dates.size),
        title:
          brainNodes[from][4] +
          " – " +
          brainNodes[to][4] +
          " · " +
          dates.size +
          (dates.size === 1 ? " day" : " days"),
        studyPreview,
        preview,
        d: `M${a} ${b} Q${cx} ${cy} ${x} ${y}`,
      };
    },
  );
  const links = segments
    .map(
      (
        { d, uses, studyPreview, preview, width, title },
        i,
      ) => `${preview ? `<path d="${preview}" class="study-preview"/>` : ""}
    <path d="${d}" class="brain-link ${uses > 1 ? "shared" : uses ? "used" : studyPreview ? "study-preview" : "preview"}" ${uses ? `style="stroke-width:${width}"` : ""}><title>${title}</title></path>
    ${uses ? `<path d="${d}" class="brain-flow" style="animation-delay:-${(i * 1.7) % 5}s"/>` : ""}`,
    )
    .join("");
  const nodes = Object.entries(brainNodes)
    .map(([key, [x, y, tx, ty, name, color]]) => {
      const active = route.includes(key),
        lit = active && count;
      return `<g style="color:${active ? color : "#849aaa"}">
      <path d="M${x} ${y} L${(x + tx) / 2} ${ty + 9} H${tx}" fill="none" stroke="currentColor" opacity=".6"/>
      <text x="${tx}" y="${ty}" text-anchor="${tx > x ? "end" : "start"}" fill="currentColor" font-size="17" font-weight="600">${name}</text>
      ${lit ? `<circle cx="${x}" cy="${y}" r="33" fill="currentColor" opacity=".28" filter="url(#brainGlow)"/>` : ""}
      <circle cx="${x}" cy="${y}" r="${active ? 13 : 6}" stroke="currentColor" stroke-width="1.5" fill="#142730"/>
      ${active ? `<circle cx="${x}" cy="${y}" r="7" fill="${lit ? "currentColor" : "none"}" stroke="currentColor"/>` : ""}
    </g>`;
    })
    .join("");
  return `<svg viewBox="-36 -39 712 482" role="img" aria-label="${route.join(", ") || "Quest preview"} · ${count} practice days" class="${combined ? "combined" : ""}">
    <defs>
      <linearGradient id="brainTint" x2=".45" y2="1"><stop stop-color="#274351"/><stop offset="1" stop-color="#122332"/></linearGradient>
      <filter id="brainGlow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="10"/></filter>
    </defs>
    <g class="practice-ring">${ring}</g>
    <g fill="url(#brainTint)" stroke="#719ca8" stroke-width="2">
      <path d="M319 254 Q364 304 363 362 L393 366 Q372 311 407 263Z"/>
      <path d="M346 264 C389 362 496 361 497 263Z"/>
      <path d="${brainOutline}"/>
    </g>
    <g fill="none" stroke-linecap="round" stroke="#78a3ae" opacity=".58" stroke-width="2.5">
      ${brainFolds.map((d) => `<path d="${d}"/>`).join("")}
      ${[0, 8, 16, 24].map((n) => `<path d="M${370 + n} ${280 + n} q55 38 98 -2"/>`).join("")}
    </g>
    <g fill="none">${links}</g>${nodes}
  </svg>`;
}
