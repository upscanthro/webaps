
"use strict";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)],
  esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    ),
  num = (n) => n.toLocaleString("en-US"),
  pad = (n) => String(n).padStart(2, "0"),
  small = () => innerWidth <= 1000;
const paths = {
  nav: "M3 4H21V20H3Z M9 4V20",
  book: "M12 6Q7 2 2 4V19Q7 17 12 21Q17 17 22 19V4Q17 2 12 6V21",
  search: "M18 10A8 8 0 1 1 2 10A8 8 0 1 1 18 10M16 16L22 22",
  stats: "M4 20V12M12 20V4M20 20V8",
  review: "M6 4L20 12L6 20Z",
  files: "M3 6H10L12 8H21V20H3Z M3 6V4H10L12 6H20V8",
  settings:
    "M3 7H8M13 7H21M3 17H13M18 17H21M8 7a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M13 17a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0",
  star: "M12 3L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z",
  down: "M6 9L12 15L18 9",
};
const icon = (k) =>
  `<svg aria-hidden=true viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width="1.8" stroke-linecap=round stroke-linejoin=round><path d="${paths[k]}"/></svg>`;
for (let [id, k, label, show] of [
  ["navbtn", "nav", "Sections"],
  ["stats", "stats", "Progress", 1],
  ["review", "review", "Review", 1],
  ["files", "files", "Files & backup"],
  ["settings", "settings", "Preferences"],
]) {
  let e = $("#" + id);
  e.innerHTML = icon(k) + (show ? label : "");
  e.title = label;
  e.setAttribute("aria-label", label);
}
$("#logo").innerHTML = icon("book") + "Folio";
$("#lens").innerHTML = icon("search");
$("aside").hidden = small();
const dlg = $("dialog"),
  rd = $("#reader"),
  grid = $("#grid"),
  main = $("main"),
  tip = $("#tip"),
  menu = $("#menu"),
  day = 86400000,
  states = ["New", "Weak", "Partial", "Strong"],
  colors = ["grey", "red", "gold", "ok"],
  symbols = ["○", "×", "−", "✓"],
  legacy = ["empty", "crossed", "neutral", "ticked"];
let timer,
  hover,
  db,
  mode = "",
  data,
  topics = [],
  sections = [],
  scope = -1,
  filter = "All",
  terms = [],
  visible = [],
  cur = -1,
  pin = -1,
  queue,
  undo,
  scrollTimer,
  session,
  hiddenSet,
  importType,
  preview,
  menuId;
const get = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem("folio." + k)) ?? d;
    } catch {
      return d;
    }
  },
  put = (k, v) => {
    try {
      localStorage.setItem("folio." + k, JSON.stringify(v));
      $("#saved").textContent = "Saved locally";
    } catch {
      $("#saved").textContent = "Storage unavailable";
      notify("Storage unavailable. Export a backup before closing.");
    }
  };
let pref = get("prefs", {
    theme: "Daylight",
    cols: 3,
    size: 14,
    read: 17,
    pad: 6,
    width: 510,
    view: "Panel",
    hover: true,
  }),
  records = get("records", {}),
  last = get("last", {}),
  custom = get("custom", []),
  library = new Map();
const manifestURL = new URL("./data/manifest.json", document.baseURI);
const pending = new Map();
let catalog = [],
  subjectToken = 0,
  searchToken = 0;
function notify(s) {
  clearTimeout(timer);
  $("#toast").textContent = s;
  $("#toast").hidden = false;
  timer = setTimeout(() => ($("#toast").hidden = true), 3200);
}
function btn(a, t, c = "", v = "") {
  return `<button class="${c}" data-do="${a}" data-v="${esc(v)}">${t}</button>`;
}
function modal(title, html, kind = "", wide = false) {
  hide();
  mode = kind;
  $("#caption").textContent = title;
  $("#content").innerHTML = html;
  dlg.classList.toggle("wide", wide);
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
function closeModal() {
  holdTime();
  if (dlg.open) dlg.close();
  mode = "";
}
function hide() {
  clearTimeout(hover);
  tip.hidden = menu.hidden = true;
}
function apply() {
  typography();
  document.body.dataset.theme = pref.theme;
  let st = document.documentElement.style;
  for (let k of ["size", "read", "width", "pad", "cols"])
    st.setProperty("--" + k, pref[k] + (k == "cols" ? "" : "px"));
  let theme = custom.find((x) => x.name === pref.theme)?.cssVariables || {};
  for (let [k, n] of Object.entries({
    bg: "bg-page",
    card: "bg-brick",
    ink: "text-body",
    a: "text-link",
    line: "border-brick",
    sub: "text-secondary",
    soft: "bg-settings-dropdown",
  })) {
    let val = theme["--" + n] || theme["--" + k];
    st.removeProperty("--" + k);
    if (typeof val === "string" && CSS.supports("color", val) && !val.includes("var("))
      st.setProperty("--" + k, val);
  }
}
const norm = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, ""),
  plain = (s) =>
    String(s || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  slug = (s) =>
    s
      .trim()
      .replace(/\s+/g, "_")
      .replace(/[^a-zA-Z0-9_-]/g, "");
function safe(html) {
  let el = document.createElement("template");
  el.innerHTML = html;
  for (let n of el.content.querySelectorAll("*")) {
    if (
      !/^(B|I|UL|OL|LI|P|DIV|SPAN|TABLE|THEAD|TBODY|TR|TD|TH|SUB|SUP|BR|STRONG|EM|H[1-6]|BLOCKQUOTE|CODE|PRE|U|HR|MARK|S|SMALL)$/.test(
        n.tagName,
      )
    ) {
      n.replaceWith(document.createTextNode(n.textContent));
      continue;
    }
    for (let a of [...n.attributes]) n.removeAttribute(a.name);
  }
  return el.innerHTML;
}
function check(d) {
  if (
    !d ||
    typeof d.subjectTitle != "string" ||
    !d.subjectTitle.trim() ||
    !Array.isArray(d.sections) ||
    !d.sections.length
  )
    throw Error("Expected a subject title and sections");
  let count = 0;
  d.sections.forEach((s, i) => {
    if (!s || typeof s.sectionTitle != "string" || !Array.isArray(s.topics))
      throw Error("Invalid section " + (i + 1));
    s.topics.forEach((t, j) => {
      if (
        !t ||
        typeof t.topicDisplayTitle != "string" ||
        !t.topicDisplayTitle.trim() ||
        (t.topicDetailHtml != null && typeof t.topicDetailHtml !== "string") ||
        (t.topicHoverSummary != null &&
          typeof t.topicHoverSummary !== "string" &&
          !(
            Array.isArray(t.topicHoverSummary) && t.topicHoverSummary.every((x) => typeof x === "string")
          ))
      )
        throw Error("Invalid topic " + (j + 1) + " in section " + (i + 1));
      count++;
    });
  });
  if (!count) throw Error("No topics found");
}
function index(d) {
  let seen = new Map(),
    seq = new Map();
  topics = [];
  sections = d.sections.map((s, i) => {
    let name = s.sectionTitle,
      n = (seq.get(name) || 0) + 1;
    seq.set(name, n);
    return {
      name,
      i,
      id: JSON.stringify([name, n]),
      list: s.topics.map((t) => {
        let title = t.topicDisplayTitle,
          hint = plain(
            Array.isArray(t.topicHoverSummary)
              ? t.topicHoverSummary
                  .map((v) => v.trim())
                  .filter(Boolean)
                  .join(" · ")
              : t.topicHoverSummary,
          ),
          body = plain(t.topicDetailHtml),
          base = JSON.stringify([d.subjectId || d.subjectTitle, t.topicId ?? t.id ?? title]),
          occ = seen.get(base) || 0;
        seen.set(base, occ + 1);
        let x = {
          raw: t,
          i: topics.length,
          s: i,
          title,
          hint,
          body,
          html: t.topicDetailHtml || "",
          key: base + "#" + occ,
          old: "topicChkState_" + [d.subjectTitle, name, title].map(slug).join("_"),
          text: norm([name, title, hint, body].join(" ")),
        };
        topics.push(x);
        return x;
      }),
    };
  });
}
const rec = (t) => records[t.key] || {},
  status = (t) => rec(t).r || 0,
  due = (t) => status(t) && rec(t).next <= Date.now(),
  save = () => put("records", records),
  key = (k) => k + ":" + data.subjectTitle;
function update(t, obj) {
  records[t.key] = { ...rec(t), ...obj };
  save();
}
function openSubject(d) {
  subjectToken++;
  searchToken++;
  clearTimeout(posTimer);
  clearTimeout(debounce);
  if (data && cur >= 0) remember();
  $("#range").value = "Subject";
  sectionFilter = null;
  returnId = -1;
  tap = null;
  preview = null;
  if (small()) $("aside").hidden = true;
  clearTimeout(scrollTimer);
  data = d;
  index(d);
  scope = -1;
  filter = "All";
  cur = pin = -1;
  rd.hidden = true;
  undo = null;
  terms = [];
  $("#search").value = $("#find").value = "";
  hiddenSet = new Set(get(key("fold"), []));
  session = get(key("session"), null);
  if (session) session = remapSession(session);
  if (session && session.ids.some((id) => !topics[id] || topics[id].key !== session.keys[id]))
    session = null;
  let sel = $("#subjects");
  sel.textContent = "";
  for (let item of catalog.length
    ? catalog
    : [...library.keys()].map((title) => ({ title }))) {
    let o = document.createElement("option");
    o.value = item.title;
    o.textContent = item.label || item.title;
    o.selected = item.title === d.subjectTitle;
    sel.appendChild(o);
  }
  put("active", d.subjectTitle);
  $("h1").textContent = d.subjectTitle;
  $("#sections").textContent = sections.length + " sections";
  let prev = topics.find((t) => t.key === last[d.subjectTitle]);
  if(prev) hiddenSet.delete(sections[prev.s].id);
  returnId = prev?.i ?? -1;
  render();
  main.scrollTop = get(key("y"), 0);
  if(prev && !get(key("y"),0)) locate();
}
function drawNav() {
  let f = norm($("#find").value);
  $("#nav").innerHTML =
    sections
      .filter((s) => norm(s.name + " " + (s.i + 1)).includes(f))
      .map((s) =>
        btn(
          "section",
          `<small>${pad(s.i + 1)}</small><span class=grow>${esc(s.name)}</span><small>${s.list.length}</small>`,
          "plain " + (cur < 0 && scope === s.i ? "on" : ""),
          s.i,
        ),
      )
      .join("") || "No sections found";
  syncNav();
}
function counts(list) {
  return states.map((_, i) => list.filter((t) => status(t) === i).length);
}
function bar(c) {
  let n = c.reduce((a, b) => a + b, 0) || 1;
  return (
    "<div class=bar>" +
    [3, 2, 1]
      .map((i) => `<i style="width:${(100 * c[i]) / n}%;background:var(--${colors[i]})"></i>`)
      .join("") +
    "</div>"
  );
}
function stats() {
  let c = counts(topics),
    n = topics.length - c[0];
  $("#summary").innerHTML =
    `<div class=row><strong class=grow>${Math.round((n / topics.length) * 100)}% covered</strong><small>${num(n)} / ${num(topics.length)} topics</small></div>${bar(c)}<small>${num(c[3])} strong · ${num(c[2])} partial · ${num(c[1])} weak</small>`;
  $("#resume").hidden = !last[data.subjectTitle];
  $("#crumb").textContent =
    scope < 0
      ? sections.length + " sections   /   " + num(topics.length) + " topics"
      : "Section " + pad(scope + 1) + "  /  " + sections[scope].name;
}
function matches(t, f) {
  if (f.startsWith("List · ")) return (rec(t).lists || []).includes(f.slice(7));
  if (f === "Marked") return !!rec(t).marks?.length;
  return (
    f === "All" ||
    states[status(t)] === f ||
    (f === "Due" && due(t)) ||
    (f === "Saved" && rec(t).star) ||
    (f === "Notes" && rec(t).note) ||
    (f === "Viewed" && rec(t).view)
  );
}
function hl(s) {
  if (!terms.length) return esc(s);
  let re = new RegExp(
    "(" + terms.map((a) => a.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&")).join("|") + ")",
    "ig",
  );
  return s
    .split(re)
    .map((a, i) => (i % 2 ? "<mark>" + esc(a) + "</mark>" : esc(a)))
    .join("");
}
function row(t) {
  let r = status(t),
    snippet = "";
  if (terms.length && !terms.every((a) => norm(t.title).includes(a))) {
    let str = t.body + " " + (rec(t).note || "") + " " + t.hint,
      i = norm(str).indexOf(terms[0]);
    if (i >= 0) snippet = "<small>" + hl(str.slice(Math.max(0, i - 26), i + 65)) + "…</small>";
  }
  return `<div class="topic ${t.i === (cur < 0 ? returnId : cur) ? "active" : ""}" id=t${t.i}><button class="plain rate" style="--c:var(--${colors[r]})" data-do=rateMenu data-v=${t.i} title="${states[r]} · Change recall" aria-label="${states[r]} · Change recall for ${esc(t.title)}">${r ? symbols[r] : "<span class=circle></span>"}</button>${btn("topic", hl(t.title) + snippet, "plain title", t.i)}${rec(t).star ? btn("unstar", icon("star"), "plain star", t.i) : ""}</div>`;
}
function render() {
  hide();
  drawNav();
  stats();
  let base = filtered();
  visible = base.filter((t) => matches(t, filter));
  let groups = new Map();
  for (let t of visible) {
    if (!groups.has(t.s)) groups.set(t.s, []);
    groups.get(t.s).push(t);
  }
  toolbar(base);
  searchNotice();

  grid.innerHTML =
    [...groups]
      .map(([i, list]) => {
        let s = sections[i],
          n = list.filter(status).length;
        return `<article><details data-i=${i} ${hiddenSet.has(s.id) ? "" : "open"}><summary><span class=num>${pad(i + 1)}</span><strong class=grow>${hl(s.name)}</strong><small>${n}/${list.length}</small><span class=fold>${icon("down")}</span></summary>${n ? bar(counts(list)) : ""}<div class=topics>${list.map(row).join("")}</div></details></article>`;
      })
      .join("") ||
    "<div><p>No topics match this selection.</p>" + btn("clear", "Show all topics") + "</div>";
  lanes();
  foldLabel();
}
function lanes() {
  fit();
  let n = panel() ? 1 : +getComputedStyle(grid).columnCount || 1,
    cards = [...grid.querySelectorAll("article")];
  if (
    !cards.length ||
    (grid.firstElementChild?.className === "lane" && grid.children.length === Math.min(n, cards.length))
  )
    return;
  let a = Array.from({ length: Math.min(n, cards.length) }, () => {
    let x = document.createElement("div");
    x.className = "lane";
    return x;
  });
  cards
    .sort((x, y) => +x.firstChild.dataset.i - y.firstChild.dataset.i)
    .forEach((el, i) => a[i % a.length].append(el));
  grid.replaceChildren(...a);
}
new ResizeObserver(() => {
  if (data) lanes();
}).observe(main);

grid.addEventListener(
  "toggle",
  (e) => {
    let d = e.target;
    if (!d.isConnected || d.tagName != "DETAILS") return;
    let id = sections[d.dataset.i].id;
    if (hiddenSet.has(id) === !d.open) return;
    hiddenSet[d.open ? "delete" : "add"](id);
    put(key("fold"), [...hiddenSet]);
  },
  true,
);

function simpleInterval(t, r) {
  return [
    0,
    10 / 1440,
    Math.max(1, Math.round((rec(t).gap || 2) * 0.65)),
    Math.min(120, Math.max(3, Math.round((rec(t).gap || 1) * 2.25))),
  ][r];
}
function rate(t, r) {
  let old = pickRating(rec(t)),
    gap = interval(t, r),
    now = Date.now();
  undo = { t, old, at: session?.pos, review: mode === "run" };
  update(t, {
    r,
    gap,
    next: r ? now + gap * day : 0,
    time: now,
    history: [...(old.history || []), [now, r]].slice(-40),
  });
}
function ratings(t, run = false) {
  return (
    '<div class="row ratings">' +
    (run ? [1, 2, 3] : [0, 1, 2, 3])
      .map(
        (r) =>
          `<button data-do="${run ? "grade" : "rate"}" data-v=${r} class="${!run && status(t) === r ? "chosen" : ""}" style="--c:var(--${r ? colors[r] : "sub"})">${symbols[r]} ${states[r]}${run ? "<small>" + delayLabel(interval(t, r)) + "</small>" : ""}</button>`,
      )
      .join("") +
    "</div>"
  );
}
function show(t, keep = false) {
  if (!t) return;
  clearTimeout(posTimer);
  if (!keep && cur >= 0 && cur !== t.i) remember(true);
  hide();
  returnId = t.i;
  $(".topic.active")?.classList.remove("active");
  cur = t.i;
  let y = keep ? $("#reader .scroll")?.scrollTop : 0;
  if (!keep) {
    update(t, { view: Date.now() });
    last[data.subjectTitle] = t.key;
    put("last", last);
    rd.className = preview ?? ({ Full: "full", Popup: "pop" }[pref.view] || "");
    stats();
  }
  rd.hidden = false;
  let r = rec(t),
    idx = queue.indexOf(t);
  rd.innerHTML = `<div class=readerNav><button data-do=syllabus>${icon("nav")} Syllabus</button><button data-do=exit>Topics</button><small class=grow>${esc(sections[t.s].name)}</small></div><div class="row head">${btn("prev", "←", "plain")}<small>${idx + 1} / ${queue.length}</small>${btn("next", "→", "plain")}<span class=grow></span>${btn("star", icon("star"), r.star ? "plain star" : "plain")}${btn("pin", pin === cur ? "Unpin" : pin < 0 ? "Pin" : "Compare", "plain")}${btn("full", rd.className === "full" ? "Panel" : "Full", "plain")}${btn("exit", "✕", "plain")}</div><div class=scroll><div class=inner><div class=eyebrow>${pad(t.s + 1)} · ${esc(sections[t.s].name)}</div><h2>${esc(t.title)}</h2><div class="row wrap">${btn("keywords", "Keywords")}${btn("note", "Personal note" + (r.note ? " •" : ""))}${btn("copy", "Copy")}${btn("less", "A−")}${btn("more", "A+")}</div><div class=hint hidden>${esc(t.hint || "No keywords supplied")}</div><label class=field hidden id=annotation>Personal note<textarea id=memo>${esc(r.note)}</textarea></label><div class=note>${safe(t.html) || "No details supplied."}</div></div></div><div class=foot><div class=row style="margin-bottom:6px"><small class=grow>${r.r ? "Next review · " + new Date(r.next).toLocaleString() : "Rate your recall"}</small>${undo && !undo.review ? btn("undo", "Undo", "plain") : ""}</div>${ratings(t)}</div>`;
  decorate(t);
  $("#reader [data-do=star]").title = "Bookmark (B)";
  $("#reader [data-do=prev]").disabled = idx <= 0;
  $("#reader [data-do=next]").disabled = idx >= queue.length - 1;
  $("#reader .scroll").scrollTop = y || 0;
  lanes();
  syncNav();
  let el = $("#t" + cur);
  if (el) {
    el.classList.add("active");
    if (!keep) {
      locate();
    }
  }
  meter();
  if (!keep) remember();
}
function exit() {
  if (cur < 0) return;
  remember();
  hide();
  tap = null;
  returnId = cur;
  rd.hidden = true;
  rd.className = "";
  preview = null;
  cur = -1;
  if (small()) sidebar.hidden = true;

  lanes();
  syncNav();
  const el = $("#t" + returnId);
  if (!el) {
    searchNotice();
    return;
  }
  el.closest("details").open = true;
  el.classList.add("active");
  el.querySelector(".title").focus({ preventScroll: true });
  const center = () => {
    if (cur < 0 && el.isConnected && el.id === "t" + returnId)
      el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  };
  center();
  requestAnimationFrame(center);
}
function go(i) {
  queue = visible.includes(topics[i]) ? visible.slice() : topics.slice();
  show(topics[i]);
}
function reset(i = -1) {
  exit();
  $("#range").value = i < 0 ? "Subject" : "Section";
  sectionFilter = i < 0 ? null : i;
  scope = i;
  filter = "All";
  terms = [];
  $("#search").value = "";
  if (small()) $("aside").hidden = true;
  if (i >= 0) {
    hiddenSet.delete(sections[i].id);
    put(key("fold"), [...hiddenSet]);
  }
  render();
  main.scrollTop = 0;
}
function field(name, id, opts, value) {
  return `<label class=field>${name}<select id="${id}">${opts.map((v) => `<option ${v == value ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
}
function settings() {
  modal(
    "Reading preferences",
    btn("reading", "Typography, gestures & exam date") +
      field(
        "Theme",
        "theme",
        ["Daylight", "Paper", "Night", "Indigo", ...custom.map((c) => c.name)],
        pref.theme,
      ) +
      field("Reader", "view", ["Panel", "Popup", "Full"], pref.view) +
      field("Maximum columns", "cols", [1, 2, 3, 4, 5, 6], pref.cols) +
      field("Topic size in px", "size", [12, 13, 14, 15, 16, 18], pref.size) +
      field("Row padding in px", "pad", [2, 4, 6, 9, 12], pref.pad) +
      field("Popup width in px", "width", [420, 510, 600, 720, 860], pref.width) +
      `<label><input id=hover type=checkbox ${pref.hover ? "checked" : ""}> Show keyword previews on hover</label><p><label><input id=panelHints type=checkbox ${pref.panelHints !== false ? "checked" : ""}> Also show previews in panel mode</label></p><p><label><input id=follow type=checkbox ${pref.follow ? "checked" : ""}> Auto-follow the active syllabus section</label></p><p class=muted>Double-click a topic to centre its section in the syllabus. Drag either divider to resize. Double-click it to reset.</p>${btn("resetPanes", "Reset both pane widths")}<hr><div class="row wrap">${btn("help", "Shortcuts")}${btn("themes", "Import theme")}${btn("close", "Done", "primary")}</div>`,
    "settings",
  );
}
function progress() {
  let c = counts(topics);
  modal(
    "Progress · " + data.subjectTitle,
    `<h2>${num(topics.filter(due).length)} due today or earlier</h2>${bar(c)}<div class="row wrap">${states.map((s, i) => btn("jump", s + " " + c[i], "", s)).join("")}</div><p>${topics.filter((t) => rec(t).time && new Date(rec(t).time).toDateString() === new Date().toDateString() && status(t)).length} topics rated today · ${topics.filter((t) => rec(t).next > Date.now() && rec(t).next < Date.now() + day * 7).length} due in the next 7 days</p><h3>Recent topics</h3>${
      topics
        .filter((t) => rec(t).view)
        .sort((a, b) => rec(b).view - rec(a).view)
        .slice(0, 5)
        .map((t) => btn("recent", esc(t.title), "plain", t.i))
        .join("") || "<p>Open a topic to start your history.</p>"
    }<hr><div id=metrics></div>`,
    "metrics",
  );
  metrics(false);
}
function builder() {
  modal(
    "Review session",
    (session
      ? btn(
          "continue",
          "Resume session · " + (session.pos + 1) + " of " + session.ids.length,
          "primary",
        ) + "<hr>"
      : "") +
      `<p>${num(visible.length)} topics in the current selection. Use search and filters to narrow it.</p>` +
      field(
        "Include",
        "pool",
        [
          "Due + new",
          "All selected",
          "Due",
          "New",
          "Weak",
          "Partial",
          "Strong",
          "Saved",
          "Weak + partial",
        ],
        filter === "All" ? "Due + new" : "All selected",
      ) +
      field("Session size", "limit", [5, 10, 20, 30, 50, 100, "All"], 20) +
      field("Order", "order", ["Shuffle", "Syllabus", "Earliest due"]) +
      field("Answer", "reveal", [
        "Full answer",
        "One bullet at a time",
        "Keywords first",
        "Keywords only",
        "Oral recall",
      ]) +
      btn("start", "Start new session →", "primary") +
      "<p class=muted id=error>Starting a new session replaces any paused queue. Your ratings stay saved.</p>",
    "builder",
  );
}
function start() {
  let p = $("#pool").value,
    a = visible.filter((t) =>
      p === "Due + new"
        ? due(t) || !status(t)
        : p === "All selected" ||
          matches(t, p) ||
          (p === "Weak + partial" && [1, 2].includes(status(t))),
    );
  if (!a.length) {
    $("#error").textContent = "No matching topics. Try All selected or clear your filters.";
    return;
  }
  if ($("#order").value === "Shuffle") {
    for (let i = a.length - 1; i > 0; i--) {
      let j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
  } else if ($("#order").value === "Earliest due")
    a.sort((x, y) => (rec(x).next || Infinity) - (rec(y).next || Infinity));
  if (p === "Due + new") a.sort((x, y) => Number(!!due(y)) - Number(!!due(x)));
  a = a.slice(0, +$("#limit").value || a.length);
  session = {
    ids: a.map((t) => t.i),
    keys: Object.fromEntries(a.map((t) => [t.i, t.key])),
    pos: 0,
    started: Date.now(),
    results: [],
    style: $("#reveal").value,
  };
  undo = null;
  run();
}
function run() {
  stopClock();
  dlg.dataset.dirty = "1";
  let q = session;
  q.tick = Date.now();
  put(key("session"), q);
  let t = topics[q.ids[q.pos]];
  if (!t) {
    let weak = q.ids.filter((id, i) => q.results[i] === 1);
    modal(
      "Session complete",
      `<h2>${q.results.filter(Boolean).length} of ${q.ids.length} rated</h2><p>${["Skipped", ...states.slice(1)].map((s, i) => s + " " + q.results.filter((x) => x === i).length).join(" · ")}</p><div class="row wrap">${weak.length ? btn("retry", "Repeat weak · " + weak.length) : ""}${btn("review", "New session")}${btn("close", "Done", "primary")}</div>`,
      "done",
    );
    finishReview(q);
    session = null;
    put(key("session"), null);
    $("#content").dataset.retry = JSON.stringify(weak);
    undo = null;
    render();
    return;
  }
  modal(
    "Review · " + (q.pos + 1) + " / " + q.ids.length,
    `<div class=review><div class=bar><i style="background:var(--a);width:${(q.pos / q.ids.length) * 100}%"></i></div><div><div class=eyebrow>${esc(sections[t.s].name)}</div><h2>${esc(t.title)}</h2></div><div class=grow><div class=hint ${q.style === "Keywords first" ? "" : "hidden"}>${esc(t.hint || "No hint available")}</div><div class=note hidden>${safe(t.html) || "No details supplied"}</div></div><div class=foot><div id=showbox class="row wrap">${btn("keywords", "Hint")}${btn("reveal", q.style.startsWith("One") ? "Next bullet" : "Reveal answer", "primary grow")}${q.style.startsWith("One") ? btn("whole", "Show all") : ""}</div><div id=grades hidden>${ratings(t, true)}</div><div class=row>${btn("close", "Pause", "plain")}${undo?.review ? btn("undo", "Undo", "plain") : ""}<span class=grow></span>${btn("skip", "Skip →", "plain")}</div></div></div>`,
    "run",
  );
  setupRecall(t, q);
}
function reveal(all) {
  let box = $(".review .note");
  box.hidden = false;
  let li = box.querySelector(".piece[hidden]");
  if (!all && li) {
    li.hidden = false;
    li.scrollIntoView({ block: "center" });
    if (box.querySelector(".piece[hidden]")) return;
  }
  box.querySelectorAll(".piece").forEach((e) => (e.hidden = false));
  $("#showbox").hidden = true;
  $("#grades").hidden = false;
  if (all) dlg.scrollTop = 0;
}
function files() {
  modal(
    "Subjects & backups",
    `<h3>Published subjects</h3><p>Subjects are read-only and load from the published catalog. Your progress, notes and preferences stay in this browser.</p><div class="row wrap">${btn("source", "Export current subject")}</div><hr><h3>Progress & personal notes</h3><p>Ratings, bookmarks and notes are stored in this browser. Export them before clearing browser data.</p><div class="row wrap">${btn("backup", "Export progress")}${btn("restore", "Restore progress")}</div><p class=muted>Accepts original progress.json files for the current subject and Folio backups for all subjects. Matching records are replaced after confirmation.</p><hr><h3>Workspace</h3><p>Includes all subjects, reading positions, preferences, paused sessions and private study data. Keep this file private.</p><div class="row wrap">${btn("workspace", "Export workspace", "primary")}${btn("restore", "Restore workspace")}${btn("snapshots", "Recovery")}</div><p class=muted>Last export · ${esc(get("exported", "No export yet"))}</p>`,
  );
}
function download(d, n) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: "application/json" }));
  a.download = n + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function restore(d) {
  let changes = {};
  if (d?.folio === 1) {
    for (let [k, r] of Object.entries(d.records || {})) {
      if (
        !k.startsWith("[") ||
        !r ||
        typeof r != "object" ||
        (r.r != null && ![0, 1, 2, 3].includes(r.r)) ||
        (r.note != null && typeof r.note != "string") ||
        (r.history && !Array.isArray(r.history)) ||
        (r.gap != null && !Number.isFinite(r.gap))
      )
        throw Error("Invalid progress record");
      changes[k] = r;
    }
  } else
    for (let t of topics) {
      let o = d[t.old],
        r = legacy.indexOf(typeof o === "string" ? o : o?.state);
      if (r >= 0)
        changes[t.key] = {
          ...rec(t),
          r,
          time: +o.lastReviewed || 0,
          next: r ? +o.nextReview || Date.now() : 0,
        };
    }
  let n = Object.keys(changes).length;
  if (!n) throw Error("No matching topic progress. Check the current subject.");
  if (
    confirm(
      "Restore " +
        n +
        " records? " +
        Object.keys(changes).filter((k) => records[k]).length +
        " matches. OK replaces matches. Cancel keeps existing matches and adds missing records.",
    ) ||
    mergeMissing(changes)
  ) {
    Object.assign(records, changes);
    save();
    undo = null;
    exit();
    render();
    notify(Object.keys(changes).length + " records restored");
  }
}
async function ingest(files, type) {
  closeModal();
  for (let f of files) {
    try {
      let d = JSON.parse((await f.text()).replace(/^\uFEFF/, ""));
      if (type === "restore") {
        await restoreData(d);
        continue;
      }
      if (type === "themes") {
        if (!Array.isArray(d) || !d.every((x) => typeof x.name === "string" && x.cssVariables))
          throw Error("Expected theme array");
        custom = d;
        put("custom", custom);
        settings();
        continue;
      }
      throw Error("Subject import is disabled. Subjects come from the published catalog.");
    } catch (e) {
      alert(f.name + " — " + e.message);
    }
  }
}

function position(el, b) {
  el.hidden = false;
  el.style.left = Math.max(6, Math.min(innerWidth - el.offsetWidth - 8, b.left)) + "px";
  el.style.top =
    (b.bottom + el.offsetHeight + 10 < innerHeight
      ? b.bottom + 5
      : Math.max(6, b.top - el.offsetHeight - 5)) + "px";
}
function act(a, v, e) {
  let t = topics[cur],
    i = +v,
    s = $("aside");
  hide();
  if (extra(a, v, e)) return;
  switch (a) {
    case "syllabus":
      syncNav(true);
      break;
    case "nav":
      s.hidden = !s.hidden;
      resizeNow();
      break;
    case "resetPanes":
      dims = {};
      put("panes", dims);
      resizeNow();
      break;
    case "section":
      closeModal();
      selectSection(i);
      break;
    case "clear":
    case "allsec":
      closeModal();
      reset();
      break;
    case "filter":
      exit();
      filter = filter === v ? "All" : v;
      render();
      main.scrollTop = 0;
      break;
    case "fold":
      foldAll(i);
      break;
    case "rateMenu":
      menuId = i;
      menu.innerHTML =
        states.map((s, j) => btn("pick", symbols[j] + "  " + s, "plain", j)).join("") +
        btn("toggleStar", rec(topics[i]).star ? "Unsave" : "☆ Save", "plain");
      position(menu, e.getBoundingClientRect());
      break;
    case "pick":
      rate(topics[menuId], i);
      refresh(topics[menuId]);
      notify(states[i] + " · Z to undo");
      break;
    case "unstar":
    case "toggleStar": {
      let x = topics[a === "unstar" ? i : menuId];
      update(x, { star: !rec(x).star });
      refresh(x);
      if (x === t) show(t, true);
      break;
    }
    case "topic":
    case "recent":
      closeModal();
      go(i);
      break;
    case "resume":
      resumeTopic();
      break;
    case "prev":
    case "next":
      show(queue[queue.indexOf(t) + (a === "next" ? 1 : -1)]);
      break;
    case "full":
      rd.className = preview = rd.className === "full" ? "" : "full";
      e.textContent = preview ? "Panel" : "Full";
      resizeNow();
      break;
    case "exit":
      exit();
      break;
    case "pin":
      if (pin < 0 || pin === cur) {
        pin = pin === cur ? -1 : cur;
        notify(pin < 0 ? "Unpinned" : "Open another topic and choose Compare");
        show(t, true);
      } else
        modal(
          "Compare topics",
          "<div class=pair>" +
            [topics[pin], t]
              .map(
                (x) =>
                  `<div><small>${esc(sections[x.s].name)}</small><h3>${esc(x.title)}</h3><div class=note>${safe(x.html)}</div></div>`,
              )
              .join("") +
            "</div>",
          "pair",
          true,
        );
      break;
    case "star":
      update(t, { star: !rec(t).star });
      refresh(t);
      $("#reader [data-do=star]").classList.toggle("star", rec(t).star);
      break;
    case "rate":
      rate(t, i);
      refresh(t);
      show(t, true);
      break;
    case "undo":
      if (undo && undo.review === (mode === "run")) {
        let u = undo;
        records[u.t.key] = { ...rec(u.t), ...u.old };
        save();
        undo = null;
        if (u.review && mode === "run") {
          session.pos = u.at;
          session.results.pop();
          run();
        } else {
          refresh(u.t);
          if (t) show(t, true);
        }
      }
      break;
    case "keywords": {
      let h = $(mode === "run" ? ".review .hint" : "#reader .hint");
      h.hidden = !h.hidden;
      break;
    }
    case "note":
      $("#annotation").hidden = !$("#annotation").hidden;
      if (!$("#annotation").hidden) $("#memo").focus();
      break;
    case "copy":
      navigator.clipboard?.writeText($("#reader .note").innerText).then(
        () => notify("Copied"),
        () => notify("Select the text to copy"),
      );
      break;
    case "more":
    case "less":
      pref.read = Math.max(12, Math.min(30, pref.read + (a === "more" ? 1 : -1)));
      apply();
      put("prefs", pref);
      break;
    case "stats":
      progress();
      break;
    case "jump":
      closeModal();
      reset();
      filter = v;
      render();
      break;
    case "settings":
      settings();
      break;
    case "review":
      exit();
      builder();
      break;
    case "continue":
      run();
      break;
    case "start":
      start();
      break;
    case "reveal":
    case "whole":
      reveal(a === "whole");
      break;
    case "grade":
    case "skip":
      if (a === "grade") rate(topics[session.ids[session.pos]], i);
      else undo = null;
      session.elapsed = (session.elapsed || 0) + Date.now() - session.tick;
      session.results.push(i || 0);
      session.pos++;
      run();
      break;
    case "retry": {
      let ids = JSON.parse($("#content").dataset.retry);
      session = {
        ids,
        keys: Object.fromEntries(ids.map((i) => [i, topics[i].key])),
        style: "Full answer",
        results: [],
        pos: 0,
      };
      run();
      break;
    }
    case "files":
      files();
      break;
    case "backup":
      exportData(false);
      break;
    case "source":
      download(data, data.subjectTitle);
      break;
    case "restore":
    case "themes":
      importType = a;
      $("#picker").multiple = false;
      $("#picker").click();
      break;
    case "help":
      modal(
        "Keyboard shortcuts",
        "<p><kbd>/</kbd> Search · <kbd>Esc</kbd> Close</p><p><kbd>←</kbd> Previous topic · <kbd>→</kbd> Next topic</p><p><kbd>↑</kbd> <kbd>↓</kbd> Scroll the current note. Press again at the edge to change topics.</p><p>Double-click a topic to locate its syllabus section. Double-click a divider to reset it. Double-click the reader title for fullscreen.</p><p><kbd>B</kbd> Bookmark · <kbd>N</kbd> Note · <kbd>F</kbd> Full reader</p><p><kbd>R</kbd> Review · <kbd>Space</kbd> Reveal · <kbd>H</kbd> Hint · <kbd>S</kbd> Skip</p><p><kbd>1</kbd> Weak · <kbd>2</kbd> Partial · <kbd>3</kbd> Strong · <kbd>Z</kbd> Undo rating</p><p>Use Pin in the reader, open another topic and choose Compare to read both.</p>",
      );
      break;
    case "close":
      closeModal();
      break;
  }
}
document.addEventListener("click", (ev) => {
  let b = ev.target.closest("[data-do]");
  if (small() && !sidebar.hidden && !ev.target.closest("aside") && !dlg.open) {
    sidebar.hidden = true;
    ev.preventDefault();
    return;
  }
  if (b) act(b.dataset.do, b.dataset.v, b);
  else {
    hide();
    if (rd.classList.contains("pop") && !rd.hidden && !ev.target.closest("#reader,dialog")) exit();
  }
});
dlg.onclose = () => {
  if (dlg.open) return;
  holdTime();
  stopClock();
  mode = "";
  if (undo?.review) undo = null;
  if (rd.hidden && dlg.dataset.dirty) {
    render();
    delete dlg.dataset.dirty;
  }
};
dlg.onchange = (ev) => {
  if (mode !== "settings") return;
  let el = ev.target;
  if (el.id === "density") {
    pref.read = { Rapid: 15, Normal: 17, Deep: 19 }[el.value];
    pref.leading = null;
    $("#leading").value = "Auto";
  }
  pref[el.id] =
    el.id === "leading" && el.value === "Auto"
      ? null
      : el.type === "checkbox"
        ? el.checked
        : ["view", "theme", "density", "schedule", "exam"].includes(el.id)
          ? el.value
          : +el.value;
  put("prefs", pref);
  apply();
};
$("#subjects").onchange = async (e) => {
  let item = catalog.find((s) => s.title === e.target.value);
  if (!item || (data && item.title === data.subjectTitle)) return;
  let token = ++subjectToken,
    prev = data?.subjectTitle,
    sel = e.target;
  sel.disabled = true;
  notify("Loading " + item.title + "…");
  try {
    let doc = await loadSubject(item);
    if (token !== subjectToken) return;
    openSubject(doc);
  } catch (err) {
    sel.value = prev || "";
    $("#notice").innerHTML =
      "<p>" + esc(err?.message || err) + "</p>" +
      btn("retrySubject", "Retry loading " + esc(item.title), "primary", item.id);
    notify("Could not load " + item.title);
  } finally {
    sel.disabled = false;
  }
};
$("#find").oninput = drawNav;
let debounce;
$("#search").oninput = () => {
  clearTimeout(debounce);
  debounce = setTimeout(searchNow, 160);
};
$("#picker").onchange = (e) => {
  ingest([...e.target.files], importType);
  e.target.value = "";
};
rd.oninput = (e) => {
  if (e.target.id === "memo") {
    let t = topics[cur];
    records[t.key] = { ...rec(t), note: e.target.value };
    clearTimeout(noteTimer);
    noteTimer = setTimeout(save, 400);
  }
};
rd.onchange = (e) => {
  if (e.target.id === "memo") {
    save();
    if (cur >= 0) refresh(topics[cur]);
  }
};
document.ondragover = (e) => e.preventDefault();
document.ondrop = (e) => e.preventDefault();
main.onscroll = () => {
  tip.hidden = menu.hidden = true;
  clearTimeout(scrollTimer);
  if (scope < 0 && !terms.length && filter === "All" && rd.hidden)
    scrollTimer = setTimeout(() => put(key("y"), main.scrollTop), 250);
};
grid.onpointerover = (e) => {
  let b = e.target.closest(".title");
  if (
    !b ||
    (!rd.hidden && !panel()) ||
    !pref.hover ||
    (panel() && pref.panelHints === false) ||
    e.pointerType !== "mouse" ||
    !menu.hidden
  )
    return;
  let t = topics[b.dataset.v];
  clearTimeout(hover);
  if (t.hint)
    hover = setTimeout(() => {
      if (!b.isConnected || !b.matches(":hover") || dlg.open) return;
      tip.style.width = panel() ? Math.min(360, main.clientWidth - 12) + "px" : "";
      tip.textContent = t.hint;
      position(tip, b.getBoundingClientRect());
      if (panel())
        tip.style.left =
          Math.max(
            2,
            Math.min(parseFloat(tip.style.left), rd.getBoundingClientRect().left - tip.offsetWidth - 9),
          ) + "px";
    }, pref.delay || 360);
};
grid.onpointerout = () => {
  clearTimeout(hover);
  tip.hidden = true;
};
document.onkeydown = (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
  let k = e.key.toLowerCase();
  if (k === "escape") {
    if (dlg.open) return;
    if (!menu.hidden) hide();
    else if (small() && !sidebar.hidden) sidebar.hidden = true;
    else if (cur >= 0) exit();
    if (e.target.matches("input,textarea")) e.target.blur();
    return;
  }
  if (e.target.matches("input,textarea,select") || e.target.isContentEditable) return;
  let a;
  if (dlg.open) {
    if (mode !== "run") return;
    if (k === " " && !$("#showbox").hidden) a = "reveal";
    else if ("123".includes(k) && !$("#grades").hidden) a = "grade";
    else a = { h: "keywords", s: "skip", z: "undo" }[k];
  } else if (k === "/") {
    e.preventDefault();
    exit();
    $("#search").focus();
    return;
  } else if (k === "r" || k === "?" || k === "z") a = { r: "review", "?": "help", z: "undo" }[k];
  else if (cur >= 0) {
    if (small() && !sidebar.hidden) return;
    if (k === "arrowup" || k === "arrowdown") {
      e.preventDefault();
      hide();
      vertical(k === "arrowdown" ? 1 : -1, e.repeat);
      return;
    }
    a = {
      arrowright: "next",
      arrowleft: "prev",
      h: "keywords",
      b: "star",
      n: "note",
      h: "keywords",
      f: "full",
    }[k];
    if ("123".includes(k)) a = "rate";
  }
  if (a) {
    e.preventDefault();
    act(a, k, $("#reader [data-do=full]"));
  }
};
matchMedia("(max-width:1000px)").onchange = (e) => ($("aside").hidden = e.matches);
const desk = $("#desk"),
  sidebar = $("aside"),
  leftGrip = $("#leftGrip"),
  rightGrip = $("#rightGrip");
let returnId = -1;
function vertical(direction, held) {
  const box = rd.querySelector(".scroll");
  if (!box) return;
  let end = box.scrollHeight - box.clientHeight;
  let room = direction > 0 ? end - box.scrollTop : box.scrollTop;
  if (room > 1) {
    box.scrollTop += direction * Math.max(1, Math.round(box.clientHeight * 0.65));
    return;
  }
  if (held) return;
  let pos = queue.indexOf(topics[cur]),
    next = queue[pos + direction];
  if (!next) return;
  show(next);
  if (direction < 0) {
    const prev = rd.querySelector(".scroll");
    prev.scrollTop = prev.scrollHeight;
  }
}
let dims = get("panes", {}),
  tap = null;
function panel() {
  return !rd.hidden && !rd.className;
}
function fit() {
  let w = desk.clientWidth,
    wide = w > 1000 && !sidebar.hidden,
    reading = panel() && w > 760;
  desk.classList.toggle("reading", reading);
  leftGrip.hidden = !wide || (!rd.hidden && !panel());
  rightGrip.hidden = !reading;
  let cap = (a, b, x) => Math.round(Math.max(a, Math.min(b, x)));
  let maxSide = Math.min(w * 0.42, w - (reading ? 654 : 340)),
    sw = wide ? cap(198, maxSide, dims.left || w * 0.18) : 0;
  let maxRead = w - sw - (wide ? 14 : 7) - 264,
    rw = cap(376, maxRead, dims.right || w * (wide ? 0.55 : 0.61));
  desk.style.setProperty("--sideW", sw + "px");
  desk.style.setProperty("--readW", rw + "px");
  for (let [el, v, min, max] of [
    [leftGrip, sw, 198, maxSide],
    [rightGrip, rw, 376, maxRead],
  ]) {
    el.setAttribute("aria-valuenow", v);
    el.setAttribute("aria-valuemin", min);
    el.setAttribute("aria-valuemax", Math.floor(max));
    el.setAttribute("aria-valuetext", v + " pixels");
  }
}
function syncNav(center = false) {
  let t = topics[cur >= 0 ? cur : returnId],
    nav = $("#nav");
  nav.querySelectorAll(".current").forEach((el) => {
    el.classList.remove("current");
    el.removeAttribute("aria-current");
  });
  if (!t) return;
  let find = () => nav.querySelector('[data-v="' + t.s + '"]'),
    b = find();
  if (!b && center) {
    $("#find").value = "";
    drawNav();
    b = find();
  }
  if (!b) return;
  b.classList.add("current");
  b.setAttribute("aria-current", "true");
  if (center) {
    sidebar.hidden = false;
    fit();
    lanes();
  }
  if (center || pref.follow) {
    let r = b.getBoundingClientRect(),
      box = nav.getBoundingClientRect();
    if (center || r.top < box.top || r.bottom > box.bottom)
      nav.scrollTop += r.top - box.top + (r.height - box.height) / 2;
  }
}
function locate() {
  let el = $("#t" + (cur >= 0 ? cur : returnId));
  if (!el) return;
  el.closest("details").open = true;
  let b = el.getBoundingClientRect(),
    m = main.getBoundingClientRect();
  main.scrollTop += b.top - m.top + (b.height - m.height) / 2;
}
function resizeNow() {
  fit();
  lanes();
  if (panel()) locate();
  else if (rd.hidden && returnId >= 0) $("#t" + returnId)?.scrollIntoView({ block: "nearest" });
}
for (let [el, k, dir] of [
  [leftGrip, "left", 1],
  [rightGrip, "right", -1],
]) {
  let drag;
  el.onpointerdown = (e) => {
    if (e.button !== 0) return;
    hide();
    tap = null;
    el.setPointerCapture(e.pointerId);
    drag = {
      x: e.clientX,
      w: +el.getAttribute("aria-valuenow"),
      y: rd.querySelector(".scroll")?.scrollTop,
    };
    el.classList.add("drag");
    desk.classList.add("dragging");
  };
  function set(val) {
    dims[k] = val;
    fit();
    dims[k] = +el.getAttribute("aria-valuenow");
  }
  el.onpointermove = (e) => {
    if (!drag) return;
    set(drag.w + dir * (e.clientX - drag.x));
    if (drag.y != null) rd.querySelector(".scroll").scrollTop = drag.y;
  };
  el.onlostpointercapture = () => {
    if (!drag) return;
    drag = null;
    el.classList.remove("drag");
    desk.classList.remove("dragging");
    put("panes", dims);
    el.blur();
  };
  el.ondblclick = () => {
    delete dims[k];
    put("panes", dims);
    resizeNow();
  };
  el.onkeydown = (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End", "Enter"].includes(e.key)) return;
    e.stopPropagation();
    e.preventDefault();
    if (e.key === "Enter") return el.ondblclick();
    set(
      e.key === "Home"
        ? 1
        : e.key === "End"
          ? innerWidth
          : +el.getAttribute("aria-valuenow") + dir * (e.key === "ArrowRight" ? 16 : -16),
    );
    put("panes", dims);
  };
}
window.addEventListener("resize", () => requestAnimationFrame(resizeNow));
document.addEventListener(
  "click",
  (e) => {
    if (dlg.open || !e.detail) return;
    let b = e.target.closest(".title"),
      p = tap;
    tap = null;
    if (
      p &&
      cur === p.i &&
      performance.now() - p.at < 450 &&
      Math.hypot(p.x - e.clientX, p.y - e.clientY) < (p.touch ? 23 : 9)
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
      hide();
      syncNav(true);
      locate();
      return;
    }
    if (b)
      tap = {
        x: e.clientX,
        y: e.clientY,
        i: +b.dataset.v,
        at: performance.now(),
        touch: e.pointerType === "touch",
      };
  },
  true,
);
grid.addEventListener("dblclick", (e) => {
  let b = e.target.closest(".title");
  if (b && cur === +b.dataset.v) syncNav(true);
});
rd.addEventListener("dblclick", (e) => {
  if (e.target.closest(".inner h2")) act("full", "", $("#reader [data-do=full]"));
});

fit();

async function readJSON(path) {
  const url = path instanceof URL ? path : new URL(path, manifestURL);
  if (!url.href.startsWith(new URL("./", manifestURL).href))
    throw new Error("Unexpected data path: " + path);
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error(url.pathname + " · HTTP " + response.status);
  return response.json();
}
async function loadSubject(item) {
  if (library.has(item.title)) return library.get(item.title);
  if (pending.has(item.id)) return pending.get(item.id);
  const task = (async () => {
    const { meta, parts } = await readJSON(item.descriptor);
    const doc = { ...meta, sections: meta.sections.map((s) => ({ ...s, topics: [] })) };
    for (const path of parts) {
      const rows = await readJSON(path);
      for (const [i, t] of rows) {
        if (!Number.isInteger(i) || !doc.sections[i])
          throw new Error("Invalid section index in " + path);
        doc.sections[i].topics.push(t);
      }
    }
    check(doc);
    if (
      doc.subjectTitle !== item.title ||
      doc.sections.length !== item.sections ||
      doc.sections.reduce((n, s) => n + s.topics.length, 0) !== item.topics
    )
      throw new Error("Catalog mismatch for " + item.title);
    library.set(item.title, doc);
    return doc;
  })();
  pending.set(item.id, task);
  try {
    return await task;
  } finally {
    pending.delete(item.id);
  }
}
async function loadCatalog() {
  const m = await readJSON(manifestURL);
  if (m.version !== 1 || !m.subjects?.length) throw new Error("Invalid subject manifest");
  catalog = m.subjects;
  const item = catalog.find((s) => s.title === get("active", "")) || catalog[0];
  return loadSubject(item);
}
async function ensureAllLoaded() {
  for (const item of catalog) await loadSubject(item);
}
function catalogKeys(d) {
  let seen = new Map(),
    keys = [];
  for (let s of d.sections)
    for (let t of s.topics) {
      let base = JSON.stringify([
        d.subjectId || d.subjectTitle,
        t.topicId ?? t.id ?? t.topicDisplayTitle,
      ]);
      let occ = seen.get(base) || 0;
      seen.set(base, occ + 1);
      keys.push(base + "#" + occ);
    }
  return keys;
}
let noteTimer,
  sectionFilter = null,
  clock,
  back = [],
  forward = [],
  moving = false,
  area = $("#range"),
  lookup = [],
  selection,
  foldTimer,
  posTimer;
const current = () => topics[cur >= 0 ? cur : returnId];
function pickRating(r) {
  return Object.fromEntries(["r", "gap", "next", "time", "history"].map((k) => [k, r[k]]));
}
function remapSession(q) {
  let map = new Map(topics.map((t) => [t.key, t.i]));
  let ids = q.ids.map((i) => map.get(q.keys[i]));
  return ids.includes(undefined) || q.pos >= ids.length
    ? null
    : { ...q, ids, keys: Object.fromEntries(ids.map((i) => [i, topics[i].key])) };
}
function filtered() {
  return topics.filter(
    (t) =>
      (scope < 0 || t.s === scope) &&
      terms.every(
        (a) => (area.value !== "Notes" && t.text.includes(a)) || norm(rec(t).note || "").includes(a),
      ) &&
      (area.value !== "Notes" || rec(t).note),
  );
}
function toolbar(base) {
  let items = [
    "All",
    "Weak",
    "Partial",
    "Strong",
    "New",
    "Due",
    "Saved",
    "Notes",
    "Marked",
    "Viewed",
    ...new Set(topics.flatMap((t) => (rec(t).lists || []).map((x) => "List · " + x))),
  ];
  if (!items.includes(filter)) items.push(filter);
  let n = (f) => base.filter((t) => matches(t, f)).length;
  $("#tools").innerHTML =
    items
      .slice(0, 8)
      .map((f) =>
        btn(
          "filter",
          (states.includes(f)
            ? `<i class=dot style="--c:var(--${colors[states.indexOf(f)]})"></i>`
            : "") +
            f +
            " <b>" +
            num(n(f)) +
            "</b>",
          filter === f ? "on" : "",
          f,
        ),
      )
      .join("") +
    `<select aria-label="All filters and collections" id=moreFilter>${items.map((f) => `<option value="${esc(f)}" ${f === filter ? "selected" : ""}>${esc(f)} · ${n(f)}</option>`).join("")}</select>` +
    btn("fold", "Collapse all") +
    (scope >= 0 || terms.length || filter != "All" ? btn("clear", "Clear") : "");
  $("#moreFilter").onchange = (e) => act("filter", e.target.value);
  foldLabel();
}
function foldLabel() {
  let d = $$("#grid details"),
    a = current(),
    other = d.filter((x) => +x.dataset.i !== a?.s);
  let expand = d.length && (other.length ? other.every((x) => !x.open) : d.every((x) => !x.open));
  let b = $("#tools [data-do=fold]");
  if (!b) return;
  b.dataset.v = +expand;
  b.textContent = expand ? "Expand all" : "Collapse all";
  b.title = "Keep the last topic visible";
}
function foldAll(expand) {
  let a = current();
  for (let d of $$("#grid details")) {
    let s = sections[d.dataset.i];
    d.open = !!expand || a?.s === s.i;
    hiddenSet[d.open ? "delete" : "add"](s.id);
  }
  put(key("fold"), [...hiddenSet]);
  foldLabel();
  if (a && $("#t" + a.i)) {
    locate();
    requestAnimationFrame(locate);
  } else main.scrollTop = 0;
}
grid.addEventListener(
  "toggle",
  (e) => {
    if (e.target.isConnected && !foldTimer)
      foldTimer = requestAnimationFrame(() => {
        foldTimer = 0;
        foldLabel();
      });
  },
  true,
);
function refresh(t) {
  let base = filtered(),
    el = $("#t" + t.i);
  if (!!el !== !!(base.includes(t) && matches(t, filter))) {
    render();
    return;
  }
  if (el) {
    let det = el.closest("details"),
      l = visible.filter((x) => x.s === t.s);
    el.outerHTML = row(t);
    det.querySelector("summary small").textContent = l.filter(status).length + "/" + l.length;
    det.querySelector(".bar")?.remove();
    if (l.some(status)) det.querySelector("summary").insertAdjacentHTML("afterend", bar(counts(l)));
  }
  stats();
  toolbar(base);
}
function searchNotice() {
  let box = $("#notice");
  box.innerHTML = "";
  if (scope >= 0)
    box.innerHTML = btn("global", "Section " + pad(scope + 1) + " · Search whole subject →", "plain");
  if (cur < 0 && returnId >= 0 && !visible.includes(current()))
    box.innerHTML += btn("locate", "Return to last topic →", "plain");
  if (area.value === "All subjects" && terms.length) {
    lookup = [];
    let missing = catalog.filter((s) => !library.has(s.title));
    if (missing.length) {
      let token = ++searchToken,
        q = terms.join(" ");
      box.innerHTML +=
        "<p>Loading " + esc(missing.map((s) => s.title).join(", ")) + "…</p>";
      ensureAllLoaded()
        .then(() => {
          if (
            token === searchToken &&
            area.value === "All subjects" &&
            terms.join(" ") === q
          )
            searchNotice();
        })
        .catch((err) => {
          if (token === searchToken)
            box.innerHTML += "<p>" + esc(err?.message || err) + "</p>";
        });
      return;
    }
    for (let d of library.values())
      if (d !== data) {
        let i = -1;
        for (let s of d.sections)
          for (let t of s.topics) {
            i++;
            let text = norm(
              s.sectionTitle +
                " " +
                t.topicDisplayTitle +
                " " +
                plain(
                    Array.isArray(t.topicHoverSummary)
                      ? t.topicHoverSummary
                          .map((v) => v.trim())
                          .filter(Boolean)
                          .join(" · ")
                      : t.topicHoverSummary,
                  ) +
                " " +
                plain(t.topicDetailHtml),
            );
            if (terms.every((a) => text.includes(a))) lookup.push({ d, i, title: t.topicDisplayTitle });
          }
      }
    if (lookup.length) box.innerHTML += btn("hits", lookup.length + " matches in other subjects →");
  }
}
function searchNow() {
  clearTimeout(debounce);
  terms = norm($("#search").value.trim()).split(/\s+/).filter(Boolean);
  if (area.value === "Section") {
    sectionFilter ??= current()?.s ?? 0;
    scope = sectionFilter;
  } else scope = -1;
  render();
  main.scrollTop = 0;
}
area.onchange = searchNow;
$("#search").onkeydown = (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    searchNow();
    if (visible.length) {
      $("#search").blur();
      go(visible[0].i);
    } else if ($("#notice [data-do=hits]")) act("hits");
  }
};
function selectSection(i) {
  sectionFilter = i;
  if (small()) sidebar.hidden = true;
  if (!visible.some((t) => t.s === i)) {
    scope = -1;
    area.value = "Subject";
    filter = "All";
    terms = [];
    $("#search").value = "";
    render();
  }
  let t = visible.find((t) => t.s === i);
  if (!t) return;
  if (cur >= 0) go(t.i);
  else {
    let section = $('#grid details[data-i="' + i + '"]');
    section.open = true;
    section.scrollIntoView({ block: "center" });
    $("#nav .current")?.classList.remove("current");
    $('#nav [data-v="' + i + '"]')?.classList.add("current");
  }
}
$("#nav").addEventListener("dblclick", (e) => {
  let b = e.target.closest("[data-do=section]");
  if (b) reset(+b.dataset.v);
});
function remember(leave = false) {
  if (cur < 0 || !data || moving) return;
  let state = {
    subject: data.subjectTitle,
    id: topics[cur].key,
    offset: rd.querySelector(".scroll")?.scrollTop || 0,
    view: rd.className,
    filter,
    scope,
    area: area.value,
    query: $("#search").value,
    nav: $("#nav").scrollTop,
    side: sidebar.hidden,
  };
  put("resume:" + data.subjectTitle, state);
  if (leave) {
    back.push(state);
    if (back.length > 80) back.shift();
    forward = [];
  }
  return state;
}
function restorePlace(st) {
  if (!st || !library.has(st.subject)) return;
  moving = true;
  try {
    if (data.subjectTitle !== st.subject) openSubject(library.get(st.subject));
    let t = topics.find((t) => t.key === st.id);
    if (!t) {
      notify("Topic unavailable");
      return;
    }
    if (!small()) sidebar.hidden = !!st.side;
    filter = st.filter || "All";
    scope = st.scope ?? -1;
    sectionFilter = scope < 0 ? null : scope;
    area.value = st.area || "Subject";
    $("#search").value = st.query || "";
    terms = norm(st.query || "")
      .split(/\s+/)
      .filter(Boolean);
    render();
    if (!visible.includes(t)) reset();
    preview = ["", "pop", "full"].includes(st.view) ? st.view : null;
    go(t.i);
    $("#nav").scrollTop = st.nav || 0;
    $("#reader .scroll").scrollTop = st.offset || 0;
    meter();
  } finally {
    moving = false;
  }
  remember();
}
function travel(step) {
  let from = step < 0 ? back : forward,
    to = step < 0 ? forward : back;
  if (!from.length) return notify("No more reading history");
  if (cur >= 0) to.push(remember());
  restorePlace(from.pop());
}
function resumeTopic() {
  let st = get("resume:" + data.subjectTitle, null);
  if (st?.id === last[data.subjectTitle]) return restorePlace(st);
  let t = topics.find((t) => t.key === last[data.subjectTitle]);
  if (t) go(t.i);
}
function meter() {
  let el = $("#reader .scroll"),
    m = $("#meter");
  if (!el || !m) return;
  let max = el.scrollHeight - el.clientHeight,
    p = max > 1 ? Math.round((el.scrollTop / max) * 100) : 100;
  m.value = p;
  $("#where").textContent = max <= 1 ? "" : p >= 100 ? "End · ↓ next" : p + "%";
}
function typography() {
  let style = document.documentElement.style,
    kind = pref.density || "Normal";
  style.setProperty("--leading", pref.leading || { Rapid: 1.34, Normal: 1.55, Deep: 1.78 }[kind]);
  style.setProperty("--space", kind === "Rapid" ? ".18em" : kind === "Deep" ? ".78em" : ".42em");
  style.setProperty("--lineWidth", (pref.measure || 910) + "px");
}

function decorate(t) {
  let el = $("#reader .scroll"),
    body = $("#reader .note");
  $("#reader .inner .row").insertAdjacentHTML("beforeend", btn("extras", "More ▾"));
  $("#reader .head").insertAdjacentHTML(
    "afterend",
    '<progress aria-label="Reading progress" id=meter max=100></progress>',
  );
  $("#reader .foot small").insertAdjacentHTML("afterend", "<small id=where></small>");
  el.onscroll = () => {
    meter();
    clearTimeout(posTimer);
    posTimer = setTimeout(() => remember(), 180);
  };
  for (let [a, n] of Object.entries({
    prev: "Previous topic (←)",
    next: "Next topic (→)",
    exit: "Return to topics (Esc)",
    note: "Personal note (N)",
    full: "Toggle full reader (F)",
    keywords: "Keywords (H)",
  }))
    for (let b of rd.querySelectorAll("[data-do=" + a + "]")) b.title = n;
  for (let m of [...(rec(t).marks || [])].sort((a, b) => b.start - a.start)) {
    let walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT),
      nodes = [],
      p = 0;
    while (walker.nextNode()) {
      let n = walker.currentNode,
        b = p + n.length;
      if (p < m.end && b > m.start)
        nodes.push([n, Math.max(0, m.start - p), Math.min(n.length, m.end - p)]);
      p = b;
    }
    if (body.textContent.slice(m.start, m.end) !== m.text) continue;
    for (let [n, a, b] of nodes) {
      let range = document.createRange();
      range.setStart(n, a);
      range.setEnd(n, b);
      let mark = document.createElement("mark");
      mark.className = "colour" + Number(m.color);
      range.surroundContents(mark);
    }
  }
  if (terms.length) {
    let walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT),
      texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    for (let n of texts)
      if (terms.some((q) => norm(n.data).includes(q))) {
        let span = document.createElement("span");
        span.innerHTML = hl(n.data);
        n.replaceWith(span);
      }
  }
  el.onpointerup = () =>
    setTimeout(() => {
      let sel = getSelection();
      if (
        !sel.rangeCount ||
        sel.isCollapsed ||
        !body.contains(sel.anchorNode) ||
        !body.contains(sel.focusNode)
      )
        return;
      let r = sel.getRangeAt(0),
        part = document.createRange();
      part.selectNodeContents(body);
      part.setEnd(r.startContainer, r.startOffset);
      let start = part.toString().length;
      selection = { start, end: start + r.toString().length, text: r.toString(), id: t.key };
      menu.innerHTML = ["Important", "Example", "Scholar", "Weak", "Enrichment"]
        .map((s, i) => btn("highlight", s, "colour" + i, i))
        .join("");
      position(menu, r.getBoundingClientRect());
    }, 10);
  installReaderSwipe(el);
}
function installReaderSwipe(el) {
  if (!el || el.dataset.swipeBound) return;
  el.dataset.swipeBound = "1";
  const reader = el.closest("#reader");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const cue = document.createElement("div");
  cue.className = "folioSwipeCue";
  cue.hidden = true;
  reader.querySelector(".folioSwipeCue")?.remove();
  reader.append(cue);

  let drag = null;
  let motion;
  const enabled = () =>
    pref.gestures !== false &&
    (reader.classList.contains("full") ||
      matchMedia("(max-width: 760px)").matches) &&
    !reader.hidden && !document.querySelector("dialog[open]") &&
    (window.visualViewport?.scale ?? 1) <= 1.01;

  const canGo = dir => {
    const button = reader.querySelector('[data-do="' + dir + '"]');
    return button && !button.disabled &&
      button.getAttribute("aria-disabled") !== "true";
  };
  const selected = () => Boolean(window.getSelection()?.toString());
  function slide(node, x, opacity = 1) {
    if (reduced.matches || !node?.animate) return;
    return node.animate([
      {transform: "translateX(" + x + "px)", opacity},
      {transform: "translateX(0)", opacity: 1}
    ], {duration: 190, easing: "cubic-bezier(.2,.8,.25,1)"});
  }
  function cancel() {
    const d = drag;
    drag = null;
    cue.hidden = true;
    if (!d?.locked) return;
    el.style.transform = "";
    motion = slide(el, d.offset);
  }

  el.addEventListener("touchstart", e => {
    cancel();
    if (!enabled() || e.touches.length !== 1 || selected() ||
        e.target.closest("button,a,input,textarea,select,label,summary," +
          "table,pre,[contenteditable],[role=button],[data-no-swipe]")) return;
    const t = e.touches[0];
    const rect = el.getBoundingClientRect();
    // Reserve both edges for system back/forward gestures.
    if (t.clientX < rect.left + 28 || t.clientX > rect.right - 28) return;
    motion?.cancel();
    drag = {
      id: t.identifier, x: t.clientX, y: t.clientY,
      topic: cur, offset: 0, locked: false,
      threshold: Math.max(64, Math.min(115, rect.width * 0.22))
    };
  }, {passive: true});

  el.addEventListener("touchmove", e => {
    const d = drag;
    if (!d) return;
    const t = e.touches[0];
    if (e.touches.length !== 1 || t.identifier !== d.id ||
        selected() || !enabled() || !e.cancelable) return cancel();
    const dx = t.clientX - d.x, dy = t.clientY - d.y;
    if (!d.locked) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return;
      // Once a gesture starts vertically, never turn it into navigation.
      if (Math.abs(dx) < 1.7 * Math.abs(dy)) return cancel();
      d.locked = true;
    }
    e.preventDefault();
    const dir = dx < 0 ? "next" : "prev";
    const allowed = canGo(dir);
    const ready = allowed && Math.abs(dx) >= d.threshold &&
      Math.abs(dx) > 1.4 * Math.abs(dy);
    d.offset = Math.sign(dx) * Math.min(allowed ? 76 : 16,
      Math.abs(dx) * (allowed ? 0.42 : 0.12));
    if (!reduced.matches) el.style.transform = "translateX(" + d.offset + "px)";
    cue.hidden = false;
    cue.dataset.side = dir;
    cue.classList.toggle("ready", ready);
    const label = dir === "next" ? "← Next topic" : "Previous topic →";
    cue.textContent = !allowed ? (dir === "next" ? "Last topic" : "First topic")
      : ready ? "Release · " + label : label;
  }, {passive: false});

  el.addEventListener("touchend", e => {
    const d = drag, t = e.changedTouches[0];
    if (!d?.locked || e.touches.length || !t || t.identifier !== d.id ||
        !enabled() || selected() || cur !== d.topic) return cancel();
    const dx = t.clientX - d.x, dy = t.clientY - d.y;
    const dir = dx < 0 ? "next" : "prev";
    if (Math.abs(dx) < d.threshold || Math.abs(dx) <= 1.4 * Math.abs(dy) ||
        !canGo(dir)) return cancel();

    drag = null;
    cue.hidden = true;
    el.style.transform = "";
    act(dir); // Same single action as the desktop arrow.
    if (cur === d.topic) return;
    const incoming = reader.querySelector(".scroll");
    slide(incoming, dir === "next" ? 64 : -64, 0.65);
    notify(dir === "next" ? "← Next topic" : "Previous topic →");
  }, {passive: true});

  el.addEventListener("touchcancel", cancel, {passive: true});
}
function interval(t, r) {
  let v = simpleInterval(t, r),
    h = (rec(t).history || []).slice(-5);
  if (pref.schedule !== "Simple" && r >= 2) {
    let hit = h.filter((x) => x[1] === 3).length,
      loss = h.filter((x) => x[1] === 1).length;
    v =
      r === 2
        ? Math.max(1, Math.round(((rec(t).gap || 2) * 0.75) / (1 + loss)))
        : Math.max(3, Math.round(((rec(t).gap || 1) * (2.2 + 0.22 * hit)) / (1 + 0.35 * loss)));
    v = Math.min(120, v);
  }
  let left = (Date.parse(pref.exam + "T09:00") - Date.now()) / day;
  if (left > 0 && r > 1) v = Math.min(v, Math.max(10 / 1440, Math.floor(left * 0.45) || left / 2));
  return v;
}
function delayLabel(n) {
  return n < 1 ? Math.round(n * 1440) + "m" : n + "d";
}
function stopClock() {
  clearInterval(clock);
}
function setupRecall(t, q) {
  let box = $(".review .note");
  if (q.style.startsWith("One")) {
    for (let n of [...box.querySelectorAll("li,p,h1,h2,h3,h4,blockquote,tr,div")]) {
      if (n.matches("div,blockquote") && n.querySelector("p,li")) continue;
      n.classList.add("piece");
      n.hidden = true;
    }
  }
  if (q.style === "Keywords only")
    box.textContent =
      t.hint || [...box.querySelectorAll("b,strong")].map((n) => n.textContent).join(" · ") || t.title;
  if (q.style === "Oral recall") {
    $(".review .grow").insertAdjacentHTML(
      "afterbegin",
      "<p>Answer aloud before revealing. No audio is recorded.</p><h2 id=timer>0 s</h2>" +
        btn("clock", "Start timer"),
    );
  }
}
function finishReview(q) {
  let skips = q.ids.filter((_, i) => !q.results[i]),
    partial = q.ids.filter((_, i) => q.results[i] === 2);
  let elapsed = Math.round((q.elapsed || 0) / 1000);
  $("#content").insertAdjacentHTML(
    "beforeend",
    `<p>${elapsed} seconds active · ${Math.round(elapsed / q.ids.length)} s per topic · ${topics.filter(due).length} still due</p><div class="row wrap">${skips.length ? btn("repeat", "Retry skipped", "", "skips") : ""}${partial.length ? btn("repeat", "Retry partial", "", "partial") : ""}${btn("ten", "Another 10")}</div>`,
  );
  $("#content").dataset.skips = JSON.stringify(skips);
  $("#content").dataset.partial = JSON.stringify(partial);
}
function metrics(m) {
  let h = topics.flatMap((t) => rec(t).history || []).filter((x) => x[1] && x[0] > Date.now() - day * 7);
  let weak = topics.filter(
    (t) => (rec(t).history || []).slice(-5).filter((x) => x[1] === 1).length >= 2,
  );
  $("#metrics").innerHTML =
    `<h3>Last seven days</h3><p>${h.length} ratings · ${h.filter((x) => x[1] === 3).length} strong · ${weak.length} repeatedly weak in the last five attempts</p>${weak
      .slice(0, 6)
      .map((t) => btn("recent", esc(t.title), "plain", t.i))
      .join(
        "",
      )}<div class=row>${btn("coverage", "Coverage", m ? "" : "on")}${btn("mastery", "Mastery", m ? "on" : "")}</div><p class=muted>${m ? "Average self-rating of attempted topics · red weak, amber partial, green strong. Grey is unattempted." : "Darker green means more topics attempted."}</p><div class=heat>${sections
      .map((s) => {
        let n = s.list.filter(status).length,
          score = s.list.reduce((a, t) => a + status(t), 0) / (n || 1),
          color = m ? ["grey", "red", "gold", "ok"][Math.round(score)] : "ok";
        return `<button data-do=section data-v=${s.i} title="${esc(s.name)} · ${n}/${s.list.length}" style="background:color-mix(in srgb,var(--${color}) ${m ? 40 : Math.round((55 * n) / (s.list.length || 1))}%,var(--bg))">${pad(s.i + 1)}</button>`;
      })
      .join("")}</div>`;
}
function reading() {
  modal(
    "Reading & revision",
    field("Density", "density", ["Rapid", "Normal", "Deep"], pref.density || "Normal") +
      field("Line spacing", "leading", ["Auto", 1.35, 1.55, 1.75, 2], pref.leading || "Auto") +
      field("Maximum text width", "measure", [600, 740, 910, 1150], pref.measure || 910) +
      field("Hover delay in milliseconds", "delay", [150, 250, 360, 600, 900], pref.delay || 360) +
      field("Scheduling", "schedule", ["Adaptive", "Simple"], pref.schedule) +
      `<label class=field>Exam date · shorten new intervals before the exam<input type=date id=exam value="${esc(pref.exam)}"></label><label><input id=gestures type=checkbox ${pref.gestures === false ? "" : "checked"}> Swipe between topics</label><p class=muted>Adaptive uses your last five ratings. Existing due dates stay unchanged.</p><div class="row wrap">${btn("settings", "Layout & themes")}${btn("close", "Done", "primary")}</div>`,
    "settings",
  );
}
function extras() {
  let t = topics[cur],
    r = rec(t),
    words = new Set(norm(t.title + " " + t.hint).match(/[a-z]{5,}/g) || []);
  let similar = topics
    .filter((x) => x !== t)
    .map((x) => [
      x,
      [...new Set(norm(x.title + " " + x.hint).match(/[a-z]{5,}/g) || [])].filter((w) => words.has(w))
        .length,
    ])
    .filter((x) => x[1])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  modal(
    "Study tools",
    `<div class="row wrap">${btn("bank", "Reference bank") + btn("back", "← History")}${btn("forward", "Forward →")}${btn("reading", "Typography")}${btn("commands", "Commands")}${btn("recall", "Recall this topic")}</div><label class=field>Collections · separate names with commas<input id=lists value="${esc((r.lists || []).join(", "))}" placeholder="Last day, Diagrams"></label>${btn("saveLists", "Save collections", "primary")}<hr><h3>Highlights</h3><p class=muted>Select note text to mark it. Use the Marked filter to revisit it.</p>${(r.marks || []).map((m, i) => btn("unmark", esc(m.text.slice(0, 90)) + " ×", "colour" + Number(m.color), i)).join("")}<hr><h3>Related by keywords</h3>${similar.map(([x]) => btn("recent", esc(x.title), "plain", x.i)).join("") || "No matching keywords."}<hr><small>Recent ratings · ${
      (r.history || [])
        .slice(-6)
        .map((x) => new Date(x[0]).toLocaleDateString() + " " + states[x[1]])
        .join(" / ") || "None"
    }</small>`,
  );
}
const commands = [
  ["bank", "Reference bank · scholars, cases, tribes, data"],
  ["review", "Review session · R"],
  ["reading", "Typography, gestures & exam date"],
  ["settings", "Layout and themes"],
  ["stats", "Coverage and mastery"],
  ["files", "Workspace and backups"],
  ["help", "Keyboard shortcuts · ?"],
  ["back", "Reading history · Alt ←"],
  ["forward", "Forward · Alt →"],
  ["jump", "Weak topics", "Weak"],
  ["jump", "Due topics", "Due"],
  ["jump", "Highlights", "Marked"],
  ["preset", "Balanced layout", "balanced"],
  ["preset", "Wide reading layout", "wide"],
  ["preset", "Deep reading layout", "deep"],
  ["preset", "Save custom layout", "save"],
  ["preset", "Restore custom layout", "restore"],
];
function palette() {
  modal(
    "Quick actions",
    '<input id=cmd placeholder="Find an action or topic…" aria-label="Find action or topic" style="width:100%"><div id=choices></div>',
    "palette",
  );
  let input = $("#cmd");
  input.oninput = () => {
    let q = norm(input.value);
    $("#choices").innerHTML =
      commands.map((a, i) => (norm(a[1]).includes(q) ? btn("command", a[1], "plain", i) : "")).join("") +
      topics
        .filter((x) => norm(x.title).includes(q))
        .slice(0, 12)
        .map((x) => btn("recent", esc(x.title), "plain", x.i))
        .join("");
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter") $("#choices button")?.click();
  };
  input.oninput();
  input.focus();
}

function privateState() {
  remember();
  let state = {};
  for (let item of catalog.length
    ? catalog
    : [...library.keys()].map((title) => ({ title })))
    for (let k of ["session", "resume", "y", "fold"])
      state[k + ":" + item.title] = get(k + ":" + item.title, null);
  return {
    folio: 1,
    workspace: 1,
    records,
    pref,
    custom,
    last,
    dims,
    active: data?.subjectTitle,
    catalogVersion: 1,
  };
}
function workspace(full = true) {
  return full
    ? { ...privateState(), subjects: [...library.values()] }
    : { folio: 1, records };
}
async function exportData(full) {
  try {
    if (full) {
      notify("Loading all subjects for workspace export…");
      await ensureAllLoaded();
    }
    download(workspace(full), full ? "Folio-workspace" : "Folio-progress");
    put("exported", new Date().toLocaleString());
  } catch (err) {
    notify("Export failed: " + (err?.message || err));
  }
}
function journal(k, obj) {
  return new Promise((ok, no) => {
    let r = indexedDB.open("folio-recovery", 1);
    r.onerror = no;
    r.onupgradeneeded = () => r.result.createObjectStore("copies");
    r.onsuccess = () => {
      let conn = r.result,
        tx = conn.transaction("copies", obj ? "readwrite" : "readonly"),
        store = tx.objectStore("copies"),
        req = obj ? store.put({ when: Date.now(), obj }, k) : store.get(k);
      tx.oncomplete = () => {
        ok(req.result);
        conn.close();
      };
      tx.onabort = no;
    };
  });
}
function mergeMissing(changes) {
  if (!confirm("Add only records missing locally? Cancel to stop.")) return false;
  for (let k of Object.keys(changes)) if (records[k]) delete changes[k];
  return true;
}
async function restoreData(d) {
  if (!d || typeof d !== "object" || (d.workspace && d.folio !== 1)) throw Error("Invalid backup");
  if (d.folio === 1) {
    if (!d.records || typeof d.records !== "object") throw Error("Missing progress");
    for (let [k, r] of Object.entries(d.records)) {
      if (
        !k.startsWith("[") ||
        !r ||
        typeof r !== "object" ||
        (r.r != null && ![0, 1, 2, 3].includes(r.r)) ||
        (r.note != null && typeof r.note !== "string") ||
        ["marks", "history", "lists"].some((n) => r[n] != null && !Array.isArray(r[n])) ||
        r.marks?.some((m) => typeof m?.text !== "string") ||
        r.lists?.some((l) => typeof l !== "string") ||
        r.history?.some((h) => !Array.isArray(h) || !Number.isFinite(h[0]) || !states[h[1]])
      )
        throw Error("Invalid topic record");
    }
  }
  if (!d.workspace) {
    try {
      await journal("before restore", privateState());
    } catch {}
    return restore(d);
  }
  if (!d.pref || !d.state || !d.last || !Array.isArray(d.custom) || !d.dims)
    throw Error("Incomplete workspace");
  // Embedded subject copies in old backups are ignored: the published
  // catalog is authoritative. Only private records/settings are merged.
  for (let [k, item] of Object.entries(d.state)) {
    if (item == null) continue;
    if (k.startsWith("fold:") && !Array.isArray(item)) throw Error("Invalid section state");
    if (k.startsWith("session:") && (!Array.isArray(item.ids) || !Array.isArray(item.results) ||
        !item.keys || typeof item.style !== "string" || !Number.isInteger(item.pos))) throw Error("Invalid review session");
    if (k.startsWith("resume:") && (typeof item.id !== "string" || typeof item.filter !== "string" ||
        typeof item.query !== "string")) throw Error("Invalid reading position");
  }
  if (d.custom.some(t=>!t || typeof t.name!=="string") || !Number.isFinite(d.pref.cols) ||
      d.pref.cols<1 || d.pref.cols>6 || !Number.isInteger(d.pref.cols)) throw Error("Invalid preferences");
  if (
    !confirm(
      "Restore " +
        Object.keys(d.records).length +
        " study records and settings from this backup? Subjects come from " +
        "the published catalog; any subject copies inside the backup are ignored.",
    )
  )
    return;
  try {
    await journal("before restore", privateState());
  } catch {}
  clearTimeout(posTimer);
  clearTimeout(noteTimer);
  exit();
  Object.assign(records, d.records);
  save();
  for (let n of ["pref", "custom", "last", "dims"]) put({ pref: "prefs", dims: "panes" }[n] || n, d[n]);
  let titles = new Set(catalog.map((s) => s.title)),
    skipped = 0;
  for (let [k, v] of Object.entries(d.state)) {
    if (!/^(session|resume|fold|y):/.test(k)) continue;
    if (titles.size && !titles.has(k.slice(k.indexOf(":") + 1))) {
      skipped++;
      continue;
    }
    put(k, v);
  }
  pref = d.pref;
  custom = d.custom;
  last = d.last;
  dims = d.dims;
  apply();
  let item = catalog.find((s) => s.title === d.active);
  let doc = item
    ? await loadSubject(item)
    : library.get(d.active) || (await loadCatalog());
  openSubject(doc);
  await ensureAllLoaded();
  let known = new Set();
  for (let x of library.values()) for (let k of catalogKeys(x)) known.add(k);
  let unmatched = Object.keys(records).filter((k) => !known.has(k));
  notify(
    "Workspace restored (private data only)" +
      (unmatched.length
        ? " · " + unmatched.length + " record(s) do not match the published catalog and were kept: " + unmatched.slice(0, 5).join(", ")
        : "") +
      (skipped ? " · " + skipped + " state entries for unknown subjects skipped" : ""),
  );
}
async function copies() {
  try {
    let names = ["before restore", "today", "previous"],
      saved = await Promise.all(names.map((n) => journal(n)));
    modal(
      "Local recovery",
      "<p>Download a private workspace copy, then use Restore workspace. Keep a separate backup outside this browser.</p>" +
        saved
          .map((s, i) =>
            s
              ? btn("recover", names[i] + " · " + new Date(s.when).toLocaleString(), "plain", names[i])
              : "",
          )
          .join(""),
    );
  } catch {
    notify("Local recovery unavailable");
  }
}
async function snapshot() {
  if (!db) return;
  try {
    let old = await journal("today");
    if (old && new Date(old.when).toDateString() !== new Date().toDateString())
      await journal("previous", old.obj);
    await journal("today", privateState());
  } catch {
    notify("Recovery unavailable. Export a backup.");
  }
}
function afterBoot() {
  setTimeout(snapshot, 2500);
  setInterval(snapshot, 15 * 60 * 1000);
  if (Object.keys(records).length > 100 && !get("exported", null))
    notify("Keep a private backup · Files → Export workspace");
}
function extra(a, v, e) {
  let t = topics[cur],
    i = +v;
  switch (a) {
    case "help":
      shortcuts();
      break;
    case "bank":
      references(v || "Scholars");
      break;
    case "reading":
      reading();
      break;
    case "commands":
      palette();
      break;
    case "command": {
      let [action, , value] = commands[i];
      closeModal();
      setTimeout(() => act(action, value), 30);
      break;
    }
    case "extras":
      extras();
      break;
    case "workspace":
      exportData(true);
      break;
    case "snapshots":
      copies();
      break;
    case "recover":
      journal(v).then((s) => download(s.obj, "Folio-recovery"));
      break;
    case "mastery":
    case "coverage":
      metrics(a === "mastery");
      break;
    case "saveLists":
      update(t, {
        lists: [
          ...new Set(
            $("#lists")
              .value.split(",")
              .map((x) => x.trim())
              .filter(Boolean),
          ),
        ],
      });
      refresh(t);
      closeModal();
      notify("Saved · Find collections in the filter menu");
      break;
    case "highlight":
      if (selection?.id === t?.key) {
        update(t, { marks: [...(rec(t).marks || []), { ...selection, color: i }] });
        getSelection().removeAllRanges();
        refresh(t);
        show(t, true);
      }
      break;
    case "unmark":
      update(t, { marks: rec(t).marks.filter((_, j) => j !== i) });
      refresh(t);
      show(t, true);
      extras();
      break;
    case "preset":
      if (v === "save") {
        put("layout", { dims, side: sidebar.hidden, cols: pref.cols });
        notify("Layout saved");
        break;
      }
      if (v === "restore") {
        let x = get("layout", null);
        if (!x) return notify("Save a layout first");
        dims = x.dims;
        sidebar.hidden = small() || x.side;
        pref.cols = x.cols;
        put("prefs", pref);
        apply();
      } else {
        sidebar.hidden = small() || v === "deep";
        dims =
          v === "balanced"
            ? {}
            : { left: innerWidth * 0.15, right: innerWidth * (v === "wide" ? 0.62 : 0.73) };
      }
      put("panes", dims);
      resizeNow();
      break;
    case "back":
    case "forward":
      closeModal();
      travel(a === "back" ? -1 : 1);
      break;
    case "global":
      area.value = "Subject";
      searchNow();
      break;
    case "locate": {
      let x = returnId;
      reset();
      go(x);
      break;
    }
    case "hits":
      modal(
        "Other subjects",
        lookup.map((x, j) => btn("hit", esc(x.d.subjectTitle + " · " + x.title), "plain", j)).join(""),
      );
      break;
    case "hit": {
      let x = lookup[i];
      closeModal();
      openSubject(x.d);
      go(x.i);
      break;
    }
    case "retryBoot":
      location.reload();
      break;
    case "retrySubject": {
      let item = catalog.find((s) => s.id === v);
      if (!item) break;
      $("#notice").innerHTML = "";
      let token = ++subjectToken,
        sel = $("#subjects");
      sel.disabled = true;
      notify("Loading " + item.title + "…");
      loadSubject(item)
        .then((doc) => {
          if (token === subjectToken) openSubject(doc);
        })
        .catch((err) => {
          $("#notice").innerHTML =
            "<p>" + esc(err?.message || err) + "</p>" +
            btn("retrySubject", "Retry loading " + esc(item.title), "primary", item.id);
          sel.value = data?.subjectTitle || "";
        })
        .finally(() => (sel.disabled = false));
      break;
    }
    case "recall":
      if (session && !confirm("Replace the paused review queue?")) break;
      exit();
      session = { pos: 0, ids: [t.i], keys: { [t.i]: t.key }, results: [], style: "Full answer" };
      undo = null;
      run();
      break;
    case "repeat": {
      let ids = JSON.parse($("#content").dataset[v]);
      session = {
        pos: 0,
        ids,
        keys: Object.fromEntries(ids.map((i) => [i, topics[i].key])),
        results: [],
        style: "Full answer",
      };
      run();
      break;
    }
    case "ten":
      builder();
      $("#limit").value = "10";
      $("#pool").value = "All selected";
      start();
      break;
    case "clock":
      stopClock();
      let now = Date.now();
      clock = setInterval(() => {
        if (!$("#timer")) return stopClock();
        $("#timer").textContent = Math.floor((Date.now() - now) / 1000) + " s";
      }, 200);
      e.textContent = "Restart";
      break;
    default:
      return false;
  }
  return true;
}
window.addEventListener("pagehide", () => {
  holdTime();
  remember();
  save();
});
window.addEventListener(
  "keydown",
  (e) => {
    let k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === "k" && !dlg.open) {
      e.preventDefault();
      palette();
      return;
    }
    if (dlg.open || e.target.matches("input,textarea,select") || e.target.isContentEditable) return;
    if (e.altKey && ["arrowleft", "arrowright"].includes(k)) {
      e.preventDefault();
      travel(k === "arrowleft" ? -1 : 1);
    }
    if (k === "[") act("nav");
    if (k === "]" && cur >= 0) act("full", "", $("#reader [data-do=full]"));
  },
  true,
);
let touchHold;
grid.addEventListener("pointerdown", (e) => {
  let b = e.target.closest(".title");
  if (e.pointerType !== "touch" || !b) return;
  touchHold = setTimeout(() => {
    let t = topics[b.dataset.v];
    if (t.hint) {
      tip.textContent = t.hint;
      position(tip, b.getBoundingClientRect());
      b.addEventListener(
        "click",
        (ev) => {
          ev.stopPropagation();
          ev.preventDefault();
        },
        { once: true },
      );
    }
  }, 550);
});
for (let ev of ["pointerup", "pointercancel", "pointermove"])
  grid.addEventListener(ev, () => clearTimeout(touchHold));

function references(kind = "Scholars") {
  const patterns = {
    Scholars:
      /\b(anthropologists?|scholars?|sociologists?|ethnographers?|theorists?|authors?|Malinowski|Radcliffe.Brown|Tylor|Morgan|Marx|Boas|White|Srinivas|Ghurye|Elwin|Durkheim|Weber|Frazer|Lévi.Strauss|Bose|Kroeber|Benedict|Mead|Evans.Pritchard|Herskovits|Geertz|Redfield|Ratzel|Spencer|Rivers|Haddon|Sapir|Whorf|Dumont|Murdock|Leach|Fortes|Sahlins|Barth)\b/i,
    "Case studies":
      /\b(case stud(?:y|ies)|case of|examples?|illustrations?|best practices?|e\.g\.|pilot project|success stor(?:y|ies))\b/i,
    Tribes:
      /\b(tribes?|tribals?|PVTGs?|Adivasis?|Gonds?|Todas?|Nuer|Khasi|Andamanese|Santhal|Baiga|Munda|Bhil|Nicobarese|Jarawa|Maori|Trobriand)\b/i,
    "Dates & data": /\b(?:1[5-9]|20)\d{2}\b|\d\s*%|₹/i,
    Highlights: null,
    "Check content": null,
  };
  modal(
    "Reference bank",
    `<div class="row wrap">${Object.keys(patterns)
      .map((k) => btn("bank", k, k === kind ? "on" : "", k))
      .join(
        "",
      )}</div><p class=muted>Source excerpts · keyword matches are suggestions. Verify each in context.</p><input id=bankQuery placeholder="Filter excerpts" style="width:100%" aria-label="Filter excerpts"><div id=bankResults></div>`,
    "bank",
  );
  let list = [],
    seen = new Set();
  for (let t of topics) {
    if (kind === "Highlights") {
      for (let m of rec(t).marks || []) list.push([t, m.text]);
      continue;
    }
    if (kind === "Check content") {
      let issues = [
        !t.hint ? "Missing summary" : "",
        !t.body ? "Missing answer" : "",
        seen.has(t.title) ? "Repeated title" : "",
        /valid (?:parseable )?json|json array|digital study partner|no extra text/i.test(t.body)
          ? "Possible prompt text"
          : "",
      ].filter(Boolean);
      seen.add(t.title);
      if (issues.length) list.push([t, issues.join(" · ")]);
      continue;
    }
    let p = patterns[kind],
      s = t.body,
      i = s.search(p);
    if (i < 0) {
      s = t.title + " · " + t.hint;
      i = s.search(p);
    }
    if (i >= 0)
      list.push([
        t,
        (i > 60 ? "…" : "") + s.slice(Math.max(0, i - 60), i + 135) + (i + 135 < s.length ? "…" : ""),
      ]);
  }
  let input = $("#bankQuery"),
    out = $("#bankResults"),
    limit = 35;
  function display() {
    let f = norm(input.value),
      hits = list.filter(([t, s]) => norm(t.title + " " + s).includes(f));
    out.innerHTML =
      `<p>${hits.length} matches</p>` +
      hits
        .slice(0, limit)
        .map(([t, s]) => btn("recent", `<span><b>${esc(t.title)}</b><br>${esc(s)}</span>`, "plain", t.i))
        .join("") +
      (limit < hits.length ? "<button id=bankMore>Show more</button>" : "");
    if ($("#bankMore"))
      $("#bankMore").onclick = () => {
        limit += 35;
        display();
      };
  }
  input.oninput = () => {
    limit = 35;
    display();
  };
  display();
}
function holdTime() {
  if (mode === "run" && session && session.tick) {
    session.elapsed = (session.elapsed || 0) + Date.now() - session.tick;
    session.tick = 0;
    put(key("session"), session);
  }
}
function shortcuts() {
  modal(
    "Shortcuts & study tools",
    `<p><kbd>Ctrl / ⌘ K</kbd> Find actions or topics · <kbd>/</kbd> Search · <kbd>Enter</kbd> First result</p>
 <p><kbd>←</kbd> <kbd>→</kbd> Previous or next topic · <kbd>↑</kbd> <kbd>↓</kbd> Scroll then change topics</p>
 <p><kbd>Alt ←</kbd> <kbd>Alt →</kbd> Reading history · <kbd>[</kbd> Syllabus · <kbd>]</kbd> Focus · <kbd>Esc</kbd> Return</p>
 <p><kbd>N</kbd> Note · <kbd>B</kbd> Bookmark · <kbd>F</kbd> Fullscreen · <kbd>H</kbd> Keywords</p>
 <p><kbd>R</kbd> Review · <kbd>Space</kbd> Reveal · <kbd>S</kbd> Skip · <kbd>1</kbd> Weak · <kbd>2</kbd> Partial · <kbd>3</kbd> Strong · <kbd>Z</kbd> Undo last rating</p>
 <p>Double-click a topic to locate it in the syllabus. Double-click a section in the sidebar to isolate it. Drag a divider or double-click to reset. Select note text to highlight. Open More to save collections or find related topics.</p>
 <p>Collapse all keeps your last topic open. Continue restores your reading position. On phones swipe across the text to move between topics.</p>
 <div class="row wrap">${btn("bank", "Reference bank")}${btn("reading", "Reading settings")}${btn("files", "Backups")}</div>`,
  );
}

async function boot() {
  apply();
  let seed = await loadCatalog();
  new Promise((ok, no) => {
    let r = indexedDB.open("folio-desk", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("subjects");
    r.onerror = r.onblocked = no;
    r.onsuccess = () => ok(r.result);
  })
    .then((conn) => (db = conn))
    .catch(() => {});
  openSubject(library.get(get("active", "")) || seed);
  afterBoot();
}
boot().catch((err) => {
  grid.innerHTML =
    "<p>" + esc(err?.message || err || "Could not load the catalog") + "</p>" +
    btn("retryBoot", "Retry", "primary");
});

