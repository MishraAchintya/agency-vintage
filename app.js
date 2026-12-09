const { DATA, BANDS, PLAN, STRENGTH, DEC_LEFT } = window.DASH;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SHOW_FROM = Date.UTC(2026, 3, 1);
const GROUPS = [
  { id: "new", label: "New Core", hint: "Noida, Creditron", agencies: ["Noida", "Creditron"] },
  { id: "existing", label: "Existing Core", hint: "Gurugram, South", agencies: ["Gurugram", "South"] },
  { id: "Callflex", label: "Callflex", hint: "", agencies: ["Callflex"] },
  { id: "DI", label: "DI", hint: "", agencies: ["DI"] },
  { id: "Prolynk", label: "Prolynk", hint: "", agencies: ["Prolynk"] },
];
const SERIES = ["#5A6CC0", "#E8C030", "#C85898", "#0D855A", "#C06028", "#7B64B8", "#C04848"];
const DASHES = ["", "5 3", "1.4 2.2", "6 2 1.2 2", "3 2", "8 2 1.2 2 1.2 2", "2 2.2"];
const STACK = ["#C04848", "#E8C030", "#E8A0C4"];
const STACK_NAMES = ["More than 90", "30 to 90", "Under 30"];
const TENURE = [
  { label: "More than 90 days", color: "#2f6fed" },
  { label: "30 to 90 days", color: "#e07a1f" },
  { label: "Under 30 days", color: "#2f9e6b" },
];

const state = {
  view: "mom",
  panel: "vintage",
  agency: DATA[0].name,
  openKey: null,
  groups: GROUPS.map((group) => group.id),
  focus: null,
  hover: null,
  bar: null,
  filterOpen: false,
};

function esc(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");
}
function stamp(at) {
  const [day, mon, year] = at.split(" ");
  return Date.UTC(Number(year), MONTHS.indexOf(mon), Number(day));
}
function pct(left, hired) {
  if (!hired) return "—";
  const text = ((left / hired) * 100).toFixed(1);
  return `${text.endsWith(".0") ? text.slice(0, -2) : text}%`;
}
function ofPhrase(left, base) {
  if (!base) return "—";
  return `${left} of ${base} (${pct(left, base)})`;
}
function labelPct(value) {
  const text = value.toFixed(1);
  return `${text.endsWith(".0") ? text.slice(0, -2) : text}%`;
}
function monthName(at) {
  return at.split(" ")[1];
}
function shortAt(at, withYear) {
  const parts = at.split(" ");
  if (at.startsWith("8 Dec")) return withYear ? "8 Dec ’26" : "8 Dec";
  return withYear ? `${parts[1]} ’${parts[2].slice(2)}` : parts[1];
}
function whenLabel(from, to) {
  const toToday = to.startsWith("8 Dec");
  if (from === to) return toToday ? "8 Dec, today" : `End of ${monthName(from)}`;
  if (toToday) return `End of ${monthName(from)} through today`;
  return `End of ${monthName(from)} to ${monthName(to)}`;
}
function planFor(name, at) {
  const parts = at.split(" ");
  const month = MONTHS.indexOf(parts[1] || "");
  const year = parts[2] || "";
  if (month < 0 || !year) return null;
  const value = PLAN[name] && PLAN[name][`${year}-${String(month + 1).padStart(2, "0")}`];
  return value == null ? null : value;
}
function meter(ratio, width) {
  const clamped = Math.max(0, Math.min(1, ratio));
  return `<div class="meter" style="width:${width}px"><i style="width:${Math.round(clamped * 100)}%"></i></div>`;
}
function agencyBy(name) {
  return DATA.find((item) => item.name === name) || DATA[0];
}
function calendarOf(agency) {
  const totals = new Map();
  agency.vintages.forEach((vintage) => {
    vintage.path.forEach((point) => {
      const current = totals.get(point.at) || { hired: 0, left: 0, still: 0 };
      current.hired += point.hired;
      current.left += point.left;
      current.still += point.still;
      totals.set(point.at, current);
    });
  });
  const dates = [...totals.keys()].sort((a, b) => stamp(a) - stamp(b));
  let prevHired = 0;
  let prevLeft = 0;
  let prevStill = 0;
  return dates.map((at, index) => {
    const row = totals.get(at);
    const hired = row.hired - prevHired;
    const left = row.left - prevLeft;
    const opening = prevStill;
    const prevAt = index > 0 ? dates[index - 1] : null;
    let startedLeft = 0;
    let hiredLeft = 0;
    agency.vintages.forEach((vintage) => {
      const point = vintage.path.find((item) => item.at === at);
      if (!point) return;
      const prev = prevAt ? vintage.path.find((item) => item.at === prevAt) : null;
      if (prev) startedLeft += point.left - prev.left;
      else hiredLeft += point.left;
    });
    const cut = at.startsWith("8 Dec") ? DEC_LEFT[agency.name] : null;
    const extraStarted = cut ? cut.started : 0;
    const extraHired = cut ? cut.hired : 0;
    const extra = extraStarted + extraHired;
    const next = {
      at, opening, hired,
      left: left + extra,
      still: row.still - extra,
      attrition: pct(left + extra, opening + hired),
      startedLeft: startedLeft + extraStarted,
      hiredLeft: hiredLeft + extraHired,
    };
    prevHired = row.hired;
    prevLeft = row.left;
    prevStill = row.still;
    return next;
  });
}
function trendOf(rows) {
  return rows.map((row, index) => {
    const parts = row.at.split(" ");
    const prevYear = index > 0 ? rows[index - 1].at.split(" ")[2] : "";
    const label = row.at.startsWith("8 Dec") ? "8 Dec" : index === 0 || parts[2] !== prevYear ? `${parts[1]} '${parts[2].slice(2)}` : parts[1];
    const base = row.opening + row.hired;
    return {
      at: row.at,
      label,
      started: row.opening ? (row.startedLeft / row.opening) * 100 : null,
      hired: row.hired ? (row.hiredLeft / row.hired) * 100 : null,
      total: base ? (row.left / base) * 100 : null,
    };
  });
}

function linePaths(values, xAt, yAt) {
  const paths = [];
  let path = "";
  values.forEach((value, index) => {
    if (value == null) {
      if (path) paths.push(path);
      path = "";
      return;
    }
    path += `${path ? "L" : "M"}${xAt(index).toFixed(1)} ${yAt(value).toFixed(1)} `;
  });
  if (path) paths.push(path);
  return paths;
}
function areaPaths(values, xAt, yAt, baseline) {
  const paths = [];
  let run = [];
  const flush = () => {
    if (!run.length) return;
    let path = `M${run[0].x.toFixed(1)} ${run[0].y.toFixed(1)}`;
    run.slice(1).forEach((point) => { path += ` L${point.x.toFixed(1)} ${point.y.toFixed(1)}`; });
    path += ` L${run[run.length - 1].x.toFixed(1)} ${baseline.toFixed(1)} L${run[0].x.toFixed(1)} ${baseline.toFixed(1)} Z`;
    paths.push(path);
    run = [];
  };
  values.forEach((value, index) => {
    if (value == null) flush();
    else run.push({ x: xAt(index), y: yAt(value) });
  });
  flush();
  return paths;
}

function seriesSvg(points, values, mode, color, selected) {
  const width = 760;
  const height = 124;
  const pad = { l: 38, r: 12, t: 16, b: 22 };
  const innerW = width - pad.l - pad.r;
  const count = points.length;
  const xAt = (index) => pad.l + (count <= 1 ? innerW / 2 : (index / (count - 1)) * innerW);
  const yAt = (value) => pad.t + (1 - Math.max(0, Math.min(100, value)) / 100) * (height - pad.t - pad.b);
  const baseline = yAt(0);
  let body = "";
  points.forEach((point, index) => {
    if (point.at !== selected) return;
    const left = index === 0 ? pad.l : (xAt(index - 1) + xAt(index)) / 2;
    const right = index === count - 1 ? width - pad.r : (xAt(index) + xAt(index + 1)) / 2;
    body += `<rect x="${left}" y="${pad.t}" width="${Math.max(0, right - left)}" height="${baseline - pad.t}" fill="#ececec"></rect>`;
  });
  [0, 50, 100].forEach((tick) => {
    body += `<line x1="${pad.l}" x2="${width - pad.r}" y1="${yAt(tick)}" y2="${yAt(tick)}" stroke="#ececec"></line>`;
    body += `<text x="${pad.l - 6}" y="${yAt(tick) + 3}" text-anchor="end" fill="#8a8a8a" font-size="9">${tick}%</text>`;
  });
  if (mode === "area") {
    areaPaths(values, xAt, yAt, baseline).forEach((path) => { body += `<path d="${path}" fill="${color}" stroke="none"></path>`; });
  } else {
    linePaths(values, xAt, yAt).forEach((path) => { body += `<path d="${path}" fill="none" stroke="${color}" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round"></path>`; });
    values.forEach((value, index) => {
      if (value == null) return;
      body += `<circle cx="${xAt(index)}" cy="${yAt(value)}" r="2.4" fill="${color}"></circle>`;
      body += `<text x="${xAt(index)}" y="${Math.max(12, yAt(value) - 6)}" text-anchor="middle" fill="${color}" font-size="8">${labelPct(value)}</text>`;
    });
  }
  points.forEach((point, index) => {
    const anchor = index === 0 ? "start" : index === count - 1 ? "end" : "middle";
    body += `<text x="${xAt(index)}" y="${height - 6}" text-anchor="${anchor}" fill="#8a8a8a" font-size="10">${esc(point.label)}</text>`;
    const left = index === 0 ? pad.l : (xAt(index - 1) + xAt(index)) / 2;
    const right = index === count - 1 ? width - pad.r : (xAt(index) + xAt(index + 1)) / 2;
    body += `<rect data-act="open" data-id="${esc(point.at)}" x="${left}" y="${pad.t}" width="${Math.max(0, right - left)}" height="${height - pad.t - pad.b}" fill="transparent" style="cursor:pointer"></rect>`;
  });
  return `<svg viewBox="0 0 ${width} ${height}" width="100%">${body}</svg>`;
}

function strengthHtml(name) {
  const info = STRENGTH[name];
  const counts = info.counts;
  const total = counts[0] + counts[1] + counts[2];
  const parts = TENURE.map((part, index) => ({ ...part, n: counts[index] }));
  return `<div class="strength">
    <div style="font-weight:600">Current strength</div>
    <div class="quiet" style="margin-top:2px">${total} in December. Extras came off the newest people first.</div>
    <div class="bar">${parts.map((part) => part.n ? `<div style="width:${(part.n / total) * 100}%;background:${part.color}"></div>` : "").join("")}</div>
    <div class="parts">${parts.map((part) => `<div><b>${part.n}</b><div><i class="dot" style="background:${part.color}"></i> ${part.label}</div><div class="quiet">${pct(part.n, total)} of the headcount</div></div>`).join("")}</div>
    ${info.note ? `<div class="note">${esc(info.note)}</div>` : ""}
  </div>`;
}

function acquisitionHtml(agency) {
  const opened = agency.vintages.find((item) => item.month === state.openKey) || null;
  const rows = agency.vintages.map((row) => {
    const on = row.month === state.openKey;
    const cells = [row.month, row.hired, row.left, row.still, row.attrition, row.median, row.range];
    return `<tr class="click ${on ? "on" : ""}" data-act="open" data-id="${esc(row.month)}">${cells.map((value, index) => `<td style="font-weight:${on ? 600 : 400}">${index === 4 ? `${esc(value)}${meter(row.hired ? row.left / row.hired : 0, 56)}` : esc(value)}</td>`).join("")}</tr>`;
  }).join("");
  let drill = "";
  if (opened) {
    const groups = [];
    opened.path.forEach((point) => {
      const last = groups[groups.length - 1];
      if (last && last.hired === point.hired && last.left === point.left && last.still === point.still) last.to = point.at;
      else groups.push({ from: point.at, to: point.at, hired: point.hired, left: point.left, still: point.still });
    });
    const blurb = opened.path.length === 1
      ? `${opened.hired} hired in ${opened.month}. ${opened.left} have left, and ${opened.still} stayed.`
      : `By the end of ${monthName(opened.path[0].at)}, ${opened.path[0].left} of the ${opened.hired} had left (${pct(opened.path[0].left, opened.hired)}). Today, ${opened.left} have left (${pct(opened.left, opened.hired)}) and ${opened.still} stayed.`;
    drill = `<div class="drill">
      <div class="stats"><div><b>${opened.hired}</b><span class="quiet">Hired</span></div><div><b>${opened.left}</b><span class="quiet">Gone</span></div><div><b>${opened.still}</b><span class="quiet">Stayed</span></div></div>
      <p class="hint">${esc(blurb)}</p>
      <div class="groups">${groups.map((group) => `<div><div style="font-weight:600">${group.left} of ${group.hired} (${pct(group.left, group.hired)})</div>${meter(group.hired ? group.left / group.hired : 0, 120)}<div class="quiet">${esc(whenLabel(group.from, group.to))}</div><div>${group.still} stayed</div></div>`).join("")}</div>
    </div>`;
  }
  return `${strengthHtml(agency.name)}
    <table>
      <thead><tr>
        <th>Hiring month</th><th>Hired</th><th>Left<small><br>as of today</small></th><th>Stayed<small><br>as of today</small></th>
        <th>Attrition<small><br>as of today</small></th><th>Median age<small><br>days, as of today</small></th><th>Age range<small><br>days, as of today</small></th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>${drill}`;
}

function calendarHtml(agency) {
  const calendar = calendarOf(agency);
  const points = trendOf(calendar);
  const opened = calendar.find((row) => row.at === state.openKey) || null;
  const charts = [
    ["Total", "Everyone there that month", "area", "#e4e4e4", points.map((point) => point.total)],
    ["Started", "Already on the team", "line", "#2f6fed", points.map((point) => point.started)],
    ["Hired", "Joined that month", "line", "#e07a1f", points.map((point) => point.hired)],
  ].map(([title, hint, mode, color, values]) => `<div class="card"><div class="row"><b style="color:${mode === "line" ? color : "inherit"}">${title}</b><span class="quiet">${hint}</span></div>${seriesSvg(points, values, mode, color, state.openKey)}</div>`).join("");
  const rows = calendar.map((row) => {
    const on = row.at === state.openKey;
    const base = row.opening + row.hired;
    const cells = [row.at, row.opening, row.hired, row.left, row.still, row.attrition];
    return `<tr class="click ${on ? "on" : ""}" data-act="open" data-id="${esc(row.at)}">${cells.map((value, index) => `<td style="font-weight:${on ? 600 : 400}">${index === 5 ? `${esc(value)}${meter(base ? row.left / base : 0, 56)}` : esc(value)}</td>`).join("")}</tr>`;
  }).join("");
  let drill = "";
  if (opened) {
    const lines = [
      ["Started", opened.opening, opened.startedLeft],
      ["Hired", opened.hired, opened.hiredLeft],
      ["Total", opened.opening + opened.hired, opened.left],
    ];
    drill = `<div class="drill">
      <div style="font-weight:600;font-size:16px">${esc(monthName(opened.at))}</div>
      <p class="hint">People already on the team, then people who joined this month.</p>
      <table><thead><tr><th>Who</th><th>Left<small><br>of that group</small></th><th>Stayed<small><br>month-end</small></th></tr></thead>
      <tbody>${lines.map(([who, base, gone]) => `<tr class="${who === "Total" ? "on" : ""}"><td>${who}</td><td>${ofPhrase(gone, base)}${meter(base ? gone / base : 0, 88)}</td><td>${base - gone}</td></tr>`).join("")}</tbody></table>
    </div>`;
  }
  return `${strengthHtml(agency.name)}
    <div style="margin-top:18px"><b>Monthly attrition</b><div class="quiet">Percent of each group who left that month. Same months, same 0–100% scale.</div></div>
    ${charts}
    <table><thead><tr><th>Month</th><th>Started<small><br>this month</small></th><th>Hired<small><br>this month</small></th><th>Left<small><br>this month</small></th><th>Stayed<small><br>month-end</small></th><th>Attrition<small><br>this month</small></th></tr></thead><tbody>${rows}</tbody></table>
    ${drill}`;
}

function trendSvg(dates, series) {
  const width = 760;
  const height = 320;
  const pad = { l: 40, r: 16, t: 16, b: 30 };
  const innerW = width - pad.l - pad.r;
  const count = dates.length;
  const xAt = (index) => pad.l + (count <= 1 ? innerW / 2 : (index / (count - 1)) * innerW);
  const yAt = (value) => pad.t + (1 - Math.max(0, Math.min(100, value)) / 100) * (height - pad.t - pad.b);
  const active = series.some((item) => item.name === state.focus) ? state.focus : null;
  const ordered = series.filter((item) => item.name !== active).concat(series.filter((item) => item.name === active));
  let body = "";
  [0, 50, 100].forEach((tick) => {
    body += `<line x1="${pad.l}" x2="${width - pad.r}" y1="${yAt(tick)}" y2="${yAt(tick)}" stroke="#ececec"></line>`;
    body += `<text x="${pad.l - 6}" y="${yAt(tick) + 3}" text-anchor="end" fill="#8a8a8a" font-size="9">${tick}%</text>`;
  });
  ordered.forEach((item) => {
    const on = active === item.name;
    const dim = active != null && !on;
    const stroke = dim ? "#8a8a8a" : item.color;
    body += `<g opacity="${dim ? 0.35 : 1}">`;
    linePaths(item.values, xAt, yAt).forEach((path) => {
      body += `<path d="${path}" fill="none" stroke="${stroke}" stroke-width="${on ? 2.4 : 1.5}" stroke-dasharray="${item.dash}" stroke-linejoin="round" stroke-linecap="round"></path>`;
    });
    item.values.forEach((value, index) => {
      if (value == null) return;
      body += `<circle cx="${xAt(index)}" cy="${yAt(value)}" r="${on ? 2.6 : 1.8}" fill="${stroke}"><title>${esc(item.name)} ${labelPct(value)}</title></circle>`;
    });
    body += `</g>`;
  });
  if (state.hover != null) {
    body += `<line x1="${xAt(state.hover)}" x2="${xAt(state.hover)}" y1="${pad.t}" y2="${height - pad.b}" stroke="#8a8a8a"></line>`;
  }
  dates.forEach((at, index) => {
    const labels = [];
    series.forEach((item) => {
      const value = item.values[index];
      if (value == null) return;
      labels.push({ key: item.name, color: item.color, text: labelPct(value), y: yAt(value) - 7 });
    });
    labels.sort((a, b) => a.y - b.y);
    const ys = labels.map((item) => item.y);
    for (let i = 1; i < ys.length; i += 1) if (ys[i] < ys[i - 1] + 9) ys[i] = ys[i - 1] + 9;
    if (ys.length) {
      const over = ys[ys.length - 1] - (height - 22);
      if (over > 0) ys.forEach((_, i) => { ys[i] -= over; });
      const under = 10 - ys[0];
      if (under > 0) ys.forEach((_, i) => { ys[i] += under; });
    }
    const anchor = index === 0 ? "start" : index === count - 1 ? "end" : "middle";
    labels.forEach((label, i) => {
      body += `<text x="${xAt(index)}" y="${ys[i]}" text-anchor="${anchor}" fill="${label.color}" font-size="8" stroke="#fff" stroke-width="2" paint-order="stroke">${label.text}</text>`;
    });
    const left = index === 0 ? pad.l : (xAt(index - 1) + xAt(index)) / 2;
    const right = index === count - 1 ? width - pad.r : (xAt(index) + xAt(index + 1)) / 2;
    body += `<rect data-hover="${index}" x="${left}" y="${pad.t}" width="${Math.max(0, right - left)}" height="${height - pad.t - pad.b}" fill="transparent"></rect>`;
  });
  dates.forEach((at, index) => {
    const parts = at.split(" ");
    const prevYear = index > 0 ? dates[index - 1].split(" ")[2] : "";
    const label = at.startsWith("8 Dec") ? "8 Dec" : index === 0 || parts[2] !== prevYear ? `${parts[1]} '${parts[2].slice(2)}` : parts[1];
    const anchor = index === 0 ? "start" : index === count - 1 ? "end" : "middle";
    body += `<text x="${xAt(index)}" y="${height - 8}" text-anchor="${anchor}" fill="#8a8a8a" font-size="10">${esc(label)}</text>`;
  });
  let tip = "";
  if (state.hover != null) {
    const rows = series.map((item) => ({ name: item.name, color: item.color, value: item.values[state.hover] })).sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
    const side = state.hover > count / 2 ? "left:48px" : "right:16px";
    tip = `<div class="tip" style="top:44px;${side}"><b>${esc(shortAt(dates[state.hover], true))}</b>${rows.map((row) => `<div style="display:flex;justify-content:space-between;gap:16px;margin-top:4px"><span style="color:${row.color}"><i class="dot" style="background:${row.color}"></i> ${esc(row.name)}</span><span>${row.value == null ? "—" : labelPct(row.value)}</span></div>`).join("")}</div>`;
  }
  const legend = series.map((item) => {
    const on = active === item.name;
    const dim = active != null && !on;
    return `<button class="legend-btn" data-act="focus" data-id="${esc(item.name)}" style="color:${item.color};opacity:${dim ? 0.35 : 1};font-weight:${on ? 600 : 500}"><svg width="18" height="8"><line x1="0" y1="4" x2="18" y2="4" stroke="${item.color}" stroke-width="${on ? 2.4 : 1.5}" stroke-dasharray="${item.dash}"></line></svg>${esc(item.name)}</button>`;
  }).join("");
  return `<div class="card chart-wrap" data-chart="trend"><div class="legend-row">${legend}</div><div class="hint">${active ? `${esc(active)} is selected. Select it again to show every agency.` : "Hover a month to compare every agency. Select one to bring its line forward."}</div>${tip}<svg viewBox="0 0 ${width} ${height}" width="100%" data-chart="trend">${body}</svg></div>`;
}

function vintageSvg(name) {
  const rows = (BANDS[name] || []).filter((row) => stamp(row[0]) >= SHOW_FROM).sort((a, b) => stamp(a[0]) - stamp(b[0]));
  if (!rows.length) return "";
  const count = rows.length;
  const pad = { l: 40, r: 16, t: 32, b: 28 };
  const width = Math.max(720, pad.l + pad.r + count * 76);
  const height = 286;
  const plotH = height - pad.t - pad.b;
  const slot = (width - pad.l - pad.r) / count;
  const barW = Math.max(14, Math.min(36, slot * 0.42));
  const plans = rows.map((row) => planFor(name, row[0]));
  const peak = Math.max(1, ...rows.map((row) => row[1] + row[2] + row[3]), ...plans.map((value) => value || 0));
  const step = peak <= 40 ? 10 : peak <= 100 ? 20 : 25;
  const yMax = Math.max(step, Math.ceil((peak * 1.22) / step) * step);
  const yAt = (value) => pad.t + (1 - value / yMax) * plotH;
  const runs = [];
  plans.forEach((plan, index) => {
    if (plan == null) return;
    const last = runs[runs.length - 1];
    if (last && last.plan === plan && last.to === index - 1) last.to = index;
    else runs.push({ plan, from: index, to: index });
  });
  let body = "";
  for (let tick = 0; tick <= yMax; tick += step) {
    body += `<line x1="${pad.l}" x2="${width - pad.r}" y1="${yAt(tick)}" y2="${yAt(tick)}" stroke="#ececec"></line><text x="${pad.l - 4}" y="${yAt(tick) + 3}" text-anchor="end" fill="#8a8a8a" font-size="8">${tick}</text>`;
  }
  rows.forEach((row, index) => {
    const total = row[1] + row[2] + row[3];
    const cx = pad.l + slot * index + slot / 2;
    let top = yAt(0);
    [row[1], row[2], row[3]].forEach((value, part) => {
      if (!value || !total) return;
      const h = (value / yMax) * plotH;
      top -= h;
      body += `<rect x="${cx - barW / 2}" y="${top}" width="${barW}" height="${h}" fill="${STACK[part]}"></rect>`;
    });
    const year = row[0].split(" ")[2];
    const prevYear = index > 0 ? rows[index - 1][0].split(" ")[2] : "";
    body += `<text x="${cx}" y="${height - 8}" text-anchor="middle" fill="#8a8a8a" font-size="10">${esc(shortAt(row[0], index === 0 || year !== prevYear))}</text>`;
  });
  runs.forEach((run) => {
    const y = yAt(run.plan);
    body += `<line x1="${pad.l + slot * run.from}" x2="${pad.l + slot * (run.to + 1)}" y1="${y}" y2="${y}" stroke="#1c1c1c" stroke-width="1.25" stroke-dasharray="4 3"></line>`;
  });
  rows.forEach((row, index) => {
    const counts = [row[1], row[2], row[3]];
    const total = counts.reduce((sum, value) => sum + value, 0);
    const cx = pad.l + slot * index + slot / 2;
    let top = yAt(0);
    counts.forEach((value, part) => {
      if (!value || !total) return;
      const h = (value / yMax) * plotH;
      const y = top - h;
      top = y;
      if (h < 16) return;
      const share = Math.round((value / total) * 100);
      const fill = part === 0 ? "#fff" : "#1c1c1c";
      const stroke = part === 0 ? STACK[0] : "#fff";
      body += `<text x="${cx}" y="${y + h / 2}" text-anchor="middle" dominant-baseline="middle" fill="${fill}" font-size="9" stroke="${stroke}" stroke-width="2" paint-order="stroke">${value}<tspan font-size="8"> (${share}%)</tspan></text>`;
    });
  });
  runs.forEach((run) => {
    const x = pad.l + slot * (run.from + run.to + 1) / 2;
    body += `<text x="${x}" y="16" text-anchor="middle" fill="#1c1c1c" font-size="11">Plan ${run.plan}</text>`;
  });
  rows.forEach((row, index) => {
    body += `<rect data-bar="${esc(name)}|${index}" x="${pad.l + slot * index}" y="${pad.t}" width="${slot}" height="${plotH}" fill="transparent"></rect>`;
  });
  let tip = "";
  if (state.bar && state.bar.startsWith(`${name}|`)) {
    const index = Number(state.bar.split("|")[1]);
    const row = rows[index];
    if (row) {
      const total = row[1] + row[2] + row[3];
      const plan = plans[index];
      const parts = [
        [STACK_NAMES[2], STACK[2], row[3]],
        [STACK_NAMES[1], STACK[1], row[2]],
        [STACK_NAMES[0], STACK[0], row[1]],
      ];
      const gap = plan == null ? null : total - plan;
      const planText = plan == null ? "" : gap === 0 ? `${plan} · on plan` : gap > 0 ? `${plan} · ${gap} above` : `${plan} · ${Math.abs(gap)} below`;
      const cx = pad.l + slot * index + slot / 2;
      const shift = index > count / 2 ? "transform:translateX(calc(-100% - 10px))" : "transform:translateX(10px)";
      tip = `<div class="tip" style="left:${cx}px;top:36px;${shift};min-width:196px"><b>${esc(name)} · ${esc(shortAt(row[0], true))}</b>${parts.map(([label, color, value]) => {
        const share = total ? Math.round((value / total) * 100) : 0;
        return `<div style="display:flex;justify-content:space-between;gap:16px;margin-top:4px"><span><i class="dot" style="background:${color};border-radius:0"></i> ${label}</span><span>${value} (${share}%)</span></div>`;
      }).join("")}<div style="display:flex;justify-content:space-between;gap:16px;margin-top:6px;padding-top:6px;border-top:1px solid #e4e4e4;font-weight:600"><span>Headcount</span><span>${total}</span></div>${plan == null ? "" : `<div style="display:flex;justify-content:space-between;gap:16px;margin-top:4px;color:#8a8a8a"><span>Planned</span><span>${planText}</span></div>`}</div>`;
    }
  }
  return `<div class="card" style="border-radius:12px"><h2 style="text-align:center;font-size:13px">${esc(name)}</h2><p class="quiet" style="text-align:center">Month-end headcount. The line is planned seats. Hover a month for the full mix.</p><div class="scroll"><div style="position:relative;width:${width}px;margin:0 auto"><svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${body}</svg>${tip}</div></div></div>`;
}

function monthHtml() {
  const picked = state.groups.length ? state.groups : GROUPS.map((group) => group.id);
  const allowed = new Set(GROUPS.filter((group) => picked.includes(group.id)).flatMap((group) => group.agencies));
  const shown = DATA.filter((item) => allowed.has(item.name));
  const calendars = shown.map((item) => ({ name: item.name, rows: calendarOf(item) }));
  const dates = [...new Set(calendars.flatMap((item) => item.rows.map((row) => row.at)))].filter((at) => stamp(at) >= SHOW_FROM).sort((a, b) => stamp(a) - stamp(b));
  const colorOf = new Map(DATA.map((item, index) => [item.name, SERIES[index]]));
  const dashOf = new Map(DATA.map((item, index) => [item.name, DASHES[index]]));
  const series = calendars.map((item) => {
    const byAt = new Map(item.rows.map((row) => [row.at, row.opening + row.hired ? (row.left / (row.opening + row.hired)) * 100 : null]));
    return { name: item.name, color: colorOf.get(item.name), dash: dashOf.get(item.name), values: dates.map((at) => byAt.has(at) && item.rows.some((row) => row.at === at) ? byAt.get(at) : null) };
  });
  const selection = GROUPS.filter((group) => picked.includes(group.id));
  const summary = picked.length === GROUPS.length ? "All agencies" : selection.map((group) => group.label).join(", ");
  const menu = GROUPS.map((group) => {
    const on = picked.includes(group.id);
    return `<button type="button" class="opt" data-act="group" data-id="${group.id}"><span class="box${on ? " on" : ""}">${on ? "✓" : ""}</span><span>${esc(group.label)}</span>${group.hint ? `<small class="quiet">${esc(group.hint)}</small>` : ""}</button>`;
  }).join("");
  let body = "";
  if (state.panel === "trend") {
    const heads = dates.map((at, index) => {
      const year = at.split(" ")[2];
      const prev = index > 0 ? dates[index - 1].split(" ")[2] : "";
      return `<th>${esc(shortAt(at, index === 0 || year !== prev))}</th>`;
    }).join("");
    const table = calendars.map((item) => {
      const color = colorOf.get(item.name);
      const tint = `color-mix(in srgb, ${color} 42%, white)`;
      const cells = dates.map((at) => {
        const row = item.rows.find((point) => point.at === at);
        const value = row && row.opening + row.hired ? row.attrition : "—";
        return `<td style="background:${tint}">${esc(value)}</td>`;
      }).join("");
      return `<tr><td style="text-align:left;font-weight:600;background:${tint}"><i class="dot" style="background:${color}"></i> ${esc(item.name)}</td>${cells}</tr>`;
    }).join("");
    body = `${trendSvg(dates, series)}<div class="same">Same rates</div><div class="hint">Agencies down the side, months across. 8 Dec includes the headcount cut.</div><div class="scroll"><table><thead><tr><th style="text-align:left">Agency</th>${heads}</tr></thead><tbody>${table}</tbody></table></div>`;
  } else {
    const names = selection.flatMap((group) => group.agencies);
    body = `<div class="legend"><span><i class="dot" style="background:#e8a0c4;border-radius:0"></i> Under 30</span><span><i class="dot" style="background:#e8c030;border-radius:0"></i> 30 to 90</span><span><i class="dot" style="background:#c04848;border-radius:0"></i> More than 90</span><span>Planned</span></div>${names.map((name) => vintageSvg(name)).join("")}`;
  }
  const caption = state.panel === "trend"
    ? "From April 2026. Selected agencies on one chart. Percent who left that month. A gap means that agency had not started yet."
    : `${selection.map((group) => group.label).join(", ")}. From April 2026. Column height is that month’s headcount. The line is planned seats. 8 Dec is the December headcount.`;
  return `<div class="subtabs">${[["trend", "Trend"], ["vintage", "Vintage"]].map(([id, label]) => `<button class="tab sub ${state.panel === id ? "on" : ""}" data-act="panel" data-id="${id}">${label}</button>`).join("")}</div>
    <div class="filter ${state.filterOpen ? "open" : ""}"><button class="control" data-act="filter"><strong>Agencies</strong><span class="quiet">${esc(summary)}</span></button><div class="menu">${menu}</div></div>
    <p class="hint">${esc(caption)}</p>${body}`;
}

function render() {
  const agency = agencyBy(state.agency);
  const roster = (agency.name === "Creditron" || agency.name === "Noida") && state.view !== "mom" ? " Creditron and Noida today use the 9 Dec team list." : "";
  const lead = state.view === "acquisition"
    ? "Each row is one hiring month. The numbers are where that class stands today."
    : state.view === "calendar"
      ? "Each row is one month only. Attrition is who left that month, divided by who started the month plus who joined. On 8 Dec, the headcount cut is included, newest people first."
      : "The chart, then the same rates in the table under it. Vintage is who was still there at month end, by days since they joined, with that month’s planned seats as a line.";
  const tabs = [["acquisition", "Acquisition"], ["calendar", "Calendar"], ["mom", "Month end"]].map(([id, label]) => `<button class="tab ${state.view === id ? "on" : ""}" data-act="view" data-id="${id}">${label}</button>`).join("");
  const chips = state.view === "mom" ? "" : `<div class="chips">${DATA.map((item) => `<button class="chip ${item.name === agency.name ? "on" : ""}" data-act="agency" data-id="${esc(item.name)}">${esc(item.name)}</button>`).join("")}</div>`;
  const headline = state.view === "mom" ? "" : `<div class="headline">${esc(agency.name)} — ${agency.still} stayed of ${agency.hired} hired</div>`;
  const body = state.view === "acquisition" ? acquisitionHtml(agency) : state.view === "calendar" ? calendarHtml(agency) : monthHtml();
  document.getElementById("app").innerHTML = `<h1>Attrition as of 8 Dec 2026</h1><p class="lead">${lead}${roster}</p><div class="tabs">${tabs}</div>${chips}${headline}${body}`;
}

document.getElementById("app").addEventListener("click", (event) => {
  const target = event.target.closest("[data-act]");
  if (!target) {
    if (state.filterOpen && !event.target.closest(".filter")) {
      state.filterOpen = false;
      render();
    }
    return;
  }
  const act = target.dataset.act;
  const id = target.dataset.id;
  if (act === "view") { state.view = id; state.openKey = null; state.hover = null; }
  else if (act === "agency") { state.agency = id; state.openKey = null; }
  else if (act === "panel") { state.panel = id; state.hover = null; }
  else if (act === "open") state.openKey = state.openKey === id ? null : id;
  else if (act === "focus") state.focus = state.focus === id ? null : id;
  else if (act === "filter") { state.filterOpen = !state.filterOpen; render(); return; }
  else if (act === "group") {
    const has = state.groups.includes(id);
    if (!(has && state.groups.length === 1)) {
      state.groups = has ? state.groups.filter((item) => item !== id) : state.groups.concat(id);
    }
    state.filterOpen = true;
  } else state.filterOpen = false;
  render();
});
document.getElementById("app").addEventListener("mouseover", (event) => {
  const bar = event.target.closest("[data-bar]");
  if (bar) {
    if (state.bar !== bar.dataset.bar) {
      state.bar = bar.dataset.bar;
      render();
    }
    return;
  }
  if (state.bar) {
    state.bar = null;
    render();
    return;
  }
  const hit = event.target.closest("[data-hover]");
  if (!hit) return;
  const index = Number(hit.dataset.hover);
  if (state.hover === index) return;
  state.hover = index;
  render();
});
document.getElementById("app").addEventListener("mouseleave", (event) => {
  if (event.target.id !== "app" || state.hover == null) return;
  state.hover = null;
  render();
});
render();
