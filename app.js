// Tennis win probability and clutch: standalone site. Reads the notebook's exports from data/.
(function () {
  "use strict";

  let TOURNEYS = [];                       // filled from matches.csv once it loads
  const ROUNDS = { 1: "Round 1", 2: "Round 2", 3: "Round 3", 4: "Round 4", 5: "Quarterfinal", 6: "Semifinal", 7: "Final" };
  const POINTS = ["0", "15", "30", "40"];
  const $ = (id) => document.getElementById(id);
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  const state = { tab: "historical", h_t: "2024-usopen", h_pl: "", h_m: "", f_a: "207989", f_b: "206173", cl_p: "Carlos Alcaraz", showAll: false };
  const data = { matches: [], players: [], clutch: [], model: null, points: new Map() };

  // ---------- helpers ----------
  const tKey = (id) => String(id || "").split("-").slice(0, 2).join("_");
  const tLabel = (t) => { const [y, s] = String(t).split(/[-_]/); return `${y} ${s === "usopen" ? "US Open" : s === "wimbledon" ? "Wimbledon" : s}`; };
  const roundNum = (id) => Number(String(id).split("-").pop()[1]) || 0;
  const roundOf = (id) => ROUNDS[roundNum(id)] || "";
  const r1 = (x) => Math.round(x * 10) / 10;
  const fmt = (v, kind) => {
    if (v === null || v === undefined || v === "" || (typeof v === "number" && !Number.isFinite(v))) return "—";
    if (kind === "int") return d3.format(",")(Math.round(Number(v)));
    if (kind === "pct1") return Number(v).toFixed(1);
    if (kind === "num2") return Number(v).toFixed(2);
    if (kind === "signed2") { const n = Number(v); return (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(2); }
    return String(v);
  };
  const setText = (id, v, kind) => { const el = $(id); if (el) el.textContent = fmt(v, kind); };
  function inTiebreak(pt, id) {
    const [year, slam] = String(id).split("-");
    const setNo = Number(pt.s1) + Number(pt.s2) + 1;
    const tbAt = setNo === 5 && Number(year) < 2022 && slam === "wimbledon" ? 12 : 6;
    return Number(pt.g1) === tbAt && Number(pt.g2) === tbAt;
  }
  function pointScore(pt, id) {
    const a = Number(pt.a), b = Number(pt.b);
    if (inTiebreak(pt, id)) return `${a}–${b} (tiebreak)`;
    if (a >= 3 && b >= 3) return a === b ? "40–40" : a > b ? "AD–40" : "40–AD";
    return `${POINTS[a]}–${POINTS[b]}`;
  }
  function fillSelect(sel, options, value) {
    sel.replaceChildren(...options);
    sel.value = value ?? "";
  }
  const erf = (x) => { const s = Math.sign(x), t = 1 / (1 + 0.3275911 * Math.abs(x));
    return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); };

  async function loadPoints(t) {
    if (!data.points.has(t)) data.points.set(t, d3.csv(`data/points/points_${t}.csv`));
    return data.points.get(t);
  }

  // ---------- URL state ----------
  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    const tab = h.get("tab");
    if (["historical", "future", "clutch"].includes(tab)) state.tab = tab;
    for (const k of ["h_t", "h_pl", "h_m", "f_a", "f_b", "cl_p"]) if (h.has(k)) state[k] = h.get(k);
  }
  function writeHash() {
    const h = new URLSearchParams({ tab: state.tab });
    if (state.tab === "historical") { h.set("h_t", state.h_t); if (state.h_pl) h.set("h_pl", state.h_pl); h.set("h_m", state.h_m); }
    if (state.tab === "future") { h.set("f_a", state.f_a); h.set("f_b", state.f_b); }
    if (state.tab === "clutch") h.set("cl_p", state.cl_p);
    history.replaceState(null, "", "#" + h.toString());
  }

  // ---------- tabs ----------
  function openTab(name, updateUrl = true) {
    state.tab = name;
    document.querySelectorAll(".tw-sec").forEach((s) => { s.hidden = s.id !== name; });
    document.querySelectorAll(".tw-tab").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
    render();
    if (updateUrl) writeHash();
  }

  // ---------- historical ----------
  function filteredMatches(t, pl) {
    return data.matches.filter((r) => (!t || r.tournament === t) && (!pl || r.player1 === pl || r.player2 === pl))
      .sort((a, b) => d3.descending(a.tournament, b.tournament) || roundNum(b.match_id) - roundNum(a.match_id) || d3.ascending(a.match_id, b.match_id));
  }
  function matchLabel(r, withT) {
    const p1won = Number(r.winner) === 1;
    const w = p1won ? r.player1 : r.player2, l = p1won ? r.player2 : r.player1;
    const s = p1won ? `${r.sets_p1}–${r.sets_p2}` : `${r.sets_p2}–${r.sets_p1}`;
    return (withT ? tLabel(r.tournament) + " · " : "") + `${roundOf(r.match_id)}: ${w} d. ${l} ${s}`;
  }

  function renderHistoricalControls() {
    const ts = [...new Set(data.matches.map((r) => r.tournament))].sort(d3.descending);
    fillSelect($("h-tourney"), [new Option("All tournaments", ""), ...ts.map((t) => new Option(tLabel(t), t))], state.h_t);
    const inT = data.matches.filter((r) => !state.h_t || r.tournament === state.h_t);
    const names = [...new Set(inT.flatMap((r) => [r.player1, r.player2]))].sort(d3.ascending);
    fillSelect($("h-player"), [new Option("All players", ""), ...names.map((n) => new Option(n, n))], state.h_pl);
    const rows = filteredMatches(state.h_t, state.h_pl);
    if (!rows.some((r) => r.match_id === state.h_m)) state.h_m = rows[0] ? rows[0].match_id : "";
    fillSelect($("h-match"), rows.map((r) => new Option(matchLabel(r, !state.h_t), r.match_id)), state.h_m);
  }

  async function renderHistorical() {
    renderHistoricalControls();
    const m = data.matches.find((r) => r.match_id === state.h_m);
    const chart = $("h-chart"), top = $("h-top");
    if (!m) { chart.textContent = "Pick a match above."; top.replaceChildren(); return; }
    const p1won = Number(m.winner) === 1;
    const pre = 100 * Number(m.prematch_wp);
    setText("h-winner", p1won ? m.player1 : m.player2);
    setText("h-loser", p1won ? m.player2 : m.player1);
    setText("h-sets", p1won ? `${m.sets_p1}–${m.sets_p2}` : `${m.sets_p2}–${m.sets_p1}`);
    setText("h-round", roundOf(m.match_id));
    setText("h-tlabel", tLabel(m.tournament));
    setText("h-points", m.points, "int");
    setText("h-pre", r1(p1won ? pre : 100 - pre), "pct1");
    setText("h-p1", m.player1); setText("h-p1b", m.player1);

    const id = m.match_id, k = tKey(id);
    if (!TOURNEYS.includes(k)) { chart.textContent = "No point data for this tournament."; return; }
    chart.textContent = "Loading points…";
    let all;
    try { all = await loadPoints(k); } catch (e) { chart.textContent = "The point-by-point data could not be loaded."; return; }
    if (state.h_m !== id) return;                       // a newer selection arrived while loading
    const pts = all.filter((p) => p.match_id === id).sort((a, b) => Number(a.PointNumber) - Number(b.PointNumber));
    if (!pts.length) { chart.textContent = "No points for this match."; return; }

    const winnerWp = pts.map((p) => (p1won ? Number(p.wp_before) : 1 - Number(p.wp_before)));
    const imp = pts.map((p) => Number(p.importance));
    setText("h-low", r1(100 * d3.min(winnerWp)), "pct1");
    setText("h-max", r1(100 * d3.max(imp)), "pct1");
    setText("h-imp", imp.filter((x) => x >= 0.1).length, "int");
    drawChart(chart, pts, m);
    drawTop(top, pts, m);
  }

  function drawChart(el, pts, m) {
    el.replaceChildren();
    const nm = (n) => (Number(n) === 1 ? m.player1 : m.player2);
    const c1 = css("--c1"), c2 = css("--c2");
    const W = Math.max(el.clientWidth, 280), H1 = 250, H2 = 46, gap = 18, left = 44, right = 12, top = 18;
    const svg = d3.select(el).append("svg").attr("width", W).attr("height", H1 + gap + H2 + 26)
      .attr("role", "img").attr("aria-label", `Win probability for ${m.player1} after each of ${pts.length} points`);
    const x = d3.scaleLinear().domain([0, pts.length]).range([left, W - right]);
    const y = d3.scaleLinear().domain([0, 100]).range([top + H1 - 20, top]);
    const yImp = d3.scaleLinear().domain([0, Math.max(0.05, d3.max(pts, (p) => Number(p.importance)))]).range([0, H2]);
    const base = top + H1 - 20;
    const ticks = [0, 25, 50, 75, 100];
    svg.append("g").selectAll("line").data(ticks).join("line")
      .attr("x1", left).attr("x2", W - right).attr("y1", (v) => y(v)).attr("y2", (v) => y(v))
      .attr("stroke", (v) => (v === 50 ? css("--ref") : css("--grid"))).attr("stroke-dasharray", (v) => (v === 50 ? "4 3" : null));
    svg.append("g").selectAll("text").data(ticks).join("text")
      .attr("x", left - 6).attr("y", (v) => y(v)).attr("dy", "0.32em").attr("text-anchor", "end").text((v) => `${v}%`);

    const setCount = pts.map((p) => Number(p.s1) + Number(p.s2));
    const breaks = [0];
    setCount.forEach((c, j) => { if (j > 0 && c !== setCount[j - 1]) breaks.push(j); });
    breaks.push(pts.length);
    svg.append("g").selectAll("line").data(breaks.slice(1, -1)).join("line")
      .attr("x1", (b) => x(b)).attr("x2", (b) => x(b)).attr("y1", top).attr("y2", base + gap + H2)
      .attr("stroke", css("--grid")).attr("stroke-dasharray", "2 3");
    svg.append("g").selectAll("text").data(breaks.slice(0, -1)).join("text")
      .attr("x", (b, i) => (x(b) + x(breaks[i + 1])) / 2).attr("y", top - 6).attr("text-anchor", "middle")
      .text((b, i) => (x(breaks[i + 1]) - x(b) > 40 ? `Set ${i + 1}` : `S${i + 1}`));

    const series = [Number(pts[0].wp_before), ...pts.map((p) => Number(p.wp_after))].map((v) => 100 * v);
    svg.append("path").datum(series).attr("d", d3.line().x((v, i) => x(i)).y((v) => y(v)))
      .attr("fill", "none").attr("stroke", c1).attr("stroke-width", 2);

    const bw = Math.max(1, (W - left - right) / pts.length - 0.5);
    svg.append("g").selectAll("rect").data(pts).join("rect")
      .attr("x", (p, i) => x(i + 0.5) - bw / 2).attr("width", bw)
      .attr("y", (p) => base + gap + H2 - yImp(Number(p.importance))).attr("height", (p) => yImp(Number(p.importance)))
      .attr("fill", (p) => (Number(p.importance) >= 0.1 ? c2 : css("--bar-muted")));
    svg.append("text").attr("x", left - 6).attr("y", base + gap + H2 / 2).attr("dy", "0.32em").attr("text-anchor", "end").text("Imp.");
    const xt = x.ticks(Math.max(2, Math.floor((W - left) / 80))).filter(Number.isInteger);
    svg.append("g").selectAll("text").data(xt).join("text")
      .attr("x", (t) => x(t)).attr("y", base + gap + H2 + 18).attr("text-anchor", "middle").text((t) => (t === 0 ? "Start" : `Pt ${t}`));

    const tip = d3.select(el).append("div").attr("class", "tw-tip").style("display", "none");
    const dot = svg.append("circle").attr("r", 4).attr("fill", c1).style("display", "none");
    svg.append("rect").attr("x", left).attr("y", top).attr("width", W - left - right).attr("height", base + gap + H2 - top)
      .attr("fill", "transparent")
      .on("pointermove", (ev) => {
        const [mx] = d3.pointer(ev);
        const i = Math.max(1, Math.min(pts.length, Math.round(x.invert(mx))));
        const p = pts[i - 1];
        dot.style("display", null).attr("cx", x(i)).attr("cy", y(series[i]));
        tip.style("display", null).selectAll("*").remove();
        tip.append("div").append("b").text(`Point ${p.PointNumber} · Set ${Number(p.s1) + Number(p.s2) + 1}`);
        tip.append("div").text(`Games ${p.g1}–${p.g2}, ${pointScore(p, m.match_id)}`);
        tip.append("div").text(`${nm(p.server_now)} serving; won by ${nm(p.point_winner)}`);
        tip.append("div").text(`${m.player1}: ${(100 * Number(p.wp_before)).toFixed(1)}% → ${(100 * Number(p.wp_after)).toFixed(1)}%`);
        tip.append("div").text(`Importance ${(100 * Number(p.importance)).toFixed(1)} pp`);
        const tw = tip.node().offsetWidth, th = tip.node().offsetHeight;
        const tx = x(i) + 12 + tw > W ? x(i) - tw - 12 : x(i) + 12;
        tip.style("left", `${Math.max(0, tx)}px`).style("top", `${Math.max(0, y(series[i]) - th / 2)}px`);
      })
      .on("pointerleave", () => { tip.style("display", "none"); dot.style("display", "none"); });
  }

  function drawTop(tb, pts, m) {
    const name = (n) => (Number(n) === 1 ? m.player1 : m.player2);
    const rows = [...pts].sort((a, b) => Number(b.importance) - Number(a.importance)).slice(0, 10);
    tb.replaceChildren();
    for (const p of rows) {
      const tr = tb.insertRow();
      const cells = [
        [Number(p.PointNumber), "int", true], [Number(p.s1) + Number(p.s2) + 1, "int"], [`${p.g1}–${p.g2}`],
        [pointScore(p, m.match_id)], [name(p.server_now)], [name(p.point_winner)],
        [r1(100 * Number(p.importance)), "pct1", true], [r1(100 * Number(p.wp_after)), "pct1", true],
      ];
      for (const [v, kind, num] of cells) { const td = tr.insertCell(); td.textContent = fmt(v, kind); if (num) td.className = "tw-num"; }
    }
  }

  // ---------- future ----------
  function renderFutureControls() {
    const rows = data.players;
    const dup = d3.rollup(rows, (v) => v.length, (r) => r.player);
    const label = (r) => r.player + (dup.get(r.player) > 1 ? ` (${r.matches} matches)` : "") + (r.last_rank ? ` · #${Math.round(Number(r.last_rank))}` : "");
    const recent = rows.filter((r) => Number(r.svpt) >= 300).sort((a, b) => (Number(a.last_rank) || 1e9) - (Number(b.last_rank) || 1e9));
    const rest = rows.filter((r) => Number(r.svpt) < 300).sort((a, b) => d3.ascending(a.player, b.player));
    for (const [id, key] of [["f-a", "f_a"], ["f-b", "f_b"]]) {
      const g1 = document.createElement("optgroup"); g1.label = "Recent tour data (by latest ranking)";
      g1.append(...recent.map((r) => new Option(label(r), r.player_id)));
      const g2 = document.createElement("optgroup"); g2.label = "Little recent data";
      g2.append(...rest.map((r) => new Option(label(r), r.player_id)));
      fillSelect($(id), [g1, g2], state[key]);
    }
  }

  function renderFuture() {
    renderFutureControls();
    const model = data.model;
    const A = data.players.find((p) => String(p.player_id) === String(state.f_a));
    const B = data.players.find((p) => String(p.player_id) === String(state.f_b));
    setText("f-through", model.data_through);
    if (!A || !B) return;
    const r3 = TennisEngine.predict(A, B, model, 3), r5 = TennisEngine.predict(A, B, model, 5);
    setText("f-nameA", A.player); setText("f-nameB", B.player);
    drawSplit($("f-bar3"), A.player, B.player, 100 * r3.winA);
    drawSplit($("f-bar5"), A.player, B.player, 100 * r5.winA);
    const rank = (p) => (p.last_rank ? Number(p.last_rank) : null);
    const rows = [
      ["Win, best of 3 (%)", r1(100 * r3.winA), r1(100 * (1 - r3.winA)), "pct1"],
      ["Win, best of 5 (%)", r1(100 * r5.winA), r1(100 * (1 - r5.winA)), "pct1"],
      ["Serve points won vs this opponent (%)", r1(100 * r3.pA), r1(100 * r3.pB), "pct1"],
      ["Service games held (%)", r1(100 * r3.holdA), r1(100 * r3.holdB), "pct1"],
      ["Latest ranking in the data", rank(A), rank(B), "int"],
      ["Tour matches in the data", A.matches, B.matches, "int"],
      ["Recent serve points (recency-weighted)", A.svpt, B.svpt, "int"],
    ];
    const tb = $("f-table");
    tb.replaceChildren();
    for (const [lab, a, b, kind] of rows) {
      const tr = tb.insertRow();
      tr.insertCell().textContent = lab;
      for (const v of [a, b]) { const td = tr.insertCell(); td.className = "tw-num"; td.textContent = fmt(v, kind); }
    }
    const limited = [A, B].filter((p) => Number(p.matches) < Number(model.low_history_matches) || Number(p.svpt) < 300).map((p) => p.player);
    $("f-warn").hidden = !limited.length;
    setText("f-warnnames", limited.join(" and ") || "—");
  }

  function drawSplit(el, nameA, nameB, a) {
    el.replaceChildren();
    const b = 100 - a, W = Math.max(el.clientWidth, 160), H = 36, xa = (W * a) / 100;
    const svg = d3.select(el).append("svg").attr("width", W).attr("height", H).attr("role", "img")
      .attr("aria-label", `${nameA} ${a.toFixed(1)}%, ${nameB} ${b.toFixed(1)}%`);
    svg.append("rect").attr("width", xa).attr("height", H).attr("fill", css("--c1"));
    svg.append("rect").attr("x", xa).attr("width", W - xa).attr("height", H).attr("fill", css("--c2"));
    svg.append("line").attr("x1", W / 2).attr("x2", W / 2).attr("y2", H).attr("stroke", css("--bg")).attr("stroke-dasharray", "3 3");
    const lab = (txt, xpos, anchor) => svg.append("text").attr("x", xpos).attr("y", H / 2).attr("dy", "0.32em").attr("text-anchor", anchor)
      .attr("fill", "#fff").attr("font-weight", 600).attr("font-size", 13).text(txt);
    const la = lab(`${nameA.split(" ").pop()} ${a.toFixed(1)}%`, 8, "start");
    const lb = lab(`${b.toFixed(1)}% ${nameB.split(" ").pop()}`, W - 8, "end");
    if (la.node().getComputedTextLength() + 12 > xa) la.attr("fill", css("--fg")).attr("x", 4);
    if (lb.node().getComputedTextLength() + 12 > W - xa) lb.attr("fill", css("--fg"));
  }

  // ---------- clutch ----------
  let clutchTable = null, clutchOverview = null;
  function buildClutch() {
    const rows = data.clutch;
    const est = rows.map((r) => Number(r.clutch_leverage_pp)), se = rows.map((r) => Number(r.se_leverage));
    const tau2 = Math.max(d3.variance(est) - d3.mean(se.map((s) => s * s)), 0);
    clutchTable = rows.map((r, i) => {
      const shrunk = Number(r.clutch_leverage_shrunk);
      const postSd = Math.sqrt((tau2 * se[i] ** 2) / (tau2 + se[i] ** 2));
      const pPos = postSd > 0 ? 0.5 * (1 + erf(shrunk / postSd / Math.SQRT2)) : 0.5;
      return { rank: Number(r.rank), player: r.player, matches: Number(r.matches), important_points: Number(r.important_points),
               shrunk, raw: est[i], lo: Number(r.ci_low), hi: Number(r.ci_high), p_pos: 100 * pPos };
    }).sort((a, b) => a.rank - b.rank);
    const ov = rows.map((r) => Number(r.overall_resid_pp));
    const mx = d3.mean(est), my = d3.mean(ov);
    const corr = d3.sum(est.map((x, i) => (x - mx) * (ov[i] - my))) / Math.sqrt(d3.sum(est.map((x) => (x - mx) ** 2)) * d3.sum(ov.map((y) => (y - my) ** 2)));
    clutchOverview = { players: clutchTable.length, tau: Math.sqrt(tau2), corr,
                       pos: clutchTable.filter((r) => r.p_pos >= 90).length, neg: clutchTable.filter((r) => r.p_pos <= 10).length };
  }

  function renderClutch() {
    const o = clutchOverview, all = clutchTable;
    setText("c-players", o.players, "int"); setText("c-players2", o.players, "int");
    setText("c-tau", o.tau, "num2"); setText("c-pos", o.pos, "int"); setText("c-neg", o.neg, "int"); setText("c-corr", o.corr, "num2");
    if (!all.some((r) => r.player === state.cl_p)) state.cl_p = all[0].player;
    fillSelect($("c-sel"), [...all].sort((a, b) => d3.ascending(a.player, b.player)).map((r) => new Option(r.player, r.player)), state.cl_p);
    const p = all.find((r) => r.player === state.cl_p);
    setText("c-shrunk", p.shrunk, "signed2"); setText("c-ppos", p.p_pos, "pct1");
    setText("c-lo", p.lo, "signed2"); setText("c-hi", p.hi, "signed2"); setText("c-rank", p.rank, "int");

    const rows = state.showAll || all.length <= 20 ? all : [...all.slice(0, 10), null, ...all.slice(-10)];
    const lo = d3.min(all, (r) => r.lo), hi = d3.max(all, (r) => r.hi);
    const BW = 150, xs = d3.scaleLinear().domain([Math.min(lo, 0), Math.max(hi, 0)]).range([6, BW - 6]);
    const tb = $("c-table");
    tb.replaceChildren();
    for (const r of rows) {
      const tr = tb.insertRow();
      if (!r) { tr.className = "tw-gap"; const td = tr.insertCell(); td.colSpan = 7; td.textContent = `… ${all.length - 20} players in between …`; continue; }
      if (r.player === state.cl_p) tr.className = "tw-picked";
      for (const [v, kind, num] of [[r.rank, "int", true], [r.player], [r.matches, "int", true], [r.important_points, "int", true], [r.shrunk, "signed2", true], [r.p_pos, "pct1", true]]) {
        const td = tr.insertCell(); td.textContent = fmt(v, kind); if (num) td.className = "tw-num";
      }
      const svg = d3.select(tr.insertCell()).append("svg").attr("width", BW).attr("height", 16).attr("role", "img")
        .attr("aria-label", `${r.player}: raw ${r.raw.toFixed(2)} pp, interval ${r.lo.toFixed(2)} to ${r.hi.toFixed(2)}, shrunk ${r.shrunk.toFixed(2)}`);
      svg.append("line").attr("x1", xs(0)).attr("x2", xs(0)).attr("y1", 1).attr("y2", 15).attr("stroke", css("--ref"));
      svg.append("line").attr("x1", xs(r.lo)).attr("x2", xs(r.hi)).attr("y1", 8).attr("y2", 8)
        .attr("stroke", r.lo > 0 || r.hi < 0 ? css("--c1") : css("--bar-muted")).attr("stroke-width", 2);
      svg.append("circle").attr("cx", xs(r.raw)).attr("cy", 8).attr("r", 3).attr("fill", css("--muted"));
      svg.append("line").attr("x1", xs(r.shrunk)).attr("x2", xs(r.shrunk)).attr("y1", 2).attr("y2", 14).attr("stroke", css("--fg")).attr("stroke-width", 2);
      tr.addEventListener("click", () => { state.cl_p = r.player; writeHash(); renderClutch(); });
    }
  }

  // ---------- wiring ----------
  function render() {
    if (state.tab === "historical") renderHistorical();
    else if (state.tab === "future") renderFuture();
    else renderClutch();
  }

  function wire() {
    document.querySelectorAll(".tw-tab").forEach((b) => b.addEventListener("click", () => openTab(b.dataset.tab)));
    $("h-tourney").addEventListener("change", (e) => {
      state.h_t = e.target.value;
      if (state.h_pl && !filteredMatches(state.h_t, state.h_pl).length) state.h_pl = "";
      state.h_m = ""; renderHistorical(); writeHash();
    });
    $("h-player").addEventListener("change", (e) => { state.h_pl = e.target.value; state.h_m = ""; renderHistorical(); writeHash(); });
    $("h-match").addEventListener("change", (e) => { state.h_m = e.target.value; writeHash(); renderHistorical(); });
    $("f-a").addEventListener("change", (e) => { state.f_a = e.target.value; writeHash(); renderFuture(); });
    $("f-b").addEventListener("change", (e) => { state.f_b = e.target.value; writeHash(); renderFuture(); });
    $("f-swap").addEventListener("click", () => { [state.f_a, state.f_b] = [state.f_b, state.f_a]; writeHash(); renderFuture(); });
    $("c-sel").addEventListener("change", (e) => { state.cl_p = e.target.value; writeHash(); renderClutch(); });
    $("c-all").addEventListener("change", (e) => { state.showAll = e.target.checked; renderClutch(); });
    let resizeTimer;
    window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 150); });
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", render);
  }

  async function init() {
    readHash();
    try {
      [data.matches, data.players, data.clutch, data.model] = await Promise.all([
        d3.csv("data/matches.csv"), d3.csv("data/players.csv"), d3.csv("data/clutch.csv"), d3.json("data/model.json"),
      ]);
    } catch (e) {
      $("loading").textContent = "The data files could not be loaded. If you opened index.html directly from your computer, run a local server instead (see the README).";
      return;
    }
    $("loading").remove();
    TOURNEYS = [...new Set(data.matches.map((r) => tKey(r.match_id)))];
    setText("ov-matches", data.matches.length, "int");
    setText("ov-through", data.model.data_through);
    buildClutch();
    wire();
    openTab(state.tab, location.hash.length > 1);   // a plain visit keeps a clean address
  }

  init();
})();
