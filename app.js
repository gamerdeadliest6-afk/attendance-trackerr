import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  signOut,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const APP_VERSION = "2.0";

// All dates are local calendar dates. Period indices are 1-based, including after lunch.
const COURSES = {
  "BSM-160": ["Engineering Mathematics II", "Mathematics II", "#8266b5", "math", ["Lecture", "Tutorial"]],
  "BSM-181": ["Engineering Physics", "Engineering Physics", "#3f9072", "atom", ["Lecture", "Lab"]],
  "BCS-160": ["Introduction to C Programming", "C Programming", "#3489ac", "code", ["Lecture", "Lab"]],
  "BEE-159": ["Basics of Electrical Machines & Protective Equipment", "Electrical Machines", "#b06b29", "bolt", ["Lecture", "Lab"]],
  "BHS-151": ["Universal Human Values", "Human Values", "#b45f7d", "people", ["Lecture", "Tutorial"]],
  "BEE-161": ["Design Thinking in Electrical Systems", "Design Thinking", "#9f8140", "bulb", ["Lab"]],
  "ECA-II": ["Extra-Curricular Activities II", "ECA-II", "#598197", "flag", ["Activity"]]
};
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const PERIODS = [
  ["I", "9:30", "10:20"], ["II", "10:20", "11:10"], ["III", "11:10", "12:00"],
  ["IV", "12:00", "12:50"], ["V", "14:20", "15:10"], ["VI", "15:10", "16:00"],
  ["VII", "16:00", "16:50"]
];
const STATUSES = ["Present", "Absent", "Cancelled"];
const STATUS_ICONS = {Present: "check", Absent: "x", Cancelled: "minus"};
const DEFAULTS = {target: 75, lab: "P1", tutorial: "T1", eca: false, labUnits: "periods", split: false, theme: "system"};
const SEED = [
  [1,1,1,"BSM-160"], [1,2,2,"BSM-181"], [1,3,3,"BSM-160","Tutorial","T1"],
  [1,4,4,"BHS-151"], [1,6,6,"BHS-151","Tutorial","T2"], [1,7,7,"ECA-II","Activity"],
  [2,1,1,"BSM-160"], [2,2,2,"BSM-181"], [2,4,4,"BCS-160"], [2,7,7,"ECA-II","Activity"],
  [3,1,2,"BSM-181","Lab","P1"], [3,3,3,"BEE-159"], [3,4,4,"BCS-160"], [3,5,5,"BSM-181"],
  [4,1,4,"BEE-159","Lab","P1"], [4,1,2,"BEE-161","Lab","P2"], [4,3,4,"BCS-160","Lab","P2"],
  [4,5,5,"BSM-160"], [4,6,7,"BSM-181","Lab","P2"],
  [5,1,4,"BEE-159","Lab","P2"], [5,1,2,"BEE-161","Lab","P1"], [5,3,4,"BCS-160","Lab","P1"],
  [5,5,5,"BSM-160","Tutorial","T2"], [5,6,6,"BHS-151"], [5,7,7,"BHS-151","Tutorial","T1"],
  [6,1,1,"BCS-160"], [6,2,2,"BHS-151"], [6,3,3,"BEE-159"]
];

function fresh(profile = {name: "", rollNumber: "", profileComplete: false}) {
  return {
    version: 1,
    updatedAt: 0,
    profile: {
      name: typeof profile.name === "string" ? profile.name : "",
      rollNumber: typeof profile.rollNumber === "string" ? profile.rollNumber : "",
      profileComplete: Boolean(profile.profileComplete)
    },
    settings: {...DEFAULTS},
    starts: [],
    marks: [],
    slots: SEED.map(([day, first, last, code, kind = "Lecture", batch = "All"], i) =>
      ({id: "s" + (i + 1), day, first, last, code, kind, batch}))
  };
}
function localDate(d = new Date()) {
  return [String(d.getFullYear()).padStart(4, "0"), String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")].join("-");
}
function dayOf(s) { return new Date(s + "T12:00:00").getDay(); }
function isDate(s) {
  return typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && s >= "0001-01-01" &&
    localDate(new Date(s + "T12:00:00")) === s;
}
function dateLabel(s, options = {weekday: "long", day: "numeric", month: "long", year: "numeric"}) {
  return new Date(s + "T12:00:00").toLocaleDateString("en-IN", options);
}
function groups(kind) {
  if (kind === "Lab") return ["All", "P1", "P2"];
  if (kind === "Tutorial") return ["All", "T1", "T2"];
  return ["All"];
}
function check(ok, message) { if (!ok) throw new Error(message); }
function integer(n, lo, hi) { return Number.isInteger(n) && n >= lo && n <= hi; }
function validSlot(v) {
  return v && typeof v.id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(v.id) &&
    integer(v.day, 0, 6) && integer(v.first, 1, 7) && integer(v.last, v.first, 7) &&
    typeof v.code === "string" && Object.hasOwn(COURSES, v.code) && COURSES[v.code][4].includes(v.kind) && groups(v.kind).includes(v.batch);
}
function unique(list, key) {
  return new Set(list.map(key)).size === list.length;
}
function validate(s) {
  check(s && s.version === 1 && s.settings && Array.isArray(s.slots) &&
    Array.isArray(s.starts) && Array.isArray(s.marks), "This file is not a version 1 Attendance Tracker backup.");
  const f = s.settings;
  check(typeof f.target === "number" && f.target >= 0.01 && f.target <= 100 &&
    Math.round(f.target * 100) / 100 === f.target && ["P1","P2"].includes(f.lab) &&
    ["T1","T2"].includes(f.tutorial) && typeof f.eca === "boolean" && typeof f.split === "boolean" &&
    ["periods","session"].includes(f.labUnits) && ["system","dark","light"].includes(f.theme), "Invalid settings.");
  check(s.slots.every(x => validSlot(x) && x.date === undefined && x.status === undefined) && unique(s.slots, x => x.id), "Invalid or duplicate timetable class.");
  check(s.starts.every(x => x && typeof x.code === "string" && Object.hasOwn(COURSES, x.code) &&
    (x.kind === "Unassigned" || COURSES[x.code][4].includes(x.kind)) &&
    integer(x.t, 0, 1000000) && integer(x.p, 0, x.t)) &&
    unique(s.starts, x => x.code + "/" + x.kind), "Invalid or duplicate starting count.");
  check(s.marks.every(x => validSlot(x) && isDate(x.date) && dayOf(x.date) === x.day &&
    STATUSES.includes(x.status)) && unique(s.marks, x => x.date + "/" + x.id), "Invalid or duplicate attendance mark.");
  return {
    version: 1,
    updatedAt: typeof s.updatedAt === "number" ? s.updatedAt : 0,
    profile: {
      name: typeof s.profile?.name === "string" ? s.profile.name : "",
      rollNumber: typeof s.profile?.rollNumber === "string" ? s.profile.rollNumber : "",
      profileComplete: Boolean(s.profile?.profileComplete)
    },
    settings: {...f},
    starts: s.starts,
    marks: s.marks,
    slots: s.slots
  };
}
// Integer basis points preserve every threshold. The status always uses the unrounded counts.
function standing(p, t, target) {
  if (!t) return {pct: "—", value: 0, tone: "neutral", message: "No classes counted yet"};
  const value = 100 * p / t;
  const pct = Number(value.toFixed(1)) + "%";
  const basis = Math.round(target * 100);
  const margin = 10000 * p - basis * t;
  if (margin >= 0) {
    const n = Math.floor(margin / basis);
    return {pct, value, tone: n ? "good" : "warn", message: `You can skip ${n} more ${n === 1 ? "class" : "classes"}`};
  }
  if (basis === 10000) return {pct, value, tone: "bad", message: "100% is unreachable with a recorded absence"};
  const n = Math.ceil(-margin / (10000 - basis));
  return {pct, value, tone: "bad", message: `Attend the next ${n} ${n === 1 ? "class" : "classes"} in a row`};
}
function units(x, settings) {
  return x.kind === "Lab" && settings.labUnits === "periods" ? x.last - x.first + 1 : 1;
}
function inBatch(x, f) {
  return (x.code !== "ECA-II" || f.eca) && ["All", f.lab, f.tutorial].includes(x.batch);
}
function onDate(s, date) {
  const slots = new Map(s.slots.filter(x => x.day === dayOf(date)).map(x => [x.id, x]));
  for (const x of s.marks) if (x.date === date) slots.set(x.id, x);
  return [...slots.values()].filter(x => inBatch(x, s.settings)).sort(byPeriod);
}
function byPeriod(a, b) { return a.first - b.first || b.last - a.last || a.code.localeCompare(b.code); }
function totals(s, code, kind) {
  const include = x => (s.settings.eca || x.code !== "ECA-II") && (!code || x.code === code) && (!kind || x.kind === kind);
  let p = 0, t = 0;
  for (const x of s.starts) if (include(x)) { p += x.p; t += x.t; }
  for (const x of s.marks) if (include(x) && x.status !== "Cancelled") {
    const n = units(x, s.settings);
    t += n;
    if (x.status === "Present") p += n;
  }
  return {p, t, ...standing(p, t, s.settings.target)};
}
function overlap(a, b) {
  if (a.day !== b.day || a.last < b.first || b.last < a.first) return false;
  return !(a.batch !== "All" && b.batch !== "All" && a.batch[0] === b.batch[0] && a.batch !== b.batch);
}

// Storage keys
const BASE_PATH = new URL("./", location.href).pathname;
const LEGACY_KEY = "attendance-tracker:v1:" + BASE_PATH;
function userKey(uid) { return "attendance-tracker:v2:" + BASE_PATH + ":" + uid; }
function metaKey(uid) { return userKey(uid) + ":meta"; }
function legacyHandledKey(uid) { return userKey(uid) + ":legacyHandled"; }

// Firebase initialisation
const isConfigured = firebaseConfig &&
  typeof firebaseConfig.apiKey === "string" &&
  firebaseConfig.apiKey &&
  !firebaseConfig.apiKey.includes("PASTE_YOUR");

let fbApp = null, auth = null, db = null;
if (isConfigured) {
  fbApp = initializeApp(firebaseConfig);
  auth = getAuth(fbApp);
  db = getFirestore(fbApp);
}

const main = document.querySelector("#main");
const dialog = document.querySelector("#dialog");
const nav = document.querySelector("#nav");
const syncBadge = document.querySelector("#sync-status");
const systemDark = matchMedia("(prefers-color-scheme: dark)");

let selectedDate = localDate(), lastToday = selectedDate, tableDay = dayOf(selectedDate);
let offlineState = "Checking offline storage…", locked = "", state = fresh(), timer;
let currentUser = null;
let authReady = !isConfigured;
let authMode = "login"; // "login" | "signup" | "forgot"
let authMessage = {error: "", success: ""};
let syncTimer = null;
let syncInFlight = false;
let pendingSignupName = "";

function setSyncStatus(mode, text) {
  if (!syncBadge) return;
  if (!currentUser) {
    syncBadge.hidden = true;
    syncBadge.textContent = "";
    delete syncBadge.dataset.state;
    return;
  }
  syncBadge.hidden = false;
  syncBadge.dataset.state = mode;
  syncBadge.textContent = text;
}

function getPendingSync(uid) {
  try { return JSON.parse(localStorage.getItem(metaKey(uid)) || "{}").pendingSync === true; }
  catch { return false; }
}
function setPendingSync(uid, pending) {
  try { localStorage.setItem(metaKey(uid), JSON.stringify({pendingSync: Boolean(pending)})); }
  catch { /* ignore quota errors for meta */ }
}

function readState(uid = currentUser?.uid) {
  if (!uid) return fresh();
  const raw = localStorage.getItem(userKey(uid));
  return raw === null ? fresh() : validate(JSON.parse(raw));
}
function reload() {
  if (!currentUser) { state = fresh(); locked = ""; return; }
  try { state = readState(currentUser.uid); locked = ""; }
  catch { locked = "Your saved register could not be opened. Download a recovery copy or reset the register."; }
}

const paths = {
  today: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18m-13 5 2 2 5-5"/>',
  subjects: '<path d="M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14"/>',
  timetable: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16m-6-5h18"/>',
  settings: '<path d="M3 7h7m4 0h7M3 17h11m4 0h3"/><circle cx="12" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>',
  about: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4m0-4h.01"/>',
  check: '<path d="m5 12 4 4L19 6"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>',
  minus: '<path d="M5 12h14"/>', right: '<path d="m9 5 7 7-7 7"/>',
  left: '<path d="m15 5-7 7 7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="m4 16 11-11 4 4L8 20l-5 1zM13 7l4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/>',
  chart: '<path d="M4 19h16M6 15v-4m6 4V7m6 8V4"/>',
  math: '<path d="M18 5H6l7 7-7 7h12"/>',
  atom: '<ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(38 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-38 12 12)"/><circle cx="12" cy="12" r=".8"/>',
  code: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-13h-8z"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m0-15a3 3 0 0 1 0 6m1 3q5 0 5 6"/>',
  bulb: '<path d="M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM9 20h6"/>',
  flag: '<path d="M5 21V3q4-2 7 1t7 0v9q-4 2-7-1t-7 0"/>'
};
function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}
function esc(value) {
  return String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[ch]);
}
function notify(msg) {
  clearTimeout(timer);
  const t = document.querySelector("#toast");
  t.textContent = msg;
  timer = setTimeout(() => { t.textContent = ""; }, 3200);
}
function theme() {
  const f = state.settings.theme;
  document.documentElement.dataset.theme = (f === "system" ? systemDark.matches : f === "dark") ? "dark" : "light";
}
function options(values, selected) {
  return values.map(item => {
    const [v, label] = Array.isArray(item) ? item : [item, item];
    return `<option value="${esc(v)}" ${v === selected ? "selected" : ""}>${esc(label)}</option>`;
  }).join("");
}
function periodText(x) {
  const a = PERIODS[x.first-1], b = PERIODS[x.last-1];
  return `${a[0]}${x.first === x.last ? "" : "–" + b[0]} · ${a[1]}–${b[2]}`;
}
function subjectStyle(code) { return `style="--subject:${COURSES[code][2]}"`; }
function ident(code) { return `<span class="swatch"></span><span class="code">${code}</span>`; }
function screenHead(title, blurb, action = "") {
  return `<div class="page-head split"><div><p class="eyebrow">Electrical Engineering · Sem II · Sec B</p>
    <h1>${title}</h1><p class="sub">${blurb}</p></div>${action}</div>`;
}
function fullStats(a) { return `<span class="signal ${a.tone}">${a.message}</span>`; }
function gauge(a) {
  const target = state.settings.target;
  function pt(v, r) {
    const angle = Math.PI * (1 - v/100);
    return [85 + r * Math.cos(angle), 80 - r * Math.sin(angle)];
  }
  function tick(v, inner, outer, color, weight) {
    const [x,y] = pt(v,inner), [u,w] = pt(v,outer);
    return `<path d="M${x} ${y}L${u} ${w}" stroke="${color}" stroke-width="${weight}"/>`;
  }
  const ticks = Array.from({length:21}, (_,i) => tick(i*5, 48, i%5 ? 51 : 54, "#83a798", 1)).join("");
  return `<div class="dial"><svg viewBox="0 0 170 91" aria-hidden="true">${ticks}
    <path d="M20 80a65 65 0 0 1 130 0" fill="none" stroke="#3b6253" stroke-width="10" stroke-linecap="round"/>
    ${a.value ? `<path d="M20 80a65 65 0 0 1 130 0" pathLength="100" stroke-dasharray="${a.value} 100" fill="none" stroke="#c1ea9a" stroke-width="10" stroke-linecap="round"/>` : ""}
    ${tick(target,58,74,"#f3efd1",2.4)}
    <circle cx="85" cy="80" r="4" fill="#c1ea9a"/>
    ${a.t ? tick(a.value,0,42,"#c1ea9a",2.4) : ""}</svg><span>${target}% target</span></div>`;
}
function hero(a) {
  return `<section class="hero" aria-label="Overall attendance"><div><p class="hero-label">${icon("chart")} Overall attendance</p>
    <p class="big-number">${a.pct}</p><p class="hero-note">${a.p} attended / ${a.t} held</p></div>${gauge(a)}</section>`;
}
function visibleCodes() { return Object.keys(COURSES).filter(c => state.settings.eca || c !== "ECA-II"); }
function subjectRows() {
  return visibleCodes().map(code => {
    const a = totals(state, code), c = COURSES[code];
    return `<button type="button" class="summary-row" data-go="#subject/${code}" ${subjectStyle(code)}>
      <span class="subject-tile">${icon(c[3])}</span><span class="summary-text"><strong>${c[1]}</strong>
      <small>${a.t ? a.message : code}</small></span><span class="pct">${a.pct}</span></button>`;
  }).join("");
}
function classCard(x) {
  return `<article class="card" ${subjectStyle(x.code)}><div class="split card-head"><div>
    <div class="ident">${ident(x.code)} <span class="time-label">· ${x.kind} · ${x.batch}</span></div>
    <h3>${COURSES[x.code][0]}</h3><p class="time-label">${periodText(x)}</p></div></div>
    <div class="mark-row" role="group" aria-label="Mark ${x.code}, period ${PERIODS[x.first-1][0]}">
      ${STATUSES.map(s => `<button class="mark" data-mark="${x.id}" data-status="${s}" aria-pressed="${x.status === s}">${icon(STATUS_ICONS[s])} ${s}</button>`).join("")}
    </div>${x.status ? `<button class="undo" data-undo="${x.id}">Undo mark</button>` : ""}</article>`;
}
function firstNameOf() {
  const raw = (state.profile?.name || currentUser?.displayName || "").trim();
  return raw ? raw.split(/\s+/)[0] : "";
}
function verificationBanner() {
  if (!currentUser || currentUser.emailVerified) return "";
  return `<div class="verify-banner" role="status">
    <span>Please verify your email (<strong>${esc(currentUser.email)}</strong>). Check your inbox or spam folder.</span>
    <div class="actions">
      <button type="button" data-resend-verify>Resend email</button>
      <button type="button" data-check-verify>I've verified</button>
    </div>
  </div>`;
}
function todayView() {
  const rows = onDate(state, selectedDate), marked = rows.filter(x => x.status).length;
  const picker = `<label class="date-control"><span aria-hidden="true">${icon("today")} Date</span><input class="selected-date" type="date" id="date" min="0001-01-01" max="${localDate()}" value="${selectedDate}" aria-label="Select register date"></label>`;
  const first = firstNameOf();
  const greeting = first ? `Hi, ${esc(first)} · ` : "";
  return `<div class="page-head"><p class="eyebrow">${greeting}Electrical Engineering · Sem II · Sec B</p><div class="split"><div>
    <h1>${selectedDate === localDate() ? "Today" : "Past register"}</h1><p class="sub">${dateLabel(selectedDate)}</p></div>${picker}</div></div>` +
    hero(totals(state)) + `<div class="today-grid"><section><div class="section-head split"><h2>Class register</h2>
    <span class="count">${marked}/${rows.length} marked</span></div>
    <div class="stack">${rows.map(classCard).join("") || '<div class="empty"><h3>No classes scheduled</h3><p class="sub">Pick another date or add a class in Timetable.</p></div>'}</div></section>
    <aside><div class="section-head split"><h2>Subject overview</h2><a class="small-link" href="#subjects">View all ${icon("right")}</a></div>
    <div class="subject-box">${subjectRows()}</div></aside></div>`;
}
function groupKinds(code) {
  if (!state.settings.split) return [""];
  const kinds = [...COURSES[code][4]];
  if (state.starts.some(x => x.code === code && x.kind === "Unassigned" && x.t)) kinds.push("Unassigned");
  return kinds;
}
function progress(a) { return `<div class="bar" aria-hidden="true"><i style="--value:${a.value}%"></i></div>`; }
function subjectCard(code, kind) {
  const a = totals(state, code, kind), name = COURSES[code][0];
  return `<button class="card subject-card" ${subjectStyle(code)} data-go="#subject/${code}${kind ? "/" + kind : ""}">
    <span class="ident">${ident(code)}${kind ? " · " + kind : ""}</span><span class="split"><strong>${name}</strong>
    <span class="pct">${a.pct}</span></span><span class="meta">${a.p} attended / ${a.t} held</span>
    ${progress(a)}${fullStats(a)}</button>`;
}
function subjectsView() {
  const cards = visibleCodes().flatMap(c => groupKinds(c).map(k => subjectCard(c,k)));
  return screenHead("Subjects", "Open a subject to see its history and set starting counts.") + hero(totals(state)) +
    `<div class="section-head split"><h2>Subject attendance</h2><span class="count">${state.settings.target}% target</span></div>
    <div class="subject-grid">${cards.join("")}</div>`;
}
function iconButton(action, label, imageName) {
  return `<button class="icon-button" ${action} aria-label="${esc(label)}" title="${esc(label)}">${icon(imageName)}</button>`;
}
function recordRow(x) {
  return `<div class="history-row split"><div><strong>${dateLabel(x.date,{day:"numeric",month:"short",year:"numeric"})}</strong>
    <p class="meta">${x.kind} · ${x.batch} · ${periodText(x)}</p><p class="meta">${x.status} · ${x.status === "Cancelled" ? 0 : units(x,state.settings)} counted</p></div>
    <div class="actions">${iconButton(`data-record="${x.date}/${x.id}"`,"Edit mark","edit")}
    ${iconButton(`data-erase="${x.date}/${x.id}"`,"Delete mark","trash")}</div></div>`;
}
function detail(code, kind = "") {
  const a = totals(state,code,kind), history = state.marks.filter(x => x.code === code && (!kind || kind === x.kind))
    .sort((x,y) => y.date.localeCompare(x.date) || byPeriod(x,y));
  const starts = state.starts.filter(x => x.code === code && (!kind || x.kind === kind));
  return `<a class="small-link" href="#subjects">${icon("left")} Subjects</a><div class="detail-head page-head"><p class="eyebrow">${code} · ${kind || "All class types"}</p>
    <h1>${COURSES[code][0]}</h1></div><div class="group stack"><section class="panel" ${subjectStyle(code)}>
    <div class="split"><h2>${a.pct}</h2><span class="meta">${a.p} attended / ${a.t} held</span></div>${progress(a)}${fullStats(a)}</section>
    <section class="panel"><div class="split"><h2>Starting counts</h2><button data-start="${code}" data-kind="${kind}">Edit</button></div>
    <p class="meta">${starts.length ? starts.map(x => `${x.kind}: ${x.p} attended / ${x.t} held`).join(" · ") : "0 attended / 0 held"}</p></section>
    <section><div class="section-head split"><h2>Class history</h2><span class="count">${history.length} marks</span></div>
    <div class="panel">${history.map(recordRow).join("") || '<p class="meta">Your dated marks will appear here.</p>'}</div></section></div>`;
}
function timetableView() {
  const rows = state.slots.filter(x => x.day === tableDay).sort(byPeriod);
  return screenHead("Timetable","Weekly classes for all batches.",'<button class="primary" data-add>+ Add class</button>') +
    `<div class="group"><div class="day-tabs" aria-label="Day of week">${[1,2,3,4,5,6,0].map(i =>
      `<button aria-pressed="${tableDay === i}" data-day="${i}">${DAYS[i].slice(0,3)}</button>`).join("")}</div>
    <div class="section-head split"><h2>${DAYS[tableDay]}</h2><span class="count">${rows.length} scheduled</span></div><div class="stack">${rows.map(x =>
      `<article class="card split" ${subjectStyle(x.code)}><div><div class="ident">${ident(x.code)} · ${x.kind} · ${x.batch}</div>
      <h3>${COURSES[x.code][0]}</h3><p class="meta">${periodText(x)}</p></div><div class="actions">
      ${iconButton(`data-slot="${x.id}"`,"Edit class","edit")}${iconButton(`data-remove="${x.id}"`,"Remove class","trash")}</div></article>`).join("") ||
      '<div class="empty"><p>No classes scheduled.</p></div>'}</div></div>`;
}
function setting(key,label,choices) {
  return `<div class="setting"><label for="f-${key}">${label}</label><select id="f-${key}" data-setting="${key}">
    ${options(choices,state.settings[key])}</select></div>`;
}
function settingsView() {
  const f = state.settings;
  const p = state.profile || {name: "", rollNumber: ""};
  return screenHead("Settings","Personalise your register, profile and cloud account.") + `<div class="group stack">
    <section class="panel"><h2>Profile</h2>
      <form id="profile-form" class="form-fields">
        <label class="field">Full name<input id="prof-name" type="text" maxlength="80" required value="${esc(p.name)}"></label>
        <label class="field">Roll number (optional)<input id="prof-roll" type="text" maxlength="40" value="${esc(p.rollNumber)}" placeholder="e.g. 2025041001"></label>
        <div class="actions"><button type="submit" class="primary">Save profile</button></div>
      </form>
    </section>
    <section class="panel"><h2>Attendance</h2>
    <form id="target-form" class="setting"><label for="target">Target percentage</label><div class="row"><input id="target" type="number" min="0.01" max="100" step="0.01" required value="${f.target}"><button>Save</button></div></form>
    ${setting("lab","My lab batch",["P1","P2"])}${setting("tutorial","My tutorial batch",["T1","T2"])}
    <label class="setting">Track ECA-II<input data-setting="eca" type="checkbox" ${f.eca ? "checked" : ""}></label>
    ${setting("labUnits","Lab counting",[["periods","Number of periods"],["session","One per lab"]])}
    ${setting("split","Subject percentages",[[false,"Combined"],[true,"Separate by type"]])}
    <p class="meta">Lab counting applies to dated marks. Starting counts use the attendance units you enter.</p></section>
    <section class="panel"><h2>Appearance &amp; offline</h2>${setting("theme","Theme",[["system","Phone theme"],["light","Light"],["dark","Dark"]])}
    <div class="setting"><strong>Offline access</strong><span id="offline" class="meta" role="status">${esc(offlineState)}</span></div></section>
    <section class="panel"><h2>Backup &amp; restore</h2><p class="meta">A JSON backup includes all marks, starting counts, timetable and settings.</p>
    <div class="actions"><button data-export>Export JSON</button><button data-import>Import JSON</button></div>
    <input type="file" id="file" accept=".json,application/json" hidden></section>
    <section class="panel"><h2>Account</h2>
      <div class="setting"><strong>Signed in as</strong><span class="meta">${esc(currentUser?.email || "")}</span></div>
      <div class="setting"><strong>Email status</strong><span class="meta">${currentUser?.emailVerified ? "Verified" : "Not verified yet"}</span></div>
      <div class="actions" style="margin-top:12px;">
        <button type="button" data-logout>Log out</button>
        <button type="button" class="danger" data-delete-account>Delete my account</button>
      </div>
    </section>
    <section class="panel"><h2>Reset register</h2><p class="meta">Erase saved marks and restore the original timetable and settings.</p>
    <div class="actions"><button class="danger" data-reset>Reset all data</button></div></section>
    <a class="small-link" href="./privacy-policy.html">Privacy policy ${icon("right")}</a></div>`;
}
function aboutView() {
  return screenHead("About", "App details and developer credits.") +
    `<div class="group stack">
      <section class="credit-card">
        <p class="eyebrow">Credits</p>
        <p class="credit-name">Designed and developed by Krishna Kant Saroj</p>
        <p class="credit-role">B.Tech Electrical Engineering, M.M.M. University of Technology, Gorakhpur</p>
      </section>
      <section class="panel">
        <h2>Attendance Tracker · v${APP_VERSION}</h2>
        <p class="meta" style="margin-top:6px;">An offline-first college attendance register with instant marking, batch-aware timetables, target skip/attend advice, and secure cloud sync across your devices.</p>
        <div class="actions" style="margin-top:14px;">
          <a class="button" href="./privacy-policy.html" style="text-decoration:none;">Privacy policy</a>
        </div>
      </section>
    </div>`;
}
function authView() {
  if (!isConfigured) {
    return `<div class="auth-shell"><section class="auth-card">
      <p class="eyebrow">Setup required</p>
      <h1>Connect Firebase</h1>
      <p class="sub">Open <code>firebase-config.js</code> and paste your Firebase project values to enable login and cloud sync.</p>
    </section></div>`;
  }
  const errHtml = authMessage.error ? `<p class="error" role="alert" style="margin-top:12px;">${esc(authMessage.error)}</p>` : "";
  const okHtml = authMessage.success ? `<p class="success" role="status" style="margin-top:12px;">${esc(authMessage.success)}</p>` : "";

  if (authMode === "forgot") {
    return `<div class="auth-shell"><section class="auth-card">
      <p class="eyebrow">Attendance Tracker</p>
      <h1>Reset password</h1>
      <p class="sub">Enter your email address and we will send you a password reset link.</p>
      <form id="auth-forgot-form" class="form-fields">
        <label class="field">Email<input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label>
        <button class="primary" type="submit">Send reset email</button>
      </form>
      ${errHtml}${okHtml}
      <button type="button" class="text-btn" data-auth-mode="login">Back to log in</button>
    </section></div>`;
  }

  const tabs = `<div class="auth-tabs" role="tablist">
    <button type="button" data-auth-mode="login" aria-pressed="${authMode === "login"}">Log in</button>
    <button type="button" data-auth-mode="signup" aria-pressed="${authMode === "signup"}">Sign up</button>
  </div>`;

  if (authMode === "signup") {
    return `<div class="auth-shell"><section class="auth-card">
      <p class="eyebrow">Attendance Tracker</p>
      <h1>Create account</h1>
      <p class="sub">Save your attendance in the cloud and access it from any phone.</p>
      ${tabs}
      <form id="auth-signup-form" class="form-fields">
        <label class="field">Full name<input name="name" type="text" autocomplete="name" maxlength="80" required placeholder="Your full name"></label>
        <label class="field">Email<input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label>
        <label class="field">Password<input name="password" type="password" autocomplete="new-password" minlength="6" required placeholder="At least 6 characters"></label>
        <label class="field">Confirm password<input name="confirm" type="password" autocomplete="new-password" minlength="6" required placeholder="Re-enter password"></label>
        <button class="primary" type="submit">Create account</button>
      </form>
      ${errHtml}${okHtml}
      <p class="meta" style="margin-top:14px;"><a href="./privacy-policy.html">Privacy policy</a></p>
    </section></div>`;
  }

  return `<div class="auth-shell"><section class="auth-card">
    <p class="eyebrow">Attendance Tracker</p>
    <h1>Welcome back</h1>
    <p class="sub">Log in with your email to open your attendance register.</p>
    ${tabs}
    <form id="auth-login-form" class="form-fields">
      <label class="field">Email<input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label>
      <label class="field">Password<input name="password" type="password" autocomplete="current-password" required placeholder="Your password"></label>
      <button class="primary" type="submit">Log in</button>
    </form>
    ${errHtml}${okHtml}
    <div class="split" style="margin-top:10px;">
      <button type="button" class="text-btn" data-auth-mode="forgot">Forgot password?</button>
      <a class="meta" href="./privacy-policy.html">Privacy policy</a>
    </div>
  </section></div>`;
}
function profileSetupView() {
  const preName = state.profile?.name || currentUser?.displayName || "";
  return `<div class="auth-shell"><section class="auth-card">
    <p class="eyebrow">One-time setup</p>
    <h1>Your profile</h1>
    <p class="sub">Tell us your batch and target so your timetable and percentages match your classes.</p>
    <form id="setup-profile-form" class="form-fields">
      <label class="field">Full name<input name="name" type="text" maxlength="80" required value="${esc(preName)}" placeholder="Your full name"></label>
      <label class="field">Roll number (optional)<input name="rollNumber" type="text" maxlength="40" value="${esc(state.profile?.rollNumber || "")}" placeholder="e.g. 2025041001"></label>
      <div class="pair">
        <label class="field">Lab batch<select name="lab">${options(["P1","P2"], state.settings.lab)}</select></label>
        <label class="field">Tutorial batch<select name="tutorial">${options(["T1","T2"], state.settings.tutorial)}</select></label>
      </div>
      <label class="field">Target percentage<input name="target" type="number" min="0.01" max="100" step="0.01" required value="${state.settings.target}"></label>
      <button class="primary" type="submit">Start tracking</button>
    </form>
  </section></div>`;
}

const TABS = ["Today","Subjects","Timetable","Settings","About"];
function render() {
  theme();
  if (!authReady) {
    nav.innerHTML = "";
    main.innerHTML = `<div class="auth-shell"><section class="auth-card"><p class="eyebrow">Attendance Tracker</p><h2>Loading…</h2></section></div>`;
    return;
  }
  if (!currentUser) {
    nav.innerHTML = "";
    setSyncStatus("", "");
    main.innerHTML = authView();
    document.title = "Log in · Attendance Tracker";
    return;
  }
  if (!state.profile?.profileComplete) {
    nav.innerHTML = "";
    main.innerHTML = profileSetupView();
    document.title = "Profile setup · Attendance Tracker";
    return;
  }
  const [route,code,kind] = location.hash.slice(1).split("/");
  const sub = route === "subject" && visibleCodes().includes(code) &&
    (!kind || [...COURSES[code][4],"Unassigned"].includes(kind));
  const tab = sub ? "subjects" : TABS.map(x => x.toLowerCase()).includes(route) ? route : "today";
  nav.innerHTML = TABS.map(x => `<a class="nav-link" href="#${x.toLowerCase()}" ${x.toLowerCase() === tab ? 'aria-current="page"' : ""}>
    ${icon(x.toLowerCase())}${x}</a>`).join("");
  if (locked) {
    main.innerHTML = `<h1>Register recovery</h1><p class="sub">${locked}</p><div class="actions"><button data-raw>Download saved copy</button>
      <button class="danger" data-reset>Reset all data</button></div>`;
    return;
  }
  const views = {today:todayView, subjects:subjectsView, timetable:timetableView, settings:settingsView, about:aboutView};
  main.innerHTML = verificationBanner() + (sub ? detail(code,kind) : views[tab]());
  document.title = (sub ? COURSES[code][1] : tab[0].toUpperCase() + tab.slice(1)) + " · Attendance Tracker";
}

function friendlyAuthError(err) {
  const code = err?.code || "";
  switch (code) {
    case "auth/invalid-email": return "Please enter a valid email address.";
    case "auth/user-disabled": return "This account has been disabled.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential": return "Incorrect email or password. Please try again.";
    case "auth/email-already-in-use": return "An account with this email already exists. Try logging in instead.";
    case "auth/weak-password": return "Password is too weak. Use at least 6 characters.";
    case "auth/network-request-failed": return "No internet connection. Please check your network and try again.";
    case "auth/too-many-requests": return "Too many attempts. Please wait a few minutes and try again.";
    case "auth/requires-recent-login": return "For security, please enter your current password to continue.";
    default: return err?.message || "Something went wrong. Please try again.";
  }
}

async function syncToCloud(uid) {
  if (!db || !uid || syncInFlight) return;
  if (!navigator.onLine) {
    setSyncStatus("offline", "Offline – will sync later");
    return;
  }
  syncInFlight = true;
  setSyncStatus("syncing", "Syncing…");
  try {
    const dataToSave = readState(uid);
    await setDoc(doc(db, "users", uid), dataToSave);
    setPendingSync(uid, false);
    if (currentUser && currentUser.uid === uid) setSyncStatus("saved", "Saved");
  } catch {
    setPendingSync(uid, true);
    if (currentUser && currentUser.uid === uid) setSyncStatus("offline", "Offline – will sync later");
  } finally {
    syncInFlight = false;
  }
}

function scheduleSync() {
  if (!currentUser) return;
  if (!navigator.onLine) {
    setSyncStatus("offline", "Offline – will sync later");
    return;
  }
  clearTimeout(syncTimer);
  setSyncStatus("syncing", "Syncing…");
  syncTimer = setTimeout(() => {
    if (currentUser) syncToCloud(currentUser.uid);
  }, 250);
}

async function hydrateUserFromCloud(user) {
  const uid = user.uid;
  const localRaw = localStorage.getItem(userKey(uid));
  let localData = null;
  if (localRaw !== null) {
    try { localData = validate(JSON.parse(localRaw)); } catch { localData = null; }
  }
  if (localData) {
    state = localData;
    locked = "";
    render();
  }

  const pending = getPendingSync(uid);
  if (!navigator.onLine) {
    if (!localData) {
      state = fresh({name: user.displayName || pendingSignupName || "", rollNumber: "", profileComplete: false});
      localStorage.setItem(userKey(uid), JSON.stringify(state));
    }
    setSyncStatus("offline", "Offline – will sync later");
    render();
    return;
  }

  setSyncStatus("syncing", "Syncing…");
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (snap.exists()) {
      const remoteData = validate(snap.data());
      const remoteTime = remoteData.updatedAt || 0;
      const localTime = localData?.updatedAt || 0;
      if (!localData || (!pending && remoteTime >= localTime) || remoteTime > localTime) {
        state = remoteData;
        localStorage.setItem(userKey(uid), JSON.stringify(state));
        setPendingSync(uid, false);
        setSyncStatus("saved", "Saved");
      } else {
        state = localData;
        await setDoc(doc(db, "users", uid), state);
        setPendingSync(uid, false);
        setSyncStatus("saved", "Saved");
      }
    } else {
      if (!localData) {
        state = fresh({name: user.displayName || pendingSignupName || "", rollNumber: "", profileComplete: false});
        state.updatedAt = Date.now();
        localStorage.setItem(userKey(uid), JSON.stringify(state));
      }
      await setDoc(doc(db, "users", uid), state);
      setPendingSync(uid, false);
      setSyncStatus("saved", "Saved");
    }
  } catch {
    if (!localData) {
      state = fresh({name: user.displayName || pendingSignupName || "", rollNumber: "", profileComplete: false});
      localStorage.setItem(userKey(uid), JSON.stringify(state));
    }
    setSyncStatus("offline", "Offline – will sync later");
  }
  render();
  maybeOfferLegacyMigration(uid);
}

function maybeOfferLegacyMigration(uid) {
  if (localStorage.getItem(legacyHandledKey(uid))) return;
  const oldRaw = localStorage.getItem(LEGACY_KEY);
  if (!oldRaw) return;
  let oldData;
  try { oldData = validate(JSON.parse(oldRaw)); } catch { return; }
  if (!oldData.marks.length && !oldData.starts.length) return;

  formDialog(
    "Import previous data?",
    `<p>We found existing attendance data on this device (${oldData.marks.length} dated marks and ${oldData.starts.length} starting counts) from before you logged in.</p>
     <p class="meta">Would you like to upload it into your cloud account?</p>`,
    async () => {
      localStorage.setItem(legacyHandledKey(uid), "1");
      await commit(s => ({
        ...oldData,
        profile: s.profile,
        updatedAt: Date.now()
      }), "Previous data uploaded to your account", true);
      localStorage.removeItem(LEGACY_KEY);
    },
    "Upload to my account",
    false
  );
  // If user clicks Cancel or Close, mark handled so we don't nag every time
  const cancelBtn = dialog.querySelector("[data-close]");
  const formCancel = dialog.querySelector("form [data-close]");
  for (const btn of [cancelBtn, formCancel]) {
    if (btn) btn.addEventListener("click", () => localStorage.setItem(legacyHandledKey(uid), "1"), {once: true});
  }
}

function openDialog(title, content) {
  if (dialog.open) dialog.close();
  dialog.innerHTML = `<div class="split"><h2 id="dialog-title">${esc(title)}</h2>
    ${iconButton("data-close","Close","x")}</div>${content}<p role="alert" class="error" id="dialog-error"></p>`;
  dialog.showModal();
}
function formDialog(title, fields, onSave, label = "Save", danger = false) {
  openDialog(title, `<form id="editor">${fields}<div class="actions">
    <button class="${danger ? "danger" : "primary"}" type="submit">${esc(label)}</button>
    <button type="button" data-close>Cancel</button></div></form>`);
  const form = dialog.querySelector("form");
  form.onsubmit = async e => {
    e.preventDefault();
    const submit = form.querySelector("[type=submit]");
    submit.disabled = true;
    try { await onSave(new FormData(form)); dialog.close(); }
    catch (err) { dialog.querySelector("#dialog-error").textContent = err.message; }
    finally { submit.disabled = false; }
  };
}
function report(err) {
  if (dialog.open) dialog.querySelector("#dialog-error").textContent = err.message;
  else openDialog("Could not complete action", `<p>${esc(err.message)}</p><button data-close>Close</button>`);
}
async function commit(transform, message, replace = false) {
  if (!currentUser) return;
  const uid = currentUser.uid;
  const key = userKey(uid);
  function write() {
    const current = replace ? fresh(state.profile) : readState(uid);
    const updated = validate(transform(current) || current);
    updated.updatedAt = Date.now();
    try { localStorage.setItem(key, JSON.stringify(updated)); }
    catch { throw new Error("Your browser could not save the change. Check free space and browser storage permissions."); }
    setPendingSync(uid, true);
    state = updated;
    locked = "";
  }
  if (navigator.locks) await navigator.locks.request(key, write);
  else write();
  render();
  if (message) notify(message);
  scheduleSync();
}
function field(label, contents) { return `<label class="field">${label}${contents}</label>`; }
function select(name, values, selected) { return `<select name="${name}">${options(values, selected)}</select>`; }
function startsDialog(code) {
  const kinds = COURSES[code][4].length === 1 ? [...COURSES[code][4]] : ["Unassigned",...COURSES[code][4]];
  if (!kinds.includes("Unassigned") && state.starts.some(x => x.code === code && x.kind === "Unassigned")) kinds.unshift("Unassigned");
  const before = state.starts.filter(x => x.code === code);
  const fields = kinds.map(k => {
    const x = before.find(v => v.kind === k) || {p:0,t:0};
    const input = (n,label) => field(label,`<input type="number" min="0" max="1000000" step="1" name="${n}-${k}" value="${x[n]}" required inputmode="numeric">`);
    return `<div><strong>${k === "Unassigned" ? "Combined count (type unknown)" : k}</strong>
      <div class="pair">${input("t","Classes held")}${input("p","Attended")}</div></div>`;
  }).join("");
  formDialog("Starting counts · " + code,`<p class="meta">Enter classes from before your first dated mark. Count each class once.
    Combined counts appear as Unassigned in separate mode.</p><div class="form-fields">${fields}</div>`, async f => {
    const next = kinds.map(kind => ({code, kind, p:Number(f.get("p-" + kind)), t:Number(f.get("t-" + kind))}));
    check(next.every(x => integer(x.t,0,1000000) && integer(x.p,0,x.t)), "Attended must be between zero and classes held for each row.");
    await commit(s => {
      check(JSON.stringify(s.starts.filter(x => x.code === code)) === JSON.stringify(before), "These starting counts changed in another tab. Reopen the editor.");
      s.starts = [...s.starts.filter(x => x.code !== code), ...next.filter(x => x.t)];
    },"Starting counts saved");
  });
}
function slotDialog(old) {
  const x = old || {id:crypto.randomUUID(), day:tableDay, first:1, last:1, code:"BSM-160", kind:"Lecture", batch:"All"};
  const periods = PERIODS.map((v,i) => [i+1,`${v[0]} · ${v[1]}`]);
  formDialog(old ? "Edit scheduled class" : "Add a class",`<div class="form-fields">
    ${field("Subject",select("code",Object.entries(COURSES).map(([c,info]) => [c,c + " · " + info[1]]),x.code))}
    ${field("Day",select("day",DAYS.map((d,i) => [i,d]),x.day))}
    <div class="pair">${field("Class type",select("kind",COURSES[x.code][4],x.kind))}${field("Batch",select("batch",groups(x.kind),x.batch))}</div>
    <div class="pair">${field("First period",select("first",periods,x.first))}${field("Last period",select("last",periods,x.last))}</div></div>`,async f => {
    const updated = {id:x.id, day:Number(f.get("day")), first:Number(f.get("first")), last:Number(f.get("last")),
      code:f.get("code"), kind:f.get("kind"), batch:f.get("batch")};
    check(validSlot(updated), "Choose a last period at or after the first period.");
    await commit(s => {
      if (old) check(JSON.stringify(s.slots.find(v => v.id === x.id)) === JSON.stringify(old),"This class changed in another tab. Reopen the editor.");
      const clash = s.slots.find(v => v.id !== x.id && overlap(v,updated));
      check(!clash, clash ? `This overlaps ${clash.code} (${clash.batch}), ${periodText(clash)}.` : "");
      s.slots = [...s.slots.filter(v => v.id !== x.id), updated];
    },"Timetable saved");
    tableDay = updated.day;
    render();
  });
  const f = dialog.querySelector("form").elements;
  const setBatch = () => { f.batch.innerHTML = options(groups(f.kind.value),f.batch.value); };
  f.code.onchange = () => { f.kind.innerHTML = options(COURSES[f.code.value][4],f.kind.value); setBatch(); };
  f.kind.onchange = setBatch;
  f.first.onchange = () => { if (+f.last.value < +f.first.value) f.last.value = f.first.value; };
}
function confirmation(title, description, label, callback, danger = true) {
  formDialog(title,`<p>${esc(description)}</p>`,callback,label,danger);
}
function recordAction(key, erase) {
  const [date,id] = key.split("/");
  const record = state.marks.find(x => x.date === date && x.id === id);
  check(record,"This mark is no longer available.");
  const caption = `${record.code} · ${record.kind} · ${dateLabel(date)}`;
  async function change(status) {
    await commit(s => {
      const i = s.marks.findIndex(x => x.date === date && x.id === id);
      check(i >= 0 && s.marks[i].status === record.status,"This mark changed. Reopen its history.");
      if (status) s.marks[i].status = status;
      else s.marks.splice(i,1);
    },status ? "Mark updated" : "Mark deleted");
  }
  if (erase) confirmation("Delete this mark?",caption,"Delete mark",() => change(null));
  else formDialog("Edit attendance mark",`<p class="meta">${caption}</p><div class="form-fields">
    ${field("Attendance",select("status",STATUSES,record.status))}</div>`,f => change(f.get("status")));
}
async function mark(id, status) {
  const date = selectedDate;
  check(isDate(date) && date <= localDate(), "Choose today or a past date.");
  await commit(s => {
    const x = onDate(s,date).find(v => v.id === id);
    check(x,"This class changed. Check the timetable.");
    const exists = x.status !== undefined;
    s.marks = s.marks.filter(v => v.date !== date || v.id !== id);
    if (status) s.marks.push({...x,date,status});
    else check(exists, "This mark has already been removed.");
  },status ? status + " saved" : "Mark undone");
}
function download(text, name) {
  const url = URL.createObjectURL(new Blob([text],{type:"application/json"}));
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url),30000);
}
async function importFile(file) {
  check(file.size <= 12 * 1024 * 1024, "Choose an Attendance Tracker backup smaller than 12 MB.");
  let incoming;
  try { incoming = validate(JSON.parse(await file.text())); }
  catch (err) { throw new Error(err instanceof SyntaxError ? "The file is not valid JSON." : err.message); }
  confirmation("Restore this backup?",`Replace your register with ${incoming.marks.length} dated marks, ${incoming.slots.length} scheduled classes and the saved starting counts and settings?`,
    "Restore backup",() => commit(s => ({
      ...incoming,
      profile: incoming.profile?.profileComplete ? incoming.profile : s.profile
    }),"Backup restored",true));
}

function clearLocalForUser(uid) {
  if (!uid) return;
  localStorage.removeItem(userKey(uid));
  localStorage.removeItem(metaKey(uid));
  localStorage.removeItem(legacyHandledKey(uid));
}

function deleteAccountDialog() {
  if (!currentUser) return;
  formDialog(
    "Delete my account?",
    `<p>This will permanently delete your account, profile, and all attendance data from the cloud and this device. This cannot be undone.</p>
     <div class="form-fields">
       <label class="field">Enter your password to confirm<input name="password" type="password" autocomplete="current-password" required placeholder="Current password"></label>
     </div>`,
    async f => {
      const password = String(f.get("password") || "");
      check(password.length > 0, "Please enter your password.");
      const user = currentUser;
      const uid = user.uid;
      try {
        const cred = EmailAuthProvider.credential(user.email, password);
        await reauthenticateWithCredential(user, cred);
        await deleteDoc(doc(db, "users", uid));
        clearLocalForUser(uid);
        await deleteUser(user);
        notify("Account deleted");
      } catch (err) {
        throw new Error(friendlyAuthError(err));
      }
    },
    "Delete permanently",
    true
  );
}

document.addEventListener("click", async e => {
  if (e.target.closest(".skip")) { e.preventDefault(); main.focus(); return; }
  if (e.target.id === "date" && matchMedia("(max-width: 720px)").matches && e.target.showPicker) {
    try { e.target.showPicker(); } catch { /* Native date input remains available. */ }
  }
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  try {
    if ("close" in d) return dialog.close();
    if ("authMode" in d) {
      authMode = d.authMode;
      authMessage = {error: "", success: ""};
      render();
      return;
    }
    if ("resendVerify" in d && currentUser) {
      b.disabled = true;
      try {
        await sendEmailVerification(currentUser);
        notify("Verification email sent");
      } catch (err) {
        notify(friendlyAuthError(err));
      } finally {
        b.disabled = false;
      }
      return;
    }
    if ("checkVerify" in d && currentUser) {
      b.disabled = true;
      try {
        await currentUser.reload();
        if (currentUser.emailVerified) notify("Email verified!");
        else notify("Not verified yet. Check your inbox.");
        render();
      } catch (err) {
        notify(friendlyAuthError(err));
      } finally {
        b.disabled = false;
      }
      return;
    }
    if ("logout" in d && currentUser) {
      const uid = currentUser.uid;
      clearTimeout(syncTimer);
      await signOut(auth);
      clearLocalForUser(uid);
      state = fresh();
      authMode = "login";
      authMessage = {error: "", success: ""};
      location.hash = "#today";
      notify("Logged out");
      return;
    }
    if ("deleteAccount" in d) return deleteAccountDialog();
    if ("go" in d) { location.hash = d.go; return; }
    if ("mark" in d) return await mark(d.mark,d.status);
    if ("undo" in d) return await mark(d.undo,null);
    if ("start" in d) return startsDialog(d.start);
    if ("day" in d) { tableDay = +d.day; render(); return; }
    if ("add" in d) return slotDialog();
    if ("slot" in d) return slotDialog(state.slots.find(x => x.id === d.slot));
    if ("remove" in d) {
      const x = state.slots.find(v => v.id === d.remove);
      return confirmation("Remove recurring class?",`${x.code} · ${DAYS[x.day]} · ${periodText(x)}. Previously marked classes stay in your history.`,"Remove class",
        () => commit(s => { s.slots = s.slots.filter(v => v.id !== x.id); },"Class removed"));
    }
    if ("record" in d) return recordAction(d.record,false);
    if ("erase" in d) return recordAction(d.erase,true);
    if ("export" in d) return download(JSON.stringify(readState(),null,2),"attendance-" + localDate() + ".json");
    if ("raw" in d && currentUser) return download(localStorage.getItem(userKey(currentUser.uid)) || "","attendance-recovery.json");
    if ("import" in d) return document.querySelector("#file").click();
    if ("reset" in d) return confirmation("Reset all data?","This erases all attendance marks and starting counts and restores the original timetable and settings. Export a backup first if you want to keep them.",
      "Erase and reset",() => commit(s => fresh(s.profile),"Register reset",true));
  } catch (err) { report(err); }
});

document.addEventListener("change",async e => {
  const el = e.target;
  try {
    if (el.id === "date") {
      if (isDate(el.value) && el.value <= localDate()) selectedDate = el.value;
      else notify("Choose today or a past date");
      render();
    }
    if (el.id === "file" && el.files.length) {
      const file = el.files[0]; el.value = ""; await importFile(file);
    }
    if (el.dataset.setting) {
      const key = el.dataset.setting;
      const value = key === "eca" ? el.checked : key === "split" ? el.value === "true" : el.value;
      await commit(s => { s.settings[key] = value; },"Setting saved");
    }
  } catch (err) { render(); report(err); }
});

document.addEventListener("submit", async e => {
  const form = e.target;
  if (form.id === "target-form") {
    e.preventDefault();
    const v = Number(document.querySelector("#target").value);
    try { await commit(s => { s.settings.target = v; },"Target saved"); }
    catch (err) { render(); report(err); }
    return;
  }

  if (form.id === "profile-form") {
    e.preventDefault();
    const name = document.querySelector("#prof-name").value.trim();
    const rollNumber = document.querySelector("#prof-roll").value.trim();
    if (!name) return notify("Please enter your full name");
    try {
      if (currentUser && currentUser.displayName !== name) {
        updateProfile(currentUser, {displayName: name}).catch(() => {});
      }
      await commit(s => {
        s.profile = {name, rollNumber, profileComplete: true};
      }, "Profile saved");
    } catch (err) { report(err); }
    return;
  }

  if (form.id === "setup-profile-form") {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get("name") || "").trim();
    const rollNumber = String(fd.get("rollNumber") || "").trim();
    const lab = String(fd.get("lab") || "P1");
    const tutorial = String(fd.get("tutorial") || "T1");
    const target = Number(fd.get("target"));
    if (!name) return notify("Please enter your full name");
    const btn = form.querySelector("[type=submit]");
    btn.disabled = true;
    try {
      if (currentUser && currentUser.displayName !== name) {
        updateProfile(currentUser, {displayName: name}).catch(() => {});
      }
      await commit(s => {
        s.profile = {name, rollNumber, profileComplete: true};
        s.settings.lab = lab;
        s.settings.tutorial = tutorial;
        s.settings.target = target;
      }, "Profile saved");
    } catch (err) {
      report(err);
    } finally {
      btn.disabled = false;
    }
    return;
  }

  if (form.id === "auth-login-form") {
    e.preventDefault();
    const fd = new FormData(form);
    const email = String(fd.get("email") || "").trim();
    const password = String(fd.get("password") || "");
    const btn = form.querySelector("[type=submit]");
    btn.disabled = true;
    authMessage = {error: "", success: ""};
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      pendingSignupName = "";
      authMessage = {error: friendlyAuthError(err), success: ""};
      render();
    } finally {
      btn.disabled = false;
    }
    return;
  }

  if (form.id === "auth-signup-form") {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get("name") || "").trim();
    const email = String(fd.get("email") || "").trim();
    const password = String(fd.get("password") || "");
    const confirm = String(fd.get("confirm") || "");
    if (!name) {
      authMessage = {error: "Please enter your full name.", success: ""};
      return render();
    }
    if (password !== confirm) {
      authMessage = {error: "Passwords do not match.", success: ""};
      return render();
    }
    const btn = form.querySelector("[type=submit]");
    btn.disabled = true;
    authMessage = {error: "", success: ""};
    pendingSignupName = name;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, {displayName: name});
      sendEmailVerification(cred.user).catch(() => {});
      notify("Account created! Verification email sent.");
    } catch (err) {
      pendingSignupName = "";
      authMessage = {error: friendlyAuthError(err), success: ""};
      render();
    } finally {
      btn.disabled = false;
    }
    return;
  }

  if (form.id === "auth-forgot-form") {
    e.preventDefault();
    const fd = new FormData(form);
    const email = String(fd.get("email") || "").trim();
    const btn = form.querySelector("[type=submit]");
    btn.disabled = true;
    authMessage = {error: "", success: ""};
    try {
      await sendPasswordResetEmail(auth, email);
      authMessage = {error: "", success: "Password reset email sent! Check your inbox or spam folder."};
      render();
    } catch (err) {
      pendingSignupName = "";
      authMessage = {error: friendlyAuthError(err), success: ""};
      render();
    } finally {
      btn.disabled = false;
    }
  }
});

window.addEventListener("hashchange",() => {
  if (dialog.open) dialog.close();
  render(); window.scrollTo(0,0); main.focus({preventScroll:true});
});
window.addEventListener("storage",e => {
  if (!currentUser) return;
  if (e.key === userKey(currentUser.uid) || e.key === null) { reload(); render(); }
});
window.addEventListener("online", () => {
  if (currentUser && getPendingSync(currentUser.uid)) syncToCloud(currentUser.uid);
  else if (currentUser) setSyncStatus("saved", "Saved");
});
window.addEventListener("offline", () => {
  if (currentUser) setSyncStatus("offline", "Offline – will sync later");
});
systemDark.addEventListener("change",theme);

function refreshDay() {
  const today = localDate();
  if (today !== lastToday) {
    if (selectedDate === lastToday) selectedDate = today;
    lastToday = today;
    render();
  }
}
document.addEventListener("visibilitychange",() => { if (!document.hidden) refreshDay(); });
setInterval(refreshDay,60000);

function offlineText(message) {
  offlineState = message;
  const el = document.querySelector("#offline");
  if (el) el.textContent = message;
}
async function prepareOffline() {
  if (!("serviceWorker" in navigator)) return offlineText("Open over HTTPS or localhost to enable offline access.");
  try {
    const reg = await navigator.serviceWorker.register("./sw.js");
    const installing = reg.installing;
    if (installing) installing.addEventListener("statechange",() => {
      if (installing.state === "redundant" && !reg.active) offlineText("Setup failed. Reopen online to retry.");
    });
    await navigator.serviceWorker.ready;
    offlineText("Ready offline");
  } catch { offlineText("Setup failed. Reopen online to retry."); }
}

if (auth) {
  onAuthStateChanged(auth, async user => {
    authReady = true;
    currentUser = user;
    if (!user) {
      state = fresh();
      locked = "";
      render();
      return;
    }
    await hydrateUserFromCloud(user);
  });
}

render();
prepareOffline();
