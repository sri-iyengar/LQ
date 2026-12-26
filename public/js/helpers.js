"use strict";
// Shared date arithmetic, formatting and identifiers.
const $ = (id) => document.getElementById(id),
  KEY = "lifeQuest.v1",
  MS = 86400000;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const day = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
const ordinal = (d) => Math.round(Date.parse(d + "T00:00:00Z") / MS);
const dayAdd = (d, n) => new Date((ordinal(d) + n) * MS).toISOString().slice(0, 10);
const diff = (a, b) => ordinal(a) - ordinal(b);
const fmt = (n) => Number(n).toLocaleString("en-IN");
const lvl = (n) => (n < 0 ? "−" + Math.abs(n) : String(n));
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const money = (n) => "₹" + fmt(n);

const START = -35,
  ENT = "__entertainment";
const norm = (x) => x.toLowerCase().replace(/[^a-z]/g, "");
const sunday = (d) => dayAdd(d, -(((ordinal(d) + 4) % 7) + 7) % 7);
const nextSunday = (d) => dayAdd(sunday(d), 7);
const firstWeek = (d) => (sunday(d) === d ? d : nextSunday(d));
