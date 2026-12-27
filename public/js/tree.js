"use strict";
// Garden art uses the same coordinates for the actual tree and timeline previews.
function growthBetween(frame, start, end) {
  return Math.max(0, Math.min(1, (frame - start) / (end - start)));
}

function gardenKernel(frame) {
  const crack = growthBetween(frame, 2, 6);
  const size = 1 + 0.3 * growthBetween(frame, 0, 4) - 0.95 * growthBetween(frame, 10, 90);
  return `<g transform="translate(240 155) rotate(-25) scale(${size})">
    <circle r="52" fill="url(#gardenGlow)"/>
    <path d="M-22 0Q-18-24 25-6Q15 22-11 14Q-22 11-22 0" fill="url(#gardenSeed)" stroke="#ffca72" stroke-width="1.5"/>
    <path d="M-16-3Q-8-12 13-7" stroke="#fff0b9" stroke-width="2" fill="none"/>
    <g stroke="#583022" fill="none">
      <path d="M4-13L0-4 5 0-3 4 0 15" stroke-width="${0.7 + crack * 1.8}" pathLength="1" stroke-dasharray="${crack} 1"/>
      <path d="M0-4L-4-2 -6-5 -11-2" pathLength="1" stroke-dasharray="${growthBetween(frame, 3, 6)} 1"/>
      <path d="M-3 4L4 7 8 4 12 5" pathLength="1" stroke-dasharray="${growthBetween(frame, 5, 9)} 1"/>
    </g>
    ${frame ? '<path d="M-14-10Q-20-16-12-22Q-4-13-14-10" fill="#baf8ff"/>' : ""}
  </g>`;
}

function gardenTree(frame) {
  if (frame < 21) return "";
  const grow = (a, b) => growthBetween(frame, a, b);
  const height = 15 + 64 * grow(21, 50) + 68 * grow(50, 120) + 34 * grow(120, 180);
  const wood = grow(50, 180);
  const bark = frame < 70 ? "#97ca73" : "#c69262";
  const width = 2 + wood * 8;
  const crown = [];
  const limbs = [],
    foliageLayers = [];
  // Leaves unfurl in pairs along the growing stem.
  for (let i = 0; i < 8; i++) {
    const size = grow(29 + i * 6, 37 + i * 6) * (1 - 0.65 * wood);
    if (!size) continue;
    const side = i % 2 ? 1 : -1;
    crown.push(
      `<use href="#gardenBlade" transform="translate(-2 ${-height * (1 - i * 0.09)}) scale(${side * size} ${size})"/>`,
    );
  }
  // Each branch forks into sprays of leaves. Uneven spacing keeps the silhouette organic.
  for (let i = 0; i < 12; i++) {
    const start = 79 + i * 6;
    const length = grow(start, start + 35);
    if (!length) continue;
    const side = i % 2 ? 1 : -1;
    // Shorter inner branches fill the middle of the crown as it matures.
    const inner = [2, 5, 8, 9].includes(i);
    const span = inner ? 34 + 13 * Math.cos(i * 2) : 91 + 23 * Math.sin(i * 0.34) - i * 5;
    const x = side * length * span;
    const y = -height * (0.32 + i * 0.05 + 0.04 * Math.sin(i * 4));
    const tip = y - length * (36 + 14 * Math.sin(i * 5));
    const thick = length * (1 + 3 * wood * (1 - i / 15));
    const bend = y - length * (12 + 10 * Math.sin(i * 3.7));
    const foliage = grow(start + 10, 180);
    if (foliage)
      foliageLayers.push(
        `<ellipse cx="${x}" cy="${tip}" rx="${42 * foliage}" ry="${25 * foliage}" fill="${i % 2 ? "#286251" : "#347459"}"/>`,
      );
    limbs.push(
      `<path d="M0 ${y + thick} Q${x * 0.72} ${bend} ${x} ${tip} Q${x * 0.58} ${bend - 5 * length} 0 ${y - thick}Z" fill="${bark}"/>`,
    );
    for (let k = 0; k < 5; k++) {
      const angle = k * 2.4 + i;
      const tx = x + Math.cos(angle) * 29 * length;
      const ty = tip + Math.sin(angle) * 12 * length;
      const scale =
        length * (0.1 + 0.9 * grow(start + 12 + k * 4, 220)) * (1 + 0.15 * Math.cos(angle));
      limbs.push(
        `<path d="M${x} ${tip} L${tx} ${ty}" stroke="${bark}" stroke-width="${length * 1.7}"/>`,
      );
      const bud = grow(239 + ((i * 5 + k) % 45), 299);
      const bloom = grow(299 + ((i * 5 + k) % 55), 365);
      crown.push(`<g transform="translate(${tx} ${ty})">
        <g class="garden-sway" style="animation-delay:-${i % 5}s">
          <use href="#gardenBlade" transform="rotate(${angle * 57}) scale(${scale * 0.78})"/>
          <use href="#gardenBlade" transform="rotate(${angle * 57 + 125}) scale(${scale * 0.56})"/>
          ${bud ? `<circle r="${1 + bud * 2}" fill="#ffac97"/>` : ""}
          ${bloom ? `<use href="#gardenBlossom" transform="scale(${0.25 + bloom * 0.8})"/>` : ""}
        </g>
      </g>`);
    }
  }
  return `<g transform="translate(240 133)">
    <path d="M0 37 Q-4 14 0 0" stroke="${bark}" stroke-width="4" fill="none"/>
    ${limbs.join("")}
    ${foliageLayers.join("")}
    <path d="M${-width * 1.6} 0 C${-width * 0.25} ${-height * 0.35} ${-width * 2} ${-height * 0.55} 0 ${-height}
      C${-width * 0.6} ${-height * 0.48} ${width} ${-height * 0.3} ${width * 1.7} 0Z" fill="${bark}"/>
    <path d="M0 0 Q${width * 0.25} ${-height * 0.3} 0 ${-height}" fill="none" stroke="#ffda90" stroke-width="1.5"/>
    ${crown.join("")}
    ${
      frame >= 180
        ? `<g class="garden-bird">
      <path fill="#ebb16d" d="M-6 -5L-18 -10L-8 -2Q4 4 7 -6L11 -8L7 -9Q4 -17 -2 -9Z"/>
      <circle cx="4" cy="-9" r="1.2" fill="#192936"/>
      <path fill="#884e37" d="M1 -6Q-3 1 -11 -6Q-5 -9 1 -6"/>
    </g>`
        : ""
    }
  </g>`;
}
