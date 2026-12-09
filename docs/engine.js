// Tennis win-probability engine: same maths as the notebook (Barnett & Clarke + Markov chain of the scoring).
(function () {
  // Gauss-Hermite nodes and weights (20 points), for averaging over uncertainty in serve strength
  const GH = { x: [-5.387480890011233, -4.603682449550744, -3.944764040115625, -3.3478545673832163, -2.7888060584281305, -2.2549740020892757, -1.7385377121165861, -1.234076215395323, -0.7374737285453944, -0.24534070830090124, 0.24534070830090124, 0.7374737285453944, 1.234076215395323, 1.7385377121165861, 2.2549740020892757, 2.7888060584281305, 3.3478545673832163, 3.944764040115625, 4.603682449550744, 5.387480890011233], w: [2.2293936455341447e-13, 4.3993409922731747e-10, 1.0860693707692782e-07, 7.80255647853206e-06, 0.00022833863601635365, 0.0032437733422378567, 0.024810520887463643, 0.1090172060200233, 0.28667550536283415, 0.4622436696006101, 0.4622436696006101, 0.28667550536283415, 0.1090172060200233, 0.024810520887463643, 0.0032437733422378567, 0.00022833863601635365, 7.80255647853206e-06, 1.0860693707692782e-07, 4.3993409922731747e-10, 2.2293936455341447e-13] };

  // P(server wins the game) from point score a-b (server's points first)
  function gameProb(p, a = 0, b = 0) {
    if (a >= 4 && a - b >= 2) return 1;
    if (b >= 4 && b - a >= 2) return 0;
    const q = 1 - p;
    if (a >= 3 && b >= 3) {
      const deuce = (p * p) / (p * p + q * q);
      if (a === b) return deuce;
      return a > b ? p + q * deuce : p * deuce;
    }
    return p * gameProb(p, a + 1, b) + q * gameProb(p, a, b + 1);
  }

  // Outcome of a set: [P1 wins & P1 serves next, P1 wins & P2 next, P2 wins & P1 next, P2 wins & P2 next]
  const TERMINAL = { "1,1": [1, 0, 0, 0], "1,2": [0, 1, 0, 0], "2,1": [0, 0, 1, 0], "2,2": [0, 0, 0, 1] };
  const mix = (h, w, l) => w.map((x, i) => h * x + (1 - h) * l[i]);

  class MatchEngine {
    // p1, p2: each player's probability of winning a point on serve.
    // fmt: {bestOf, finalTbAt (null = advantage set), finalTbTarget}
    constructor(p1, p2, fmt) {
      this.p1 = p1; this.p2 = p2; this.fmt = fmt;
      this.need = Math.floor(fmt.bestOf / 2) + 1;
      this.h1 = gameProb(p1); this.h2 = gameProb(p2);
      const w2 = p1 * (1 - p2), l2 = (1 - p1) * p2;
      this.tbTied = w2 / (w2 + l2);
      const hw = this.h1 * (1 - this.h2), hl = (1 - this.h1) * this.h2;
      this.advTied = hw / (hw + hl);
      this._tb = new Map(); this._set = new Map(); this._match = new Map();
    }
    setRules(s1, s2) {
      if (s1 === this.need - 1 && s2 === this.need - 1) return [this.fmt.finalTbAt, this.fmt.finalTbTarget];
      return [6, 7];
    }
    tiebreak(a, b, first, target) {
      if (a >= target && a - b >= 2) return 1;
      if (b >= target && b - a >= 2) return 0;
      const key = `${a},${b},${first},${target}`;
      if (!this._tb.has(key)) {
        const server = [0, 3].includes((a + b) % 4) ? first : 3 - first;
        const p = server === 1 ? this.p1 : 1 - this.p2;
        let r;
        if (a >= target - 1 && b >= target - 1) {
          const t = this.tbTied;
          r = a === b ? t : a > b ? p + (1 - p) * t : p * t;
        } else {
          r = p * this.tiebreak(a + 1, b, first, target) + (1 - p) * this.tiebreak(a, b + 1, first, target);
        }
        this._tb.set(key, r);
      }
      return this._tb.get(key);
    }
    static setWinner(g1, g2, tbAt) {
      if ((g1 >= 6 && g1 - g2 >= 2) || (tbAt !== null && g1 === tbAt + 1 && g2 === tbAt)) return 1;
      if ((g2 >= 6 && g2 - g1 >= 2) || (tbAt !== null && g2 === tbAt + 1 && g1 === tbAt)) return 2;
      return 0;
    }
    setFrom(g1, g2, server, tbAt, target) {
      const w = MatchEngine.setWinner(g1, g2, tbAt);
      if (w) return TERMINAL[`${w},${server}`];
      const key = `${g1},${g2},${server},${tbAt},${target}`;
      if (!this._set.has(key)) {
        let r;
        if (tbAt !== null && g1 === tbAt && g2 === tbAt) {
          const t = this.tiebreak(0, 0, server, target), nxt = 3 - server;
          r = mix(t, TERMINAL[`1,${nxt}`], TERMINAL[`2,${nxt}`]);
        } else if (tbAt === null && g1 === g2 && g1 >= 5) {
          r = mix(this.advTied, TERMINAL[`1,${server}`], TERMINAL[`2,${server}`]);
        } else {
          const h = server === 1 ? this.h1 : 1 - this.h2;
          r = mix(h, this.setFrom(g1 + 1, g2, 3 - server, tbAt, target), this.setFrom(g1, g2 + 1, 3 - server, tbAt, target));
        }
        this._set.set(key, r);
      }
      return this._set.get(key);
    }
    matchFrom(s1, s2, server) {
      if (s1 >= this.need) return 1;
      if (s2 >= this.need) return 0;
      const key = `${s1},${s2},${server}`;
      if (!this._match.has(key)) {
        const [tbAt, target] = this.setRules(s1, s2);
        const q = this.setFrom(0, 0, server, tbAt, target);
        this._match.set(key, q[0] * this.matchFrom(s1 + 1, s2, 1) + q[1] * this.matchFrom(s1 + 1, s2, 2)
          + q[2] * this.matchFrom(s1, s2 + 1, 1) + q[3] * this.matchFrom(s1, s2 + 1, 2));
      }
      return this._match.get(key);
    }
  }

  // Serve and return strength after shrinkage toward the prior (rank-based or newcomer average)
  function strengths(player, model) {
    const rank = Number(player.last_rank);
    let fPrior = model.f_low, gPrior = model.g_low;
    if (model.prior_type === "rank" && model.f_coef && Number.isFinite(rank) && rank > 0) {
      const x = Math.log(rank);
      const clip = (v, r) => Math.min(Math.max(v, r[0]), r[1]);
      fPrior = clip(model.f_coef[0] * x + model.f_coef[1], model.f_range);
      gPrior = clip(model.g_coef[0] * x + model.g_coef[1], model.g_range);
    }
    const k = model.shrink_k, n = Number(player.svpt), m = Number(player.opp_svpt);
    return { f: (n * Number(player.f) + k * fPrior) / (n + k), g: (m * Number(player.g) + k * gPrior) / (m + k) };
  }

  // Pre-match prediction for player A vs player B
  function predict(playerA, playerB, model, bestOf) {
    const a = strengths(playerA, model), b = strengths(playerB, model);
    const pA = model.f_av + (a.f - model.f_av) - (b.g - model.g_av);
    const pB = model.f_av + (b.f - model.f_av) - (a.g - model.g_av);
    const fmt = bestOf === 5 ? { bestOf: 5, finalTbAt: 6, finalTbTarget: 10 } : { bestOf: 3, finalTbAt: 6, finalTbTarget: 7 };
    const sigma = Number(model.sigma) || 0;
    const nodes = sigma > 0 ? GH.x.map((x, i) => ({ z: Math.SQRT2 * x, w: GH.w[i] / Math.sqrt(Math.PI) })) : [{ z: 0, w: 1 }];
    const clip = (v) => Math.min(Math.max(v, 0.001), 0.999);
    let win = 0;
    for (const u of nodes) for (const v of nodes) {
      const eng = new MatchEngine(sigma > 0 ? clip(pA + sigma * u.z) : pA, sigma > 0 ? clip(pB + sigma * v.z) : pB, fmt);
      win += u.w * v.w * 0.5 * (eng.matchFrom(0, 0, 1) + eng.matchFrom(0, 0, 2));
    }
    return { pA, pB, holdA: gameProb(pA), holdB: gameProb(pB), winA: win };
  }

  const api = { gameProb, MatchEngine, strengths, predict };
  if (typeof window !== "undefined") window.TennisEngine = api;
  if (typeof module !== "undefined") module.exports = api;
})();
