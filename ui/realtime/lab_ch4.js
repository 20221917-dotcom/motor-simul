/* 강의 실습 4장 교류 전동기 (브라우저 계산). 계산식은 lectures/ch4.py 와 같음. */
(function (root) {
  "use strict";
  const { M, C, cx, metric, table, sub, hline, vline, vrect, topLabel, line, pts, draw, tx, svg, COL, el } = root.Lab;
  const RPM = M.RPM, COLP = { a: "#d62828", b: "#2a9d8f", c: "#1d4ed8" }, PH = ["a", "b", "c"];
  const IM = { V: 380, f: 60, P: 4, Rs: 0.5, Xls: 2 * Math.PI * 60 * 3.2e-3, Rr: 0.4, Xlr: 2 * Math.PI * 60 * 3.2e-3, Xm: 2 * Math.PI * 60 * 106e-3, Rc: 0, I_rated: 13 };

  // ---------------------------------------------------------------- 유도 전동기 등가회로
  function circuit(s, Mo, V, f) {
    Mo = Mo || IM; V = V === undefined ? Mo.V : V; f = f === undefined ? Mo.f : f;
    const k = f / Mo.f, Xls = Mo.Xls * k, Xlr = Mo.Xlr * k, Xm = Mo.Xm * k;
    if (Math.abs(s) < 1e-9) s = 1e-9;
    const Vph = V / Math.sqrt(3), Zs = new C(Mo.Rs, Xls), Zr = new C(Mo.Rr / s, Xlr), Zm = new C(0, Xm);
    const Zp = Zm.mul(Zr).div(Zm.add(Zr)), I1 = new C(Vph).div(Zs.add(Zp)), E1 = I1.mul(Zp), I2 = E1.div(Zr);
    const ws = 2 * Math.PI * f / (Mo.P / 2), I2a = I2.abs(), Pag = 3 * I2a * I2a * Mo.Rr / s, Pin = 3 * Vph * I1.re;
    const Pcu1 = 3 * I1.abs() ** 2 * Mo.Rs, Pmech = (1 - s) * Pag;
    return { I1, I2, Pin, Pcu1, Pag, Pcu2: s * Pag, Pmech, T: Pag / ws, pf: Math.cos(I1.arg()), eta: Pin > 0 && Pmech > 0 ? Pmech / Pin : NaN, n: (1 - s) * 120 * f / Mo.P, ws };
  }
  function maxTorque(Mo, V, f) {
    Mo = Mo || IM; V = V === undefined ? Mo.V : V; f = f === undefined ? Mo.f : f;
    const k = f / Mo.f, Zs = new C(Mo.Rs, Mo.Xls * k), Zm = new C(0, Mo.Xm * k);
    const Vth = V / Math.sqrt(3) * Zm.div(Zs.add(Zm)).abs(), Zth = Zs.mul(Zm).div(Zs.add(Zm));
    const R = Zth.re, X = Zth.im + Mo.Xlr * k, ws = 2 * Math.PI * f / (Mo.P / 2), rt = Math.hypot(R, X);
    return [3 * Vth * Vth / (2 * ws * (R + rt)), Mo.Rr / rt];
  }
  function opPoints(Mo, loadf, V, f, n = 1200) {
    f = f === undefined ? Mo.f : f;
    const s = M.linspace(1, 1e-4, n), out = [];
    let prev = null, prevN = null;
    for (const sk of s) {
      const r = circuit(sk, Mo, V, f), d = r.T - loadf(r.n);
      if (prev !== null && (d === 0 || prev * d < 0)) { const a = prev / (prev - d); out.push([prevN + a * (r.n - prevN), d < prev]); }
      prev = d; prevN = r.n;
    }
    return out;
  }
  function doubleCage(s, Mo, Ro, Xo, Ri, Xi) {
    const Vph = Mo.V / Math.sqrt(3), Zs = new C(Mo.Rs, Mo.Xls), Z1 = new C(Ro / s, Xo), Z2 = new C(Ri / s, Xi);
    const Zpar = Z1.mul(Z2).div(Z1.add(Z2)), Zr = new C(0, Mo.Xlr * 0.5).add(Zpar), Zm = new C(0, Mo.Xm);
    const I1 = new C(Vph).div(Zs.add(Zm.mul(Zr).div(Zm.add(Zr)))), I2 = I1.mul(Zm).div(Zm.add(Zr)), ws = 2 * Math.PI * Mo.f / (Mo.P / 2);
    return [3 * I2.abs() ** 2 * Zpar.re / ws, I1.abs()];
  }
  const NEMA = { "A급 (일반, 저슬립)": { single: 0.3 }, "B급 (표준, 저기동전류)": { Ro: 1.2, Xo: 0.8, Ri: 0.32, Xi: 1.6 },
    "C급 (고기동토크)": { Ro: 2.2, Xo: 0.5, Ri: 0.35, Xi: 3.0 }, "D급 (고저항, 고슬립)": { single: 1.9 } };
  const nema = (cls, s) => { const p = NEMA[cls]; if (p.single) return circuit(s, Object.assign({}, IM, { Rr: p.single })).T; return doubleCage(s, IM, p.Ro, p.Xo, p.Ri, p.Xi)[0]; };
  function deepBar(fr, h = 25, rho = 2.8e-8) {
    const d = Math.sqrt(2 * rho / (2 * Math.PI * Math.max(fr, 1e-6) * 4e-7 * Math.PI)), x = Math.min(h * 1e-3 / d, 50);
    return x * (Math.sinh(2 * x) + Math.sin(2 * x)) / (Math.cosh(2 * x) - Math.cos(2 * x));
  }
  function runTests(Mo = IM) {
    const nl = circuit(1e-4, Mo), Iu = circuit(1, Mo, 1).I1.abs(), Vbl = Mo.I_rated / Iu, bl = circuit(1, Mo, Vbl);
    return { R_ll: 2 * Mo.Rs, V_nl: Mo.V, I_nl: nl.I1.abs(), P_nl: nl.Pin, V_bl: Vbl, I_bl: bl.I1.abs(), P_bl: bl.Pin };
  }
  function estimate(m, split = 0.5) {
    const Rs = m.R_ll / 2, Zbl = m.V_bl / Math.sqrt(3) / m.I_bl, Rbl = m.P_bl / (3 * m.I_bl ** 2), Xbl = Math.sqrt(Math.max(Zbl ** 2 - Rbl ** 2, 0));
    const Znl = m.V_nl / Math.sqrt(3) / m.I_nl, Rnl = m.P_nl / (3 * m.I_nl ** 2), Xnl = Math.sqrt(Math.max(Znl ** 2 - Rnl ** 2, 0));
    return { Rs, Rr: Rbl - Rs, Xls: split * Xbl, Xlr: (1 - split) * Xbl, Xm: Xnl - split * Xbl };
  }
  const vfV = (f, boost = 0) => Math.min(boost + (IM.V - boost) * f / IM.f, IM.V);
  function regions(Ilim, npts = 60) {
    const pp = IM.P / 2, nsb = 120 * IM.f / IM.P, n = M.linspace(nsb * 0.02, nsb * 3, npts), fr = M.linspace(0.05, 30, 300);
    const R = { n, T: [], V: [], I: [], f: [], sf: [] };
    for (const nk of n) {
      let best = [0, 0, 0, 0, 0];
      for (const frk of fr) { const f = nk * pp / 60 + frk, V = Math.min(IM.V * f / IM.f, IM.V), r = circuit(frk / f, IM, V, f), I1 = r.I1.abs(); if (I1 <= Ilim && r.T > best[0]) best = [r.T, V, I1, f, frk]; }
      R.T.push(best[0]); R.V.push(best[1]); R.I.push(best[2]); R.f.push(best[3]); R.sf.push(best[4]);
    }
    R.P = R.T.map((T, k) => T * n[k] / 60 * 2 * Math.PI);
    return R;
  }
  function vfClosed(nref, TL, frmax, boost, tend = 3, h = 2e-3) {
    const pp = IM.P / 2, J = 0.1, Kp = 0.02, Ki = 0.2, n = Math.round(tend / h), R = { t: [], n: [], nref: [], fs: [], fr: [], T: [] };
    let wm = 0, x = 0;
    for (let k = 0; k < n; k++) {
      const t = k * h, nr = t >= 0.2 ? nref : 0, tl = t >= 2 ? TL : 0, nm = wm * RPM, e = nr - nm, fu = Kp * e + x, fr = M.clip(fu, -frmax, frmax);
      if (fu === fr) x += Ki * e * h;
      const fm = nm * pp / 60, fs = Math.max(fm + fr, 0.2), V = vfV(fs, boost), T = circuit((fs - fm) / fs, IM, V, fs).T;
      wm += h * (T - tl * Math.sign(Math.abs(wm) > 1e-3 ? wm : 1) - 0.002 * wm) / J;
      if (k % 3 === 0) { R.t.push(t); R.n.push(nm); R.nref.push(nr); R.fs.push(fs); R.fr.push(fr); R.T.push(T); }
    }
    return R;
  }
  // 동기 전동기
  function syncPhasor(Vs, Ef, d, Xd, Xq) {
    Xq = Xq === undefined ? Xd : Xq;
    const Efp = C.polar(Ef, -d);
    let I;
    if (Math.abs(Xd - Xq) < 1e-12) I = new C(Vs).sub(Efp).div(new C(0, Xd));
    else { const q = C.polar(1, -d), dd = q.mul(new C(0, -1)), V = new C(Vs), Vd = V.mul(dd.conj()).re, Vq = V.mul(q.conj()).re;
      const Id = (Vq - Ef) / Xd, Iq = -Vd / Xq; I = dd.scale(Id).add(q.scale(Iq)); }
    const S = new C(3 * Vs).mul(I.conj());
    return { I, Ef: Efp, pf: Math.cos(Math.atan2(I.im, I.re)), P: S.re, Q: S.im };
  }
  const syncTorque = (d, Vs, Ef, Xd, Xq, ws) => [3 / ws * Vs * Ef / Xd * Math.sin(d), 3 / ws * Vs * Vs * (Xd - Xq) / (2 * Xd * Xq) * Math.sin(2 * d)];
  // 회전자계
  function mmf(phi, t, f, poles, mode, unb) {
    const w = 2 * Math.PI * f, pp = poles / 2;
    let cur;
    if (mode.startsWith("한 상")) { const ia = Math.cos(w * t - Math.PI / 6); cur = [ia, 0, -ia]; }
    else { const amps = mode.startsWith("단상") ? [1, 0, 0] : [1, 1, mode.startsWith("불평형") ? unb : 1]; cur = [0, 1, 2].map((k) => amps[k] * Math.cos(w * t - 2 * Math.PI * k / 3)); }
    const F = [0, 1, 2].map((k) => phi.map((p) => cur[k] * Math.cos(pp * p - 2 * Math.PI * k / 3)));
    return [F, phi.map((_, i) => F[0][i] + F[1][i] + F[2][i]), cur];
  }
  function windingMMF(th, q, mode) {
    const slot = Math.PI / (3 * q);
    const phase = (sh) => th.map((t) => { let F = 0; for (let k = 0; k < q; k++) { const c0 = sh + (k - (q - 1) / 2) * slot; F += (Math.cos(t - c0) >= 0 ? 0.5 : -0.5) / q; } return F; });
    let F = phase(0);
    if (mode !== "a상만") { const b = phase(2 * Math.PI / 3), c = phase(4 * Math.PI / 3); F = F.map((v, i) => v - 0.5 * b[i] - 0.5 * c[i]); }
    const a1 = 2 * M.mean(F.map((v, i) => v * Math.cos(th[i]))), b1 = 2 * M.mean(F.map((v, i) => v * Math.sin(th[i])));
    const fund = th.map((t) => a1 * Math.cos(t) + b1 * Math.sin(t)), kd = Math.sin(q * slot / 2) / (q * Math.sin(slot / 2));
    const p1 = 0.5 * (a1 * a1 + b1 * b1), thd = Math.sqrt(Math.max(M.mean(F.map((v) => v * v)) - p1, 0)) / Math.sqrt(p1);
    return { F, fund, kd, thd };
  }
  const arago = (dv, sigma = 5.8e7, B = 0.5, t = 2e-3, vc = 40) => sigma * t * B * B * dv / (1 + (dv / vc) ** 2);

  // ---------------------------------------------------------------- 그림
  function eqSVG(vals) {
    const o = svg.start(560, 200), yT = 60, yB = 170;
    svg.circle(o, 20, yT, 5); svg.circle(o, 20, yB, 5); svg.text(o, 20, (yT + yB) / 2 + 4, "Vs", 13, "#222", "middle");
    svg.line(o, 25, yT, 40, yT); svg.resistor(o, 40, yT, 120, yT); svg.inductor(o, 120, yT, 200, yT); svg.line(o, 200, yT, 330, yT);
    svg.inductor(o, 330, yT, 410, yT); svg.line(o, 410, yT, 440, yT); svg.resistor(o, 440, yT, 440, yB); svg.line(o, 25, yB, 440, yB);
    svg.inductor(o, 265, yT, 265, yB);
    svg.text(o, 80, yT - 22, `Rs ${vals.Rs}`, 12); svg.text(o, 160, yT - 22, `jXls ${vals.Xls}`, 12); svg.text(o, 370, yT - 22, `jXlr′ ${vals.Xlr}`, 12);
    svg.text(o, 285, (yT + yB) / 2, `jXm ${vals.Xm}`, 12, "#222", "start"); svg.text(o, 455, (yT + yB) / 2, vals.Rrs, 12, "#222", "start");
    svg.arrow(o, 40, yT - 42, 110, yT - 42); svg.text(o, 75, yT - 54, vals.I1, 12, "#d62828");
    svg.arrow(o, 330, yT - 42, 400, yT - 42); svg.text(o, 365, yT - 54, vals.I2, 12, "#d62828");
    svg.arrow(o, 248, yT + 20, 248, yB - 20); svg.text(o, 242, (yT + yB) / 2, vals.Im, 12, "#d62828", "end");
    return svg.done(o);
  }
  function phasorFig(items) {
    const tr = [], ann = []; let lim = 1;
    for (const [z, z0, name, col, sh] of items) {
      ann.push({ x: z.re, y: z.im, ax: z0.re, ay: z0.im, xref: "x", yref: "y", axref: "x", ayref: "y", showarrow: true, arrowhead: 2, arrowsize: 1.3, arrowwidth: 2.4, arrowcolor: col, text: "" });
      ann.push({ x: z.re, y: z.im, text: `<b>${name}</b>`, showarrow: false, font: { color: col, size: 13 }, xshift: sh ? sh[0] : z.re >= z0.re ? 14 : -14, yshift: sh ? sh[1] : name.startsWith("I") ? -14 : 10 });
      lim = Math.max(lim, z.abs(), z0.abs());
    }
    const xs = [0], ys = [0]; for (const [z, z0] of items) xs.push(z.re, z0.re), ys.push(z.im, z0.im);
    const pad = 0.15 * lim, xr = [M.min(xs) - pad, M.max(xs) + pad], yr = [M.min(ys) - pad, M.max(ys) + pad];
    return { tr: [{ type: "scatter", x: [0], y: [0], mode: "markers", marker: { size: 4, color: "#333" }, showlegend: false }],
      lay: { annotations: ann, xaxis: { range: xr, showticklabels: false, showgrid: false, zeroline: true }, yaxis: { range: yr, showticklabels: false, showgrid: false, zeroline: true, scaleanchor: "x", constrain: "domain" }, showlegend: false, margin: { l: 10, r: 10, t: 10, b: 10 }, hovermode: false } };
  }

  // ---------------------------------------------------------------- 공통: 전동기 파라미터
  function imControls(s) {
    s.row(); s.check("custom", "유도 전동기 파라미터 직접 바꾸기 (기본 = 380 V, 60 Hz, 4극)", false, { all: true, wide: true });
    s.num("Rs", "Rs [Ω]", 0.01, 5, 0.05, 0.5, { all: true }); s.num("Rr", "Rr′ [Ω]", 0.01, 5, 0.05, 0.4, { all: true });
    s.num("Xls", "Xls [Ω]", 0.05, 10, 0.05, +IM.Xls.toFixed(3), { all: true }); s.num("Xlr", "Xlr′ [Ω]", 0.05, 10, 0.05, +IM.Xlr.toFixed(3), { all: true });
    s.num("Xm", "Xm [Ω]", 1, 200, 1, +IM.Xm.toFixed(2), { all: true }); s.select("P", "극수 P", [2, 4, 6, 8], 4, { all: true });
    s.end();
  }
  const imP = (v) => (v.custom ? Object.assign({}, IM, { Rs: v.Rs, Rr: v.Rr, Xls: v.Xls, Xlr: v.Xlr, Xm: v.Xm, P: +v.P }) : Object.assign({}, IM));

  // ---------------------------------------------------------------- 탭
  const T = {};

  T.structure = function (tab) {
    tab.section((s) => {
      s.h("아라고의 원판: 자석을 돌리면 구리 원판이 와전류 때문에 조금 느리게 따라 돎");
      s.row(); s.slider("vm", "자석 속도 [m/s] (원판 둘레 기준)", 0, 100, 1, 40);
      s.select("mat", "원판 재질", ["구리 (σ = 5.8×10⁷)", "알루미늄 (3.5×10⁷)", "스테인리스 (1.4×10⁶)", "플라스틱 (부도체)"], "구리 (σ = 5.8×10⁷)"); s.slider("bf", "마찰 제동 (상대값)", 0, 2, 0.05, 0.3);
      s.end(); const [c0, c1] = s.cols([3, 2]); s.into(c0); const p = s.plot(300); s.into(c1); const m = s.metrics(2);
      s.note("원판이 자석과 같은 속도가 되면 자속 변화가 없어 와전류·힘이 0 → 항상 조금 느리게 돎 = 유도 전동기의 슬립. 부도체는 와전류가 없어 돌지 않음.");
      const dv = M.linspace(0, 100, 300), F0 = arago(40);
      s.on((v) => {
        const sig = { "구": 5.8e7, "알": 3.5e7, "스": 1.4e6, "플": 0 }[v.mat[0]];
        let vd = 0; if (sig > 0) { let best = Infinity; for (let k = 0; k <= 2000; k++) { const x = v.vm * k / 2000, b = Math.abs(arago(v.vm - x, sig) / F0 - v.bf * x / 40); if (b < best) { best = b; vd = x; } } }
        draw(p, [line(dv, dv.map((x) => arago(x, sig) / F0), "와전류 힘 (상대 속도 = 슬립의 함수)"), pts([v.vm - vd], [arago(v.vm - vd, sig) / F0], "현재 운전점")],
          { xaxis: tx("자석과 원판의 상대 속도 Δv [m/s]"), yaxis: tx("원판을 끄는 힘 (상대값)") });
        metric(m[0], "원판 속도", `${vd.toFixed(1)} m/s`, `자석 ${v.vm} m/s 보다 ${(v.vm - vd).toFixed(1)} m/s 느림`);
        metric(m[1], "슬립 (vm − vd)/vm", v.vm > 0 ? `${((v.vm - vd) / v.vm * 100).toFixed(1)} %` : "—");
      });
    });
    tab.section((s) => {
      s.h("철손: 히스테리시스 손실 (루프 면적 × 주파수) 과 와전류 손실 (주파수² × 두께²)");
      s.row(); s.radio("mat2", "철심 재료", ["연자성체 (규소 강판)", "경자성체 (영구자석 재료)"], "연자성체 (규소 강판)"); s.slider("th", "강판 두께 [mm]", 0.1, 2, 0.05, 0.35);
      s.slider("fq", "주파수 [Hz]", 10, 400, 10, 60); s.slider("Bm", "최대 자속 밀도 [T]", 0.5, 1.8, 0.1, 1.4);
      s.end(); const p = s.plot(340);
      s.on((v) => {
        const Hc = v.mat2.startsWith("연") ? 40 : 600, H = M.linspace(-2000, 2000, 300), ff = M.linspace(1, 400, 200);
        const Ph = ff.map((f) => 0.02 * f * Math.pow(v.Bm, 1.8)), Pe = ff.map((f) => 0.6e-3 * (f * v.th) ** 2 * v.Bm ** 2);
        const lay = sub(1, 2, { titles: ["B–H 히스테리시스 루프 (면적 = 한 주기 손실)", "주파수에 따른 철손"] });
        Object.assign(lay.xaxis, tx("H [A/m]")); Object.assign(lay.yaxis, tx("B [T]")); Object.assign(lay.xaxis2, tx("주파수 [Hz]")); Object.assign(lay.yaxis2, tx("손실 [W/kg] (상대값)"));
        lay.shapes = [vline(v.fq, 2)];
        draw(p, [line(H, H.map((h) => 1.6 * Math.tanh((h - Hc) / 200)), "자화 증가", { color: "#d62828" }), line(H, H.map((h) => 1.6 * Math.tanh((h + Hc) / 200)), "자화 감소", { color: "#1d4ed8" }),
          line(ff, Ph, "히스테리시스 손실 ∝ f", { n: 2, color: "#2a9d8f" }), line(ff, Pe, "와전류 손실 ∝ f²·t²", { n: 2, color: "#e9c46a" }), line(ff, Ph.map((x, i) => x + Pe[i]), "철손 합", { n: 2, width: 3, color: "#264653" })], lay);
      });
    });
    tab.section((s) => {
      s.h("분포권: 슬롯에 나눠 감은 도체가 만드는 계단 모양 기자력 → 정현파에 가까워짐");
      const [c0, c1] = s.cols([1, 3]); s.into(c0); s.options("q", "매극 매상 슬롯 수 q", [1, 2, 3, 4, 6], 2); s.radio("wm", "전류", ["a상만", "3상 합성 (ia = 1, ib = ic = −½)"], "a상만"); const m = s.metrics(2);
      s.into(c1); const p = s.plot(300);
      const th = M.range(1440, (k) => k / 1440 * 2 * Math.PI), x = th.map(M.deg);
      s.on((v) => {
        const r = windingMMF(th, v.q, v.wm);
        draw(p, [line(x, r.F, "실제 기자력 (계단)", { shape: "hv" }), line(x, r.fund, "기본파 성분", { dash: "dot", color: "#d62828" })], { xaxis: Object.assign(tx("공극 위치 (전기각) [°]"), { dtick: 60 }) });
        metric(m[0], "분포 계수 kd", r.kd.toFixed(4)); metric(m[1], "고조파 비율 (THD)", `${(r.thd * 100).toFixed(1)} %`, "q 를 늘리면 줄어듦");
      });
    });
  };

  T.rotating = function (tab) {
    tab.section((s) => {
      s.row(); s.select("mode", "전류 조건", ["평형 3상", "불평형 (c상 크기 변경)", "한 상 단선 (b상 끊김)", "단상 (a상만)"], "평형 3상", { all: true });
      s.select("P", "극수 P", [2, 4, 6], 2, { all: true }); s.slider("unb", "c상 전류 크기 (불평형)", 0, 1.5, 0.1, 0.5, { all: true }); s.num("f", "주파수 f [Hz]", 1, 400, 5, 60, { all: true });
      s.end(); s.row(); const ts = s.slider("t", "시각 t (전원 전기각) [°]", 0, 360, 1, 0, { all: true });
      const btn = el("button", { text: "▶ 재생", style: "padding:6px 14px;border:1px solid #d9534f;color:#d9534f;background:#fff;border-radius:8px;cursor:pointer;align-self:flex-end;margin-bottom:6px" }, s.cur);
      let playing = false, last = 0;
      const tick = (now) => { if (!playing) return; if (now - last > 30) { last = now; ts.value = (+ts.value + 3) % 361; ts.dispatchEvent(new Event("input")); } requestAnimationFrame(tick); };
      btn.onclick = () => { playing = !playing; btn.textContent = playing ? "⏸ 멈춤" : "▶ 재생"; if (playing) requestAnimationFrame(tick); };
      s.end(); const [c0, c1] = s.cols([3, 2]); s.into(c0); const p = s.plot(380); s.into(c1); const pp = s.plot(380);
      s.end(); const pc = s.plot(260), m = s.metrics(3);
      const phi = M.linspace(0, 2 * Math.PI, 361), dg = phi.map(M.deg), tt = M.linspace(0, 360, 361);
      s.on((v) => {
        const t = M.rad(v.t) / (2 * Math.PI * 60), [F, Fs, cur] = mmf(phi, t, 60, +v.P, v.mode, v.unb);
        const tr = PH.map((q, k) => line(dg, F[k], `${q}상 기자력`, { color: COLP[q], dash: "dot", width: 1.4 }));
        tr.push(line(dg, Fs, "합성 기자력", { color: "#111", width: 3 }));
        draw(p, tr, { xaxis: Object.assign(tx("공극 둘레 위치 (기계각) [°]"), { dtick: 45 }), yaxis: Object.assign(tx("기자력 (단위값)"), { range: [-1.7, 1.7] }) });
        let km = 0; Fs.forEach((x, i) => { if (x > Fs[km]) km = i; });
        const pt = [{ type: "scatterpolar", r: [0, Math.max(Fs[km], 0)], theta: [0, dg[km]], mode: "lines+markers", line: { color: "#111", width: 4 }, name: "합성 기자력 최대 위치" }];
        PH.forEach((q, k) => pt.push({ type: "scatterpolar", r: [0, Math.abs(cur[k])], theta: [0, (cur[k] >= 0 ? 120 * k : 120 * k + 180) / (v.P / 2)], mode: "lines", line: { color: COLP[q], width: 2 }, name: `${q}상 성분`, showlegend: false }));
        draw(pp, pt, { polar: { radialaxis: { range: [0, 1.7], showticklabels: false } }, margin: { l: 30, r: 30, t: 20, b: 50 }, legend: { y: -0.05 } });
        draw(pc, PH.map((q, k) => line(tt, tt.map((x) => Math.cos(M.rad(x - 120 * k))), `i${q}`, { color: COLP[q] })),
          { shapes: [vline(v.t, 1, { color: "#111", dash: "solid", width: 2 })], xaxis: Object.assign(tx("전원 전기각 [°] (세로선 = 현재 시각)"), { dtick: 90 }) });
        metric(m[0], "동기 속도 ns = 120f/P", `${(120 * v.f / v.P).toFixed(0)} rpm`); metric(m[1], "전원 1주기 동안 회전", `기계각 ${(720 / v.P).toFixed(0)}°`, "2/P 바퀴");
        metric(m[2], "합성 기자력 크기 (평형)", "상 최대값의 1.5 배");
      });
    });
    tab.section((s) => {
      s.h("고정자 회전자계와 회전자 회전자계: 회전자 속도 nm + 슬립 속도 nr = 동기 속도 ns");
      const [c0, c1] = s.cols([1, 2]); s.into(c0); s.slider("sl", "슬립 s", 0.01, 0.5, 0.01, 0.1); const tq = s.slider("tq", "시각 (전원 주기 수)", 0, 4, 0.01, 1);
      const btn = el("button", { text: "▶ 재생", style: "padding:6px 14px;border:1px solid #d9534f;color:#d9534f;background:#fff;border-radius:8px;cursor:pointer" }, s.cur);
      let playing = false; const tick = () => { if (!playing) return; tq.value = (+tq.value + 0.01) % 4; tq.dispatchEvent(new Event("input")); requestAnimationFrame(tick); };
      btn.onclick = () => { playing = !playing; btn.textContent = playing ? "⏸ 멈춤" : "▶ 재생"; if (playing) requestAnimationFrame(tick); };
      s.note("Fs 와 Fr 은 같이 돌아 사이 각이 일정 (지속적인 토크), 회전자 표시(별)는 그보다 느리게 뒤처짐.");
      s.into(c1); const p = s.plot(340);
      s.on((v) => {
        const as = 360 * v.tq, am = 360 * v.tq * (1 - v.sl), ar = am + 360 * v.tq * v.sl - 105;
        draw(p, [{ type: "scatterpolar", r: [0, 1], theta: [0, as], mode: "lines+markers", line: { color: "#1d4ed8", width: 6 }, name: "고정자 회전자계 Fs (ns)" },
          { type: "scatterpolar", r: [0, 0.75], theta: [0, ar], mode: "lines+markers", line: { color: "#d62828", width: 6 }, name: "회전자 회전자계 Fr (nm + nr)" },
          { type: "scatterpolar", r: [0.95], theta: [am], mode: "markers", marker: { size: 14, color: "#e9c46a", symbol: "star" }, name: "회전자 표시 (nm)" }],
          { polar: { radialaxis: { visible: false, range: [0, 1.05] } }, margin: { l: 30, r: 30, t: 20, b: 60 }, legend: { y: -0.08 } });
      });
    });
  };

  // ---------------------------------------------------------------- 4.1.3 Y결선 3상 권선형 모델 · 회전자 구조
  const WOUND = "권선형 (슬립링 + 외부 저항)", CAGE = "농형 (도체 막대 + 단락환)";
  function wiringState(v, tdeg) {
    const Rr = IM.Rr + (v.rt === WOUND ? v.Rext : 0), Mo = Object.assign({}, IM, { Rr }), s = Math.max(v.sl, 1e-3), r = circuit(s, Mo);
    const w = M.rad(tdeg), a1 = r.I1.arg(), a2 = r.I2.scale(-1).arg(), I1 = r.I1.abs(), I2 = r.I2.abs(), Im = r.I1.sub(r.I2).abs();
    const is = [0, 1, 2].map((k) => Math.SQRT2 * I1 * Math.cos(w + a1 - 2 * Math.PI * k / 3));
    const ir = [0, 1, 2].map((k) => Math.SQRT2 * I2 * Math.cos(s * w + a2 - 2 * Math.PI * k / 3));
    return { s, r, Rr, Mo, I1, I2, Im, a1, a2, w, is, ir, th: (1 - s) * w, Fs: w + a1, Fr: w + a2, Fm: w + r.I1.sub(r.I2).arg() };
  }
  // 단면도 (슬라이드 13 왼쪽): 고정자 3상 도체 · 회전자 도체 · 회전자계
  function crossSVG(st, v) {
    const o = svg.start(360, 360), cx0 = 180, cy0 = 180, P = (r, a) => [cx0 + r * Math.cos(a), cy0 - r * Math.sin(a)];
    svg.circle(o, cx0, cy0, 165, "#eef1f6", "#94a3b8", 1.5); svg.circle(o, cx0, cy0, 128, "#fff", "#94a3b8", 1.5);
    svg.circle(o, cx0, cy0, 98, v.rt === CAGE ? "#f3efe6" : "#eef6f3", "#64748b", 1.5); svg.circle(o, cx0, cy0, 9, "#cbd5e1", "#64748b", 1);
    const mx = Math.SQRT2 * Math.max(st.I1, st.I2, 1e-9);
    const cond = (x, y, i, col, rr = 9) => {
      const a = Math.min(Math.abs(i) / mx, 1); o.push(`<circle cx="${x}" cy="${y}" r="${rr}" fill="${col}" fill-opacity="${0.12 + 0.55 * a}" stroke="${col}" stroke-width="1.5"/>`);
      if (Math.abs(i) / mx < 0.08) return;
      if (i > 0) svg.circle(o, x, y, 2.6, "#111", "#111", 1); else { const d = rr * 0.5; svg.line(o, x - d, y - d, x + d, y + d, "#111", 1.6); svg.line(o, x - d, y + d, x + d, y - d, "#111", 1.6); }
    };
    PH.forEach((q, k) => {           // 고정자: k상 축 = 120k°, 도체는 축 ±90°
      const ax = 2 * Math.PI * k / 3, [x1, y1] = P(146, ax + Math.PI / 2), [x2, y2] = P(146, ax - Math.PI / 2);
      cond(x1, y1, st.is[k], COLP[q]); cond(x2, y2, -st.is[k], COLP[q]);
      const [tx, ty] = P(146, ax + Math.PI / 2 + 0.2), [ux, uy] = P(146, ax - Math.PI / 2 + 0.2);
      svg.text(o, tx, ty, `${q}s`, 11, COLP[q], "middle", "bold"); svg.text(o, ux, uy, `${q}s′`, 11, COLP[q], "middle", "bold");
    });
    if (v.rt === WOUND) PH.forEach((q, k) => {
      const ax = st.th + 2 * Math.PI * k / 3, [x1, y1] = P(80, ax + Math.PI / 2), [x2, y2] = P(80, ax - Math.PI / 2);
      cond(x1, y1, st.ir[k], COLP[q], 8); cond(x2, y2, -st.ir[k], COLP[q], 8);
      const [lx, ly] = P(60, ax + Math.PI / 2); svg.text(o, lx, ly, `${q}r`, 10, COLP[q]);
      const [ex, ey] = P(96, ax); svg.line(o, cx0, cy0, ex, ey, COLP[q], 1, "3 3");
    });
    else for (let j = 0; j < 20; j++) {
      const a = st.th + 2 * Math.PI * j / 20, [x, y] = P(84, a), i = Math.SQRT2 * st.I2 * Math.cos(a - st.Fr - Math.PI / 2);
      cond(x, y, i, "#b45309", 6.5);
    }
    const [mkx, mky] = P(98, st.th); o.push(`<polygon points="${mkx},${mky} ${P(108, st.th + 0.06).join(",")} ${P(108, st.th - 0.06).join(",")}" fill="#e9c46a" stroke="#92400e"/>`);
    const sc = 88 / Math.max(st.I1, st.I2, 1e-9), arr = (ang, len, col, lab) => { const [x, y] = P(len, ang); svg.arrow(o, cx0, cy0, x, y, col, 3.2); const [lx, ly] = P(len + 14, ang); svg.text(o, lx, ly, lab, 12, col, "middle", "bold"); };
    arr(st.Fs, st.I1 * sc, "#1d4ed8", "Fs"); arr(st.Fr, st.I2 * sc, "#d62828", "Fr"); arr(st.Fm, Math.max(st.Im * sc, 18), "#111", "Fm");
    return svg.done(o);
  }
  // Y(또는 Δ) 결선 회로도 (슬라이드 13 오른쪽 + 슬라이드 40 슬립링·외부 저항)
  function wyeCircuitSVG(st, v) {
    const W = 940, H = 330, o = svg.start(W, H), ang = [90, 210, 330].map(M.rad);
    const f1 = (x) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(1)} A`;
    // 전원 단자
    svg.text(o, 60, 22, "3상 전원 (380 V, 60 Hz)", 12, "#333", "middle", "bold");
    const term = [[60, 70], [60, 165], [60, 260]];
    // 고정자
    const cx1 = 270, cy1 = 175;
    svg.text(o, cx1, 18, v.conn === "Y 결선" ? "고정자 권선 (Y 결선)" : "고정자 권선 (Δ 결선)", 13, "#1f2937", "middle", "bold");
    if (v.conn === "Y 결선") {
      const ends = ang.map((a) => [cx1 + 115 * Math.cos(a), cy1 - 115 * Math.sin(a)]);
      PH.forEach((q, k) => {
        const a = ang[k], p = (d) => [cx1 + d * Math.cos(a), cy1 - d * Math.sin(a)];
        svg.line(o, cx1, cy1, ...p(20)); svg.inductor(o, ...p(20), ...p(62), COLP[q]); svg.resistor(o, ...p(62), ...p(98), COLP[q]); svg.line(o, ...p(98), ...ends[k]);
        const [lx, ly] = p(60); svg.text(o, lx + (k === 0 ? 26 : 0), ly + (k === 0 ? 0 : -18), `${q}상 Ns`, 11, COLP[q]);
        svg.line(o, ...ends[k], term[k][0] + 50, ends[k][1], "#333", 1.6); svg.line(o, term[k][0] + 50, ends[k][1], term[k][0] + 50, term[k][1]); svg.line(o, term[k][0] + 50, term[k][1], term[k][0] + 8, term[k][1]);
        svg.circle(o, ...term[k], 6, "#fff"); svg.text(o, term[k][0], term[k][1] - 16, q, 12, COLP[q], "middle", "bold");
        svg.text(o, term[k][0] + 50, term[k][1] + 16, `i${q}s ${f1(st.is[k])}`, 11, "#d62828", "start");
      });
      svg.circle(o, cx1, cy1, 4, "#111"); svg.text(o, cx1 - 8, cy1 - 12, "중성점 n", 10, "#555", "end");
    } else {
      const V = ang.map((a) => [cx1 + 115 * Math.cos(a), cy1 - 115 * Math.sin(a)]), iw = st.I1 / Math.sqrt(3);
      PH.forEach((q, k) => {
        const A = V[k], B = V[(k + 1) % 3], mid = (t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
        svg.line(o, ...A, ...mid(0.2)); svg.inductor(o, ...mid(0.2), ...mid(0.55), COLP[q]); svg.resistor(o, ...mid(0.55), ...mid(0.8), COLP[q]); svg.line(o, ...mid(0.8), ...B);
        const [mx_, my_] = mid(0.5); svg.text(o, mx_ + (k === 1 ? 0 : 0), my_ + (k === 1 ? 16 : -14), `${q}상`, 11, COLP[q]);
        svg.circle(o, ...A, 3.5, "#111");
        svg.line(o, ...A, term[k][0] + 50, A[1], "#333", 1.6); svg.line(o, term[k][0] + 50, A[1], term[k][0] + 50, term[k][1]); svg.line(o, term[k][0] + 50, term[k][1], term[k][0] + 8, term[k][1]);
        svg.circle(o, ...term[k], 6, "#fff"); svg.text(o, term[k][0], term[k][1] - 16, q, 12, COLP[q], "middle", "bold");
        svg.text(o, term[k][0] + 50, term[k][1] + 16, `선전류 ${f1(st.is[k])}`, 11, "#d62828", "start");
      });
      svg.text(o, cx1, 268, `권선 전류 = 선전류/√3 (실효 ${iw.toFixed(1)} A)`, 11, "#555");
    }
    // 공극
    svg.line(o, 420, 30, 420, 320, "#94a3b8", 1.5, "6 5"); svg.text(o, 420, 325, "공극 (자속으로만 연결)", 10, "#64748b");
    // 회전자
    const cx2 = 545, cy2 = 175, wound = v.rt === WOUND;
    svg.text(o, cx2, 18, wound ? "회전자 권선 (Y 결선, 권선형)" : "회전자 (농형: 막대 + 단락환)", 13, "#1f2937", "middle", "bold");
    const ends2 = ang.map((a) => [cx2 + 95 * Math.cos(a), cy2 - 95 * Math.sin(a)]);
    PH.forEach((q, k) => {
      const a = ang[k], p = (d) => [cx2 + d * Math.cos(a), cy2 - d * Math.sin(a)];
      svg.line(o, cx2, cy2, ...p(16)); svg.inductor(o, ...p(16), ...p(52), COLP[q]); svg.resistor(o, ...p(52), ...p(84), COLP[q]); svg.line(o, ...p(84), ...ends2[k]);
      svg.text(o, ...p(40).map((c, i) => c + (i === 0 ? (k === 0 ? 24 : 0) : (k === 0 ? 0 : 16))), `${q}r`, 11, COLP[q]);
    });
    svg.circle(o, cx2, cy2, 4, "#111");
    const irs = PH.map((q, k) => `i${q}r ${f1(st.ir[k] * 1)}`);
    if (wound) {
      const xr = [700, 730, 760], rx = [894, 872, 850];       // 슬립링 3개, 외부 저항 3개
      svg.rect(o, 680, 160, 110, 14, "#cbd5e1", "#64748b", 1, 2);
      // 회전자 권선 끝 → 슬립링 (축 속으로)
      const rt_ = [[[545, 80], [640, 80], [640, 290], [700, 290], [700, 201]], [[463, 222], [463, 312], [760, 312], [760, 201]], [[627, 222], [627, 300], [730, 300], [730, 201]]];
      rt_.forEach((path, k) => svg.poly(o, path, COLP[PH[k]], 1.4));
      PH.forEach((q, k) => {
        const x = xr[k], y = 72 + 14 * k;
        o.push(`<ellipse cx="${x}" cy="167" rx="7" ry="34" fill="#fde68a" stroke="#92400e" stroke-width="1.5"/>`);
        svg.rect(o, x - 6, 116, 12, 14, "#475569", "#111", 1, 1);       // 브러시
        svg.poly(o, [[x, 116], [x, y], [rx[k], y]], "#333", 1.3);
        svg.resistor(o, rx[k], y, rx[k], 230, v.Rext > 0 ? "#7c3aed" : "#94a3b8");
      });
      svg.line(o, 850, 230, 894, 230, "#333", 1.3); svg.circle(o, 872, 230, 3.5, "#111");
      svg.text(o, 735, 46, "슬립링 + 브러시", 11, "#92400e", "middle", "bold");
      svg.text(o, 872, 255, `외부 저항 Rext = ${v.Rext.toFixed(2)} Ω`, 11, "#7c3aed", "middle", "bold");
      svg.text(o, 872, 272, v.Rext > 0 ? "(속도 제어·기동 전류 제한)" : "(0 Ω = 단락: 농형과 같아짐)", 10, "#555");
      irs.forEach((t, k) => svg.text(o, 432, 42 + 15 * k, t, 11, "#d62828", "start"));
    } else {
      o.push(`<circle cx="${cx2}" cy="${cy2}" r="95" fill="none" stroke="#b45309" stroke-width="5" stroke-opacity="0.55"/>`);
      PH.forEach((q, k) => svg.circle(o, ...ends2[k], 4, "#b45309", "#b45309"));
      svg.text(o, cx2 + 110, 60, "단락환 (End Ring)", 11, "#b45309", "start", "bold");
      svg.text(o, 700, 150, "도체 끝이 단락환에 직접 붙어 있어", 11, "#333", "start"); svg.text(o, 700, 168, "밖으로 꺼낼 단자가 없음", 11, "#333", "start");
      svg.text(o, 700, 186, "→ 외부 저항을 달 수 없음 (Rext = 0)", 11, "#333", "start");
      svg.text(o, 700, 214, "등가회로에서는 3상 회전자 권선을", 11, "#555", "start"); svg.text(o, 700, 232, "단락한 것과 같게 취급", 11, "#555", "start");
      irs.forEach((t, k) => svg.text(o, 432, 42 + 15 * k, t, 11, "#d62828", "start"));
    }
    return svg.done(o);
  }
  // 회전자 구조 그림 (슬라이드 8)
  function cageSVG(sel) {
    const o = svg.start(420, 230), rx = 22, ry = 70, x1 = 110, x2 = 320, cy = 110, n = 16, skew = 0.25;
    svg.rect(o, 4, 4, 412, 222, sel ? "#fffbeb" : "#fff", sel ? "#d97706" : "#e5e7eb", sel ? 2.5 : 1, 10);
    svg.line(o, 30, cy, 400, cy, "#94a3b8", 8);
    for (let j = 0; j < n; j++) {
      const a = 2 * Math.PI * j / n, b = a + skew, front = Math.cos(a) > -0.15;
      const p1 = [x1 + rx * Math.cos(a), cy - ry * Math.sin(a)], p2 = [x2 + rx * Math.cos(b), cy - ry * Math.sin(b)];
      svg.line(o, ...p1, ...p2, front ? "#b45309" : "#e7c9a3", front ? 3 : 2);
    }
    o.push(`<ellipse cx="${x1}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="#92400e" stroke-width="7"/>`);
    o.push(`<ellipse cx="${x2}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="#92400e" stroke-width="7"/>`);
    svg.text(o, x1, 198, "단락환", 11, "#92400e", "middle", "bold"); svg.text(o, x2, 198, "단락환", 11, "#92400e", "middle", "bold");
    svg.text(o, 215, 22, "도체 막대 (약간 비스듬히, skew)", 11, "#b45309", "middle", "bold");
    svg.text(o, 210, 216, "농형: 막대를 슬롯에 넣고 양 끝을 단락 — 간단·튼튼 (유도 전동기의 약 95 %)", 11, "#333");
    return svg.done(o);
  }
  function woundSVG(sel, Rext) {
    const o = svg.start(420, 230), cy = 105;
    svg.rect(o, 4, 4, 412, 222, sel ? "#f5f3ff" : "#fff", sel ? "#7c3aed" : "#e5e7eb", sel ? 2.5 : 1, 10);
    svg.line(o, 20, cy, 300, cy, "#94a3b8", 8);
    svg.rect(o, 40, cy - 60, 130, 120, "#e5e7eb", "#64748b", 1.5, 8);
    for (let k = 0; k < 7; k++) { const x = 52 + k * 17; o.push(`<path d="M${x},${cy - 58} q8,58 0,116" fill="none" stroke="${COL[k % 3]}" stroke-width="3"/>`); }
    svg.text(o, 105, cy + 76, "회전자 철심 + 3상 분포권", 11, "#333", "middle", "bold");
    const xr = [205, 230, 255];
    xr.forEach((x, k) => { o.push(`<ellipse cx="${x}" cy="${cy}" rx="7" ry="26" fill="#fde68a" stroke="#92400e" stroke-width="1.5"/>`); svg.rect(o, x - 5, cy - 44, 10, 14, "#475569", "#111", 1, 1); svg.line(o, x, cy - 44, x, 30 + 8 * k, "#333", 1.3); svg.line(o, x, 30 + 8 * k, 330, 30 + 8 * k, "#333", 1.3); });
    svg.line(o, 170, cy - 10, 205, cy - 10, "#7c3aed", 1.3); svg.text(o, 230, cy + 44, "슬립링 + 브러시", 11, "#92400e", "middle", "bold");
    [0, 1, 2].forEach((k) => { const x = 340 + 18 * k; svg.line(o, 330, 30 + 8 * k, x, 30 + 8 * k, "#333", 1.3); svg.resistor(o, x, 30 + 8 * k, x, 150, Rext > 0 ? "#7c3aed" : "#94a3b8"); });
    svg.line(o, 340, 150, 376, 150, "#333", 1.3);
    svg.text(o, 360, 172, "외부 저항", 11, "#7c3aed", "middle", "bold");
    svg.text(o, 210, 216, "권선형: 권선 끝을 슬립링으로 꺼내 외부 저항 연결 → 속도 제어·기동", 11, "#333");
    return svg.done(o);
  }
  // 회전자 등가회로 변환 (슬라이드 18)
  function rotorEqSVG(left, vals) {
    const o = svg.start(380, 210), yT = 50, yB = 175, x0 = 50, x1 = 300;
    svg.circle(o, x0, yT, 4); svg.circle(o, x0, yB, 4); svg.line(o, x0, yB, x1, yB);
    svg.line(o, x0, yT, 140, yT); svg.inductor(o, 140, yT, 230, yT); svg.line(o, 230, yT, x1, yT); svg.resistor(o, x1, yT, x1, yB);
    svg.arrow(o, x0, yB - 30, x0, yT + 30, "#2a9d8f"); svg.text(o, x0 - 8, (yT + yB) / 2, left ? "s·Er0" : "Er0", 13, "#2a9d8f", "end", "bold");
    svg.text(o, 185, yT - 24, left ? "j s·Xlr (fr)" : "j Xlr (fs)", 12, "#333"); svg.text(o, x1 + 12, (yT + yB) / 2 - 10, left ? "Rr" : "Rr / s", 13, "#333", "start", "bold");
    svg.text(o, x1 + 12, (yT + yB) / 2 + 10, vals.R, 11, "#555", "start");
    svg.arrow(o, 95, yT - 12, 135, yT - 12); svg.text(o, 115, yT - 26, `Ir = ${vals.I}`, 12, "#d62828");
    svg.text(o, 185, yB + 22, vals.f, 11, "#555");
    return svg.done(o);
  }

  T.wiring = function (tab) {
    tab.section((s) => {
      s.note("교재 4.1.3 의 <b>Y 결선된 3상 권선형 유도 전동기</b> 모델입니다. 고정자 3상 권선(as·bs·cs)은 120° 간격, 회전자 3상 권선(ar·br·cr)은 회전자와 함께 θr 만큼 돌아갑니다. 회전자 종류를 바꿔 농형과 비교해 보세요.");
      s.row(); s.radio("rt", "회전자 종류", [WOUND, CAGE], WOUND, { all: true }); s.radio("conn", "고정자 결선", ["Y 결선", "Δ 결선"], "Y 결선", { all: true });
      s.slider("Rext", "외부 저항 Rext [Ω] (권선형만, 고정자 측 환산)", 0, 4, 0.05, 0, { all: true }); s.slider("sl", "슬립 s", 0.01, 1, 0.01, 0.05, { all: true });
      s.end(); s.row(); const ts = s.slider("tw", "시각 (전원 전기각) [°]", 0, 1440, 2, 0, { wide: true });
      const btn = el("button", { text: "▶ 재생", style: "padding:6px 14px;border:1px solid #d9534f;color:#d9534f;background:#fff;border-radius:8px;cursor:pointer;align-self:flex-end;margin-bottom:6px" }, s.cur);
      let playing = false, last = 0;
      const tick = (now) => { if (!playing) return; if (now - last > 30) { last = now; ts.value = (+ts.value + 4) % 1441; ts.dispatchEvent(new Event("input")); } requestAnimationFrame(tick); };
      btn.onclick = () => { playing = !playing; btn.textContent = playing ? "⏸ 멈춤" : "▶ 재생"; if (playing) requestAnimationFrame(tick); };
      s.end(); const [c0, c1] = s.cols([2, 3]); s.into(c0); s.html("<b>단면 (2극)</b>"); const cs = s.svg(340);
      s.html('<div class="note">● 나오는 전류, × 들어가는 전류 (진할수록 큼) · 노란 표시 = 회전자 위치 θr<br><b style="color:#1d4ed8">Fs</b> 고정자 기자력, <b style="color:#d62828">Fr</b> 회전자 기자력, <b>Fm</b> 둘의 합 (자화)</div>');
      s.into(c1); const p = s.plot(420); s.end();
      s.html("<b>결선 회로도</b> (전류 값은 위 시각의 순시값)"); const cc = s.svg(340); const m = s.metrics(4);
      s.on((v) => {
        const st = wiringState(v, v.tw); cs.innerHTML = crossSVG(st, v); cc.innerHTML = wyeCircuitSVG(st, v);
        const fr = st.s * 60, Y = v.conn === "Y 결선", VL = IM.V;
        metric(m[0], "회전자 위치 θr · 회전자계", `${(M.deg(st.th) % 360).toFixed(0)}° · ${(v.tw % 360).toFixed(0)}°`, "회전자는 (1−s) 배 속도로 뒤처짐");
        metric(m[1], "회전자 전류 주파수 fr = s·f", `${fr.toFixed(1)} Hz`, `실효 ${st.I2.toFixed(1)} A (고정자 환산)`);
        metric(m[2], Y ? "Y: 권선 전압 = VL/√3" : "Δ: 권선 전압 = VL", `${(Y ? VL / Math.sqrt(3) : VL).toFixed(0)} V`, Y ? "권선 전류 = 선전류" : "권선 전류 = 선전류/√3");
        metric(m[3], "선전류 · 토크", `${st.I1.toFixed(1)} A · ${st.r.T.toFixed(1)} N·m`, `회전자 저항 ${st.Rr.toFixed(2)} Ω`);
        const ts_ = M.linspace(0, 1440, 361), tr2 = M.linspace(0, 720 / st.s, 361), lay = sub(2, 1, { titles: [`고정자 상전류 (60 Hz)`, `회전자 상전류 (${fr.toFixed(1)} Hz, 더 느림)`], ygap: 0.16 });
        const tr = PH.map((q, k) => line(ts_.map((x) => x / 360 / 60 * 1000), ts_.map((x) => Math.SQRT2 * st.I1 * Math.cos(M.rad(x) + st.a1 - 2 * Math.PI * k / 3)), `i${q}s`, { color: COLP[q] }));
        PH.forEach((q, k) => tr.push(line(tr2.map((x) => x / 360 / 60 * 1000), tr2.map((x) => Math.SQRT2 * st.I2 * Math.cos(st.s * M.rad(x) + st.a2 - 2 * Math.PI * k / 3)), `i${q}r`, { color: COLP[q], dash: "dot", n: 2 })));
        const tnow = v.tw / 360 / 60 * 1000;
        lay.shapes = [vline(tnow, 1, { color: "#111", dash: "solid", width: 1.5 }), vline(tnow, 2, { color: "#111", dash: "solid", width: 1.5 })];
        Object.assign(lay.xaxis2, tx("시간 [ms]")); Object.assign(lay.yaxis, tx("[A]")); Object.assign(lay.yaxis2, tx("[A]"));
        draw(p, tr, lay);
      });
    });
    tab.section((s) => {
      s.h("회전자 종류에 따른 토크–속도 (권선형은 외부 저항으로 곡선을 옮길 수 있음)");
      const p = s.plot(300), sl = M.linspace(1, 0.002, 300), n = sl.map((x) => (1 - x) * 1800);
      s.on((v) => {
        const tr = [line(n, sl.map((x) => circuit(x, IM).T), "농형 / 권선형 Rext = 0", { color: "#b45309", width: 2.5 })];
        if (v.rt === WOUND && v.Rext > 0) tr.push(line(n, sl.map((x) => circuit(x, Object.assign({}, IM, { Rr: IM.Rr + v.Rext })).T), `권선형 Rext = ${v.Rext.toFixed(2)} Ω`, { color: "#7c3aed", width: 2.5 }));
        const Rr = IM.Rr + (v.rt === WOUND ? v.Rext : 0), T0 = circuit(Math.max(v.sl, 1e-3), Object.assign({}, IM, { Rr })).T;
        tr.push(pts([(1 - v.sl) * 1800], [T0], "현재 슬립"));
        draw(p, tr, { xaxis: tx("속도 [rpm]"), yaxis: tx("토크 [N·m]") });
      });
    });
    tab.section((s) => {
      s.h("회전자 구조 (교재 슬라이드: 농형 · 권선형)");
      const [c0, c1] = s.cols([1, 1]); s.into(c0); const a = s.svg(230); s.into(c1); const b = s.svg(230);
      s.on((v) => { a.innerHTML = cageSVG(v.rt === CAGE); b.innerHTML = woundSVG(v.rt === WOUND, v.Rext); });
    });
    tab.section((s) => {
      s.h("회전자 권선의 등가회로: 회전자 주파수 fr 의 회로를 고정자 주파수 fs 의 회로로 바꾸기 (임피던스와 기전력을 s 로 나눔)");
      s.row(); s.slider("aT", "권선비 a = Ns/Nr", 0.5, 4, 0.1, 2); s.end();
      const [c0, c1] = s.cols([1, 1]); s.into(c0); s.html("<b>실제 회전자 회로 (주파수 fr = s·f)</b>"); const l = s.svg(210); s.into(c1); s.html("<b>s 로 나눈 회로 (주파수 fs = f)</b>"); const r = s.svg(210);
      s.end(); const m = s.metrics(3);
      s.on((v) => {
        const st = wiringState(v, 0), a = v.aT, Rr = st.Rr / (a * a), Ir = st.I2 * a, Er0 = st.r.I2.mul(new C(st.Rr / st.s, IM.Xlr)).abs() / a;
        l.innerHTML = rotorEqSVG(true, { I: `${Ir.toFixed(1)} A`, R: `${Rr.toFixed(3)} Ω`, f: `fr = ${(st.s * 60).toFixed(1)} Hz, sEr0 = ${(st.s * Er0).toFixed(1)} V` });
        r.innerHTML = rotorEqSVG(false, { I: `${Ir.toFixed(1)} A`, R: `${(Rr / st.s).toFixed(3)} Ω`, f: `fs = 60 Hz, Er0 = ${Er0.toFixed(1)} V` });
        metric(m[0], "두 회로의 전류 크기", `${Ir.toFixed(2)} A`, "같음 → 고정자 회로에 바로 연결 가능");
        metric(m[1], "고정자 측 환산 (×a, ÷a)", `Ir′ = Ir/a = ${st.I2.toFixed(2)} A`, `Rr′ = a²Rr = ${st.Rr.toFixed(3)} Ω`);
        metric(m[2], "Rr′/s 의 의미", `${(st.Rr / st.s).toFixed(2)} Ω`, "= Rr′ (동손) + Rr′(1−s)/s (기계적 출력)");
      });
    });
  };

  T.emf = function (tab) {
    tab.section((s) => {
      s.row(); s.slider("Bmax", "최대 공극 자속 밀도 Bmax [T]", 0.3, 1.2, 0.05, 0.8); s.slider("lr", "철심 길이 l × 반지름 r [cm²]", 20, 400, 10, 120);
      s.slider("N", "상당 직렬 턴 수 N", 20, 300, 10, 100); s.slider("fs", "주파수 f [Hz]", 10, 120, 5, 60);
      s.end(); const p = s.plot(320), m = s.metrics(3);
      s.on((v) => {
        const phi = 2 * v.Bmax * v.lr * 1e-4, Kw = 0.92, E = 4.44 * v.fs * v.N * phi * Kw, th = M.linspace(0, 360, 361), t = M.linspace(0, 2 / v.fs, 300), tm = t.map((x) => x * 1000);
        const lay = sub(1, 3, { titles: ["공극 자속 밀도 B(θ) = Bmax cosθ", "a상 쇄교 자속 λa(t)", "유기 기전력 ea(t) = −dλa/dt"] });
        Object.assign(lay.xaxis, tx("θ [°]")); Object.assign(lay.xaxis2, tx("시간 [ms]")); Object.assign(lay.xaxis3, tx("시간 [ms]"));
        const pa = M.linspace(0, 90, 46), pb = M.linspace(270, 360, 46), fillo = { fill: "tozeroy", fillcolor: "rgba(29,78,216,0.18)", color: "rgba(29,78,216,0.0)", legend: false };
        const tr = [line(pa, pa.map((d) => v.Bmax * Math.cos(M.rad(d))), "", fillo), line(pb, pb.map((d) => v.Bmax * Math.cos(M.rad(d))), "", fillo), line(th, th.map((d) => v.Bmax * Math.cos(M.rad(d))), "B(θ) (색칠 = 한 극의 자속 φ)"), line(tm, t.map((x) => v.N * phi * Kw * Math.cos(2 * Math.PI * v.fs * x)), "λa", { n: 2, color: "#7c3aed" })];
        PH.forEach((q, k) => tr.push(line(tm, t.map((x) => E * Math.SQRT2 * Math.sin(2 * Math.PI * v.fs * x - 2 * Math.PI * k / 3)), `e${q}`, { n: 3, color: COLP[q] })));
        draw(p, tr, lay);
        metric(m[0], "극당 자속 φ = 2·Bmax·l·r", `${(phi * 1000).toFixed(2)} mWb`); metric(m[1], "유기 기전력 실효값 E = 4.44 f N φ Kw", `${E.toFixed(1)} V`, `권선 계수 Kw = ${Kw}`);
        metric(m[2], "공극 자속 ∝ E / f", `${(E / v.fs).toFixed(2)} V/Hz`, "V/f 를 일정하게 하면 자속 일정");
      });
    });
    tab.section((s) => {
      s.h("회전자 유기 기전력과 주파수: 슬립에 비례 (정지 시 최대, 동기 속도에서 0)");
      const p = s.plot(280); s.row(); s.slider("sv", "슬립 s", 0.005, 1, 0.005, 0.03); s.end(); const m = s.metrics(2);
      const ns = 1800, n = M.linspace(0, ns, 200);
      s.on((v) => {
        const lay = sub(1, 2, { titles: ["회전자 기전력 Er = s·Er0 (상대값)", "회전자 주파수 fr = s·f [Hz]"] }); Object.assign(lay.xaxis, tx("회전자 속도 [rpm]")); Object.assign(lay.xaxis2, tx("회전자 속도 [rpm]"));
        lay.shapes = [vline((1 - v.sv) * ns, 1, { color: "#d62828" }), vline((1 - v.sv) * ns, 2, { color: "#d62828" })];
        draw(p, [line(n, n.map((x) => 1 - x / ns), "Er"), line(n, n.map((x) => (1 - x / ns) * 60), "fr", { n: 2, color: "#2a9d8f" })], Object.assign(lay, { showlegend: false, margin: { b: 40 } }));
        const I1 = new C(v.sv * 100).div(new C(IM.Rr, v.sv * IM.Xlr)), I2 = new C(100).div(new C(IM.Rr / v.sv, IM.Xlr));
        metric(m[0], "실제 회전자 회로 sE/(Rr + j s Xr)", `${I1.abs().toFixed(2)} A`, `주파수 fr = ${(v.sv * 60).toFixed(2)} Hz`);
        metric(m[1], "고정자 주파수로 변환 E/(Rr/s + jXr)", `${I2.abs().toFixed(2)} A`, "크기가 같음 → 등가회로에 Rr/s 로 그림");
      });
    });
  };

  T.equivalent = function (tab) {
    tab.section((s) => imControls(s));
    tab.section((s) => {
      const [c0, c1] = s.cols([1, 2]); s.into(c0); s.slider("nr", "회전 속도 [% 동기 속도]", 0, 100, 0.25, 97, { all: true }); const m = s.metrics(4); s.into(c1); const box = s.svg(220);
      s.end(); const p = s.plot(320);
      s.on((v) => {
        const Mo = imP(v), ns = 120 * Mo.f / Mo.P, sl = Math.max(1 - v.nr / 100, 1e-4), r = circuit(sl, Mo);
        box.innerHTML = eqSVG({ Rs: Mo.Rs.toFixed(2), Xls: Mo.Xls.toFixed(2), Xlr: Mo.Xlr.toFixed(2), Xm: Mo.Xm.toFixed(1), Rrs: `Rr′/s = ${(Mo.Rr / sl).toFixed(2)} Ω`,
          I1: `I1 = ${r.I1.abs().toFixed(1)} A`, I2: `I2′ = ${r.I2.abs().toFixed(1)} A`, Im: `Im = ${r.I1.sub(r.I2).abs().toFixed(1)} A` });
        metric(m[0], "속도 · 슬립", `${(v.nr / 100 * ns).toFixed(0)} rpm`, `s = ${sl.toFixed(4)}`); metric(m[1], "토크", `${r.T.toFixed(1)} N·m`);
        metric(m[2], "역률", `${r.pf.toFixed(3)} (지상)`); metric(m[3], "효율", isFinite(r.eta) ? `${(r.eta * 100).toFixed(1)} %` : "—");
        const labs = ["입력 전력", "고정자 동손", "공극 전력", "회전자 동손 s·Pag", "기계적 출력 (1−s)Pag"], vals = [r.Pin, r.Pcu1, r.Pag, r.Pcu2, r.Pmech].map((x) => x / 1000);
        draw(p, [{ type: "bar", x: labs, y: vals, marker: { color: ["#264653", "#e76f51", "#2a9d8f", "#e76f51", "#e9c46a"] }, text: vals.map((x) => `${x.toFixed(2)} kW`), textposition: "outside", showlegend: false }],
          { yaxis: tx("kW"), showlegend: false, margin: { b: 40 }, hovermode: false });
      });
    });
  };

  T.characteristics = function (tab) {
    tab.section((s) => imControls(s));
    tab.section((s) => {
      s.row(); s.select("load", "부하", ["일정 토크", "속도 제곱 (팬·펌프)", "없음"], "일정 토크"); s.slider("TL", "부하 토크 (동기 속도 기준) [N·m]", 0, 150, 5, 50); s.slider("Vr", "전압 [% 정격]", 50, 110, 5, 100);
      s.end(); const p = s.plot(440), m = s.metrics(4);
      s.on((v) => {
        const Mo = imP(v), ns = 120 * Mo.f / Mo.P, V = Mo.V * v.Vr / 100, sl = M.linspace(2, -1, 900).filter((x) => Math.abs(x) > 1e-4), R = sl.map((x) => circuit(x, Mo, V));
        const n = R.map((r) => r.n), [Tmax, smax] = maxTorque(Mo, V);
        const lf = v.load === "일정 토크" ? (x) => v.TL : v.load === "없음" ? () => 0 : (x) => v.TL * (x / ns) ** 2;
        const lay = sub(1, 2, { titles: ["토크–속도 특성", "전류·역률·효율 (전동기 영역)"], colw: [0.6, 0.4] });
        const tr = [line(n, R.map((r) => r.T), "전동기 토크", { color: "#264653", width: 3 })];
        if (v.load !== "없음") {
          const nn = M.linspace(0, ns, 200); tr.push(line(nn, nn.map(lf), "부하 토크", { color: "#e76f51" }));
          for (const [nk, stb] of opPoints(Mo, lf, V)) tr.push(pts([nk], [lf(nk)], stb ? "안정 운전점" : "불안정 운전점", { color: stb ? "#16a34a" : "#d62828", symbol: stb ? "circle" : "x", size: 13 }));
        }
        tr.push(pts([(1 - smax) * ns], [Tmax], "최대 토크", { color: "#111", size: 10, text: ["최대 토크"], textpos: "top center" }));
        const mi = sl.map((x, i) => (x > 0 && x <= 1 ? i : -1)).filter((i) => i >= 0), nm = mi.map((i) => n[i]);
        tr.push(line(nm, mi.map((i) => R[i].I1.abs()), "고정자 전류 [A]", { n: 2, color: "#1d4ed8" }), line(nm, mi.map((i) => R[i].I2.abs()), "회전자 전류 [A]", { n: 2, dash: "dash", color: "#7c3aed" }),
          line(nm, mi.map((i) => (1 - sl[i]) * 100), "이상 효율 1 − s [%]", { n: 2, dash: "dot", color: "#94a3b8" }), line(nm, mi.map((i) => R[i].pf * 100), "역률 [%]", { n: 2, color: "#e9c46a" }),
          line(nm, mi.map((i) => R[i].eta * 100), "효율 [%]", { n: 2, color: "#2a9d8f" }));
        lay.shapes = [vrect(-ns, 0, 1, "rgba(29,78,216,0.08)"), vrect(0, ns, 1, "rgba(42,157,143,0.08)"), vrect(ns, 2 * ns, 1, "rgba(231,111,81,0.08)")];
        lay.annotations.push(topLabel(-ns / 2, "플러깅 (s > 1)"), topLabel(ns / 2, "전동기 (0 < s < 1)"), topLabel(1.5 * ns, "발전기 (s < 0)"));
        Object.assign(lay.xaxis, tx("속도 [rpm]")); Object.assign(lay.xaxis2, tx("속도 [rpm]")); Object.assign(lay.yaxis, tx("토크 [N·m]"));
        draw(p, tr, lay);
        const st = circuit(1, Mo, V);
        metric(m[0], "최대 토크", `${Tmax.toFixed(0)} N·m`, `슬립 ${smax.toFixed(3)} (${((1 - smax) * ns).toFixed(0)} rpm)`); metric(m[1], "기동 토크 (s = 1)", `${st.T.toFixed(0)} N·m`);
        metric(m[2], "기동 전류", `${st.I1.abs().toFixed(0)} A`); metric(m[3], "동기 속도", `${ns.toFixed(0)} rpm`);
      });
    });
    tab.section((s) => {
      s.h("토크 식의 근사: 동기 속도 근처는 슬립에 비례, 저속은 슬립에 반비례");
      const p = s.plot(300);
      s.on((v) => {
        const Mo = imP(v), ns = 120 * Mo.f / Mo.P, V = Mo.V * v.Vr / 100, Vph = V / Math.sqrt(3), ws = 2 * Math.PI * Mo.f / (Mo.P / 2), sp = M.linspace(0.002, 1, 300), n = sp.map((x) => (1 - x) * ns);
        const Tmax = maxTorque(Mo, V)[0];
        draw(p, [line(n, sp.map((x) => circuit(x, Mo, V).T), "등가회로 토크", { width: 3 }), line(n, sp.map((x) => 3 / ws * Vph * Vph / Mo.Rr * x), "작은 슬립 근사 T ≈ 3Vs²s/(ωs Rr) (∝ s)", { dash: "dot", color: "#d62828" }),
          line(n, sp.map((x) => 3 / ws * Vph * Vph * Mo.Rr / ((Mo.Xls + Mo.Xlr) ** 2 * x)), "큰 슬립 근사 T ≈ 3Vs²Rr/(ωs X² s) (∝ 1/s)", { dash: "dash", color: "#2a9d8f" })],
          { xaxis: tx("속도 [rpm]"), yaxis: Object.assign(tx("토크 [N·m]"), { range: [0, Tmax * 1.4] }) });
      });
    });
    tab.section((s) => {
      s.h("교재 예제 1 (5 HP, 220 V, 60 Hz, 1750 r/min, 4극, 역률 0.85, 효율 90 %) · 예제 2 (팬 부하 TL = 0.1ωm, Rr = 0.379 Ω)");
      s.row(); s.num("hp", "출력 [HP]", 0.5, 100, 0.5, 5, { all: true }); s.num("VL", "선간 전압 [V]", 100, 1000, 10, 220, { all: true }); s.num("nrt", "정격 속도 [r/min]", 100, 3600, 10, 1750, { all: true }); s.num("pf", "역률", 0.5, 1, 0.01, 0.85, { all: true }); s.num("Rr2", "예제 2: Rr [Ω]", 0.05, 5, 0.001, 0.379);
      s.end(); const tb = s.table(), nt = s.note();
      s.on((v) => {
        const Pm = v.hp * 746, Ir = Pm / (Math.sqrt(3) * v.VL * v.pf * 0.9), ns1 = 1800, s1 = (ns1 - v.nrt) / ns1;
        table(tb, ["항목", "값"], [["① 정격 전류 = Pm / (√3·V·cosθ·η)", `${Ir.toFixed(1)} A`], ["② 동기 속도 120f/P", `${ns1} r/min`], ["② 정격 슬립", s1.toFixed(4)],
          ["③ 슬립 주파수 fr = s·f", `${(s1 * 60).toFixed(3)} Hz`], ["④ 정격 토크 Pm/ωm", `${(Pm / (v.nrt / 60 * 2 * Math.PI)).toFixed(2)} N·m`]]);
        const ws2 = 60 * Math.PI; let best = Infinity, wsol = 0;
        for (let k = 0; k <= 20000; k++) { const w = 150 + (ws2 - 1e-3 - 150) * k / 20000, Tm = 3 / ws2 * (220 / Math.sqrt(3)) ** 2 / v.Rr2 * (ws2 - w) / ws2, d = Math.abs(Tm - 0.1 * w); if (d < best) { best = d; wsol = w; } }
        nt.innerHTML = `예제 2: 3/ωs·Vs²/Rr·(ωs − ωm)/ωs = 0.1·ωm 을 풀면 <b>ωm = ${wsol.toFixed(1)} rad/s = ${(wsol * RPM).toFixed(1)} r/min</b> (교재: 183.4 rad/s, 1751.3 r/min)`;
      });
    });
  };

  T.rotor = function (tab) {
    tab.section((s) => {
      s.row(); s.slider("Ro", "바깥 도체 저항 [Ω]", 0.5, 5, 0.1, 2); s.slider("Xo", "바깥 도체 리액턴스 [Ω]", 0.1, 3, 0.1, 0.6); s.slider("Ri", "안쪽 도체 저항 [Ω]", 0.1, 1, 0.05, 0.3); s.slider("Xi", "안쪽 도체 리액턴스 [Ω]", 0.5, 8, 0.1, 3);
      s.end(); const p = s.plot(380);
      const sl = M.linspace(1, 0.002, 300), n = sl.map((x) => (1 - x) * 1800);
      s.on((v) => {
        const lay = sub(1, 2, { titles: ["토크–속도", "전류–속도"] }), tr = [];
        [["일반 농형 (저저항 0.4 Ω)", 0.4, "#264653"], ["고저항 농형 (1.6 Ω)", 1.6, "#e76f51"]].forEach(([lab, Rr, c]) => { const R = sl.map((x) => circuit(x, Object.assign({}, IM, { Rr })));
          tr.push(line(n, R.map((r) => r.T), lab, { color: c }), line(n, R.map((r) => r.I1.abs()), "", { color: c, n: 2, legend: false })); });
        const D = sl.map((x) => doubleCage(x, IM, v.Ro, v.Xo, v.Ri, v.Xi));
        tr.push(line(n, D.map((d) => d[0]), "2중 농형", { color: "#2a9d8f", width: 3 }), line(n, D.map((d) => d[1]), "", { color: "#2a9d8f", width: 3, n: 2, legend: false }));
        Object.assign(lay.xaxis, tx("속도 [rpm]")); Object.assign(lay.xaxis2, tx("속도 [rpm]"));
        draw(p, tr, lay);
      });
    });
    tab.section((s) => {
      s.h("심구형 도체: 회전자 주파수가 높을수록(기동 시) 유효 저항이 커짐 (표피 효과)");
      const [c0, c1] = s.cols([1, 3]); s.into(c0); s.slider("hb", "도체 깊이 [mm]", 5, 50, 1, 25); s.into(c1); const p = s.plot(280);
      const fr = M.linspace(0.1, 60, 300);
      s.on((v) => draw(p, [line(fr, fr.map((f) => deepBar(f, v.hb)), "R_ac / R_dc")], { shapes: [vrect(0, 3, 1, "rgba(42,157,143,0.12)"), vline(60, 1)],
        annotations: [topLabel(1.5, "정상 운전 (1~3 Hz)"), topLabel(57, "기동 시 (60 Hz)")], xaxis: tx("회전자 주파수 fr [Hz]"), yaxis: tx("저항비 R_ac / R_dc"), showlegend: false, margin: { b: 40 } }));
    });
    tab.section((s) => {
      s.h("NEMA 형식별 토크–속도 특성 (A·B·C·D 급)");
      const p = s.plot(320), sl = M.linspace(1, 0.002, 300), n = sl.map((x) => (1 - x) * 1800);
      draw(p, Object.keys(NEMA).map((c, i) => line(n, sl.map((x) => nema(c, x)), c, { color: COL[i] })), { xaxis: tx("속도 [rpm]"), yaxis: tx("토크 [N·m]") });
    });
  };

  T.tests = function (tab) {
    const meas = runTests();
    tab.section((s) => {
      s.note("기준 전동기(파라미터를 알고 있는 전동기)로 세 가지 시험을 <b>가상으로</b> 해서 측정값을 만들고, 교재 방법으로 등가회로 정수를 다시 구합니다. 측정값을 직접 바꿔 넣어 볼 수도 있습니다.");
      s.row(); s.num("R_ll", "① 단자 사이 직류 저항 [Ω]", 0.01, 20, 0.01, +meas.R_ll.toFixed(3), { all: true });
      s.num("V_nl", "② 무부하: 선간 전압 [V]", 10, 1000, 1, +meas.V_nl.toFixed(1), { all: true }); s.num("I_nl", "② 무부하: 상전류 [A]", 0.1, 100, 0.01, +meas.I_nl.toFixed(3), { all: true }); s.num("P_nl", "② 무부하: 3상 입력 전력 [W]", 0, 10000, 1, +meas.P_nl.toFixed(1), { all: true });
      s.end(); s.row(); s.num("V_bl", "③ 구속: 선간 전압 [V]", 1, 1000, 0.5, +meas.V_bl.toFixed(2), { all: true }); s.num("I_bl", "③ 구속: 상전류 [A]", 0.1, 200, 0.1, +meas.I_bl.toFixed(2), { all: true });
      s.num("P_bl", "③ 구속: 3상 입력 전력 [W]", 1, 50000, 1, +meas.P_bl.toFixed(1), { all: true }); s.slider("split", "Xls : Xlr′ 분배 (Xls 비율, NEMA A·D 0.5, B 0.4, C 0.3)", 0.3, 0.7, 0.05, 0.5);
      s.end(); const tb = s.table();
      s.on((v) => {
        const e = estimate(v, v.split), keys = [["Rs", "Rs [Ω]"], ["Rr", "Rr′ [Ω]"], ["Xls", "Xls [Ω]"], ["Xlr", "Xlr′ [Ω]"], ["Xm", "Xm [Ω]"]];
        table(tb, ["정수", "시험으로 구한 값", "기준 전동기 실제 값", "오차"], keys.map(([k, lab]) => [lab, e[k].toFixed(3), IM[k].toFixed(3), `${((e[k] / IM[k] - 1) * 100 >= 0 ? "+" : "")}${((e[k] / IM[k] - 1) * 100).toFixed(1)} %`]));
      });
    });
  };

  T.speed = function (tab) {
    tab.section((s) => {
      const [c0, c1] = s.cols([1, 1]); s.into(c0); s.radio("m", "방법", ["고정자 전압 제어", "회전자 저항 제어 (권선형)", "주파수 제어 (전압 일정)", "V/f 일정 제어"], "V/f 일정 제어");
      s.into(c1); s.slider("TL", "부하 토크 (동기 속도에서) [N·m]", 0, 80, 5, 40); s.radio("lt", "부하 종류", ["일정 토크", "팬·펌프 (속도 제곱)"], "일정 토크", { horiz: true }); s.slider("bst", "V/f 저속 전압 부스트 [V]", 0, 40, 2, 0, { all: true });
      s.end(); const p = s.plot(380), tb = s.table();
      const sl = M.linspace(1, 0.0005, 400);
      s.on((v) => {
        let cases;
        if (v.m.startsWith("고정자")) cases = [100, 85, 70, 55].map((k) => [`V = ${k}%`, { V: IM.V * k / 100 }, IM.f]);
        else if (v.m.startsWith("회전자")) cases = [0.4, 1, 2, 4].map((k) => [`Rr′ = ${k} Ω`, { Rr: k }, IM.f]);
        else if (v.m.startsWith("주파수")) cases = [20, 30, 40, 50, 60, 70].map((k) => [`f = ${k} Hz`, {}, k]);
        else cases = [10, 20, 30, 40, 50, 60].map((k) => [`f = ${k} Hz, V = ${vfV(k, v.bst).toFixed(0)} V`, { V: vfV(k, v.bst) }, k]);
        const lf = v.lt === "일정 토크" ? () => v.TL : (x) => v.TL * (x / 1800) ** 2, tr = [], rows = [];
        cases.forEach(([lab, kw, f], i) => {
          const Mo = Object.assign({}, IM, kw), R = sl.map((x) => circuit(x, Mo, Mo.V, f));
          tr.push(line(R.map((r) => r.n), R.map((r) => r.T), lab, { color: COL[i] }));
          const ptsS = opPoints(Mo, lf, Mo.V, f, 600).filter((q) => q[1]), ns = 120 * f / IM.P;
          if (ptsS.length) { const nk = ptsS[ptsS.length - 1][0]; tr.push(pts([nk], [lf(nk)], "", { color: COL[i], legend: false })); rows.push([lab, nk.toFixed(0), `${((1 - nk / ns) * 100).toFixed(1)} %`]); }
          else rows.push([lab, "정지 (토크 부족)", "—"]);
        });
        const nn = M.linspace(0, 2250, 200); tr.push(line(nn, nn.map(lf), "부하 토크", { color: "#999", dash: "dash" }));
        draw(p, tr, { xaxis: Object.assign(tx("속도 [rpm]"), { rangemode: "tozero" }), yaxis: Object.assign(tx("토크 [N·m]"), { rangemode: "tozero" }) });
        table(tb, ["조건", "운전 속도 [rpm]", "슬립"], rows);
      });
    });
    tab.section((s) => {
      s.h("V/f 패턴과 저속 전압 부스트");
      const p = s.plot(260); s.note("저주파에서는 고정자 저항 전압 강하 비율이 커 자속이 줄어듦 → 전압을 조금 올려(부스트) 토크를 보완. 위 'V/f 일정 제어' 에서 부스트를 올려 10 Hz 곡선을 비교해 보세요.");
      const fv = M.linspace(0, 80, 200);
      s.on((v) => draw(p, [line(fv, fv.map((f) => vfV(f, 0)), "V/f 일정"), line(fv, fv.map((f) => vfV(f, Math.max(v.bst, 20))), `부스트 ${Math.max(v.bst, 20)} V`, { color: "#d62828" })],
        { xaxis: tx("고정자 주파수 [Hz]"), yaxis: tx("선간 전압 [V]") }));
    });
    tab.section((s) => {
      s.h("일정 V/f + 슬립 주파수 조절 폐루프 속도 제어 (fs* = fm + fr*)");
      s.row(); s.slider("nref", "속도 지령 [rpm]", 200, 1700, 50, 1200, { all: true }); s.slider("TLc", "2 s 에 거는 부하 [N·m]", 0, 80, 5, 40, { all: true }); s.slider("frm", "슬립 주파수 제한 [Hz]", 0.5, 5, 0.5, 3, { all: true });
      s.end(); const p = s.plot(320); s.note("속도가 지령보다 낮으면 슬립 주파수를 키워 토크를 늘리고(제한값까지), 높으면 줄임 → 운전점이 토크 곡선을 갈아타며 이동 (교재 그림 4.45).");
      s.on((v) => {
        const r = vfClosed(v.nref, v.TLc, v.frm, v.bst), lay = sub(1, 3, { titles: ["속도 [rpm]", "주파수 fs, 슬립 주파수 fr [Hz]", "토크 [N·m]"] });
        for (const k of ["xaxis", "xaxis2", "xaxis3"]) Object.assign(lay[k], tx("시간 [s]"));
        draw(p, [line(r.t, r.nref, "지령", { dash: "dash", color: "#999" }), line(r.t, r.n, "속도"), line(r.t, r.fs, "fs", { n: 2, color: "#d62828" }), line(r.t, r.fr.map((x) => x * 10), "fr × 10", { n: 2, color: "#e9c46a" }),
          line(r.t, r.T, "토크", { n: 3, color: "#2a9d8f" })], lay);
      });
    });
    tab.section((s) => {
      s.h("교재 예제: 220 V, 60 Hz, 1750 r/min, 4극 전동기를 V/f 일정으로 운전");
      s.row(); s.slider("f50", "운전 주파수 [Hz]", 10, 60, 5, 50); s.end(); const nt = s.note();
      s.on((v) => { nt.innerHTML = `① 공급 전압 V = 220 × ${v.f50}/60 = <b>${(220 * v.f50 / 60).toFixed(2)} V</b> ② 전부하 슬립 속도 = 1800 − 1750 = 50 r/min (V/f 일정이면 그대로) → 동기 속도 ${120 * v.f50 / 4} r/min − 50 = <b>${120 * v.f50 / 4 - 50} r/min</b> (교재: 50 Hz 에서 183.33 V, 1450 r/min)`; });
    });
    tab.section((s) => {
      s.h("4.1.9 속도 영역: 정격 전류·정격 전압 안에서 낼 수 있는 최대 토크");
      s.row(); s.slider("Ilim", "전류 한계 [A]", 8, 30, 1, 13); s.end(); const p = s.plot(360);
      s.on((v) => {
        const R = regions(v.Ilim), nsb = 1800, mx = M.max(R.sf); let kb = R.sf.findIndex((x) => x >= 0.98 * mx); if (kb < 0) kb = R.n.length - 1;
        const nb = R.n[kb], nend = R.n[R.n.length - 1], lay = sub(1, 2, { titles: ["토크·출력", "전압·주파수·자속·전류"] });
        lay.shapes = [1, 2].flatMap((c) => [vrect(0, nsb, c, "rgba(42,157,143,0.08)"), vrect(nsb, nb, c, "rgba(233,196,106,0.15)"), vrect(nb, nend, c, "rgba(231,111,81,0.10)")]);
        lay.annotations.push(topLabel(nsb / 2, "일정 토크"), topLabel((nsb + nb) / 2, "일정 출력"), topLabel((nb + nend) / 2, "특성 영역"));
        Object.assign(lay.xaxis, tx("속도 [rpm]")); Object.assign(lay.xaxis2, tx("속도 [rpm]"));
        draw(p, [line(R.n, R.T, "최대 토크 [N·m]"), line(R.n, R.P.map((x) => x / 1000), "출력 [kW]", { color: "#d62828" }), line(R.n, R.V.map((x) => x / IM.V * 100), "전압 [% 정격]", { n: 2, color: "#2a9d8f" }),
          line(R.n, R.sf.map((x) => x * 10), "슬립 주파수 ×10 [Hz]", { n: 2, color: "#e9c46a" }), line(R.n, R.f, "인버터 주파수 [Hz]", { n: 2, color: "#7c3aed" }),
          line(R.n, R.V.map((x, i) => (R.f[i] > 0 ? x / R.f[i] / (IM.V / IM.f) * 100 : 0)), "공극 자속 ∝ V/f [% 정격]", { n: 2, dash: "dot", color: "#264653" }),
          line(R.n, R.I.map((x) => x / IM.I_rated * 100), "고정자 전류 [% 정격]", { n: 2, dash: "dash", color: "#e76f51" })], lay);
      });
    });
  };

  T.synchronous = function (tab) {
    tab.section((s) => {
      s.row(); s.slider("Vs", "상전압 Vs [V]", 100, 300, 10, 220, { all: true }); s.slider("Ef", "여자 전압 Ef [V] (계자 전류)", 50, 400, 5, 260, { all: true }); s.slider("d", "토크각 δ [°]", 0, 180, 1, 30, { all: true });
      s.slider("Xd", "동기 리액턴스 Xd [Ω]", 1, 20, 0.5, 6, { all: true }); s.slider("Xq", "q축 리액턴스 Xq [Ω] (= Xd 이면 원통형)", 1, 20, 0.5, 6, { all: true });
      s.end(); const [c0, c1] = s.cols([2, 3]); s.into(c0); s.html("<b>페이저도 (Vs 기준)</b>"); const pph = s.plot(360); s.into(c1); const p = s.plot(380); s.end(); const m = s.metrics(4);
      s.h("동기 전동기의 토크–속도 특성: 속도는 동기 속도로 고정, 부하가 늘면 δ 가 커짐 (최대 토크를 넘으면 탈조)"); const pts_ = s.plot(260);
      s.h("V 곡선: 부하 일정에서 여자(계자 전류)에 따른 전기자 전류"); const pv = s.plot(330);
      s.html('<div class="info">기동: 정지 상태에서 60 Hz 를 바로 걸면 평균 토크가 0 이라 기동하지 못합니다. 댐퍼 권선으로 유도 전동기처럼 기동하거나, 인버터로 낮은 주파수부터 올립니다. PMSM 시뮬레이터의 \'계통 직결\' 탭에서 동기 운전·탈조를 볼 수 있습니다.</div>');
      const ws = 2 * Math.PI * 60 / 2, dg = M.linspace(0, 180, 181);
      s.on((v) => {
        const r = syncPhasor(v.Vs, v.Ef, M.rad(v.d), v.Xd, v.Xq), sc = v.Vs / Math.max(r.I.abs(), 1e-9) * 0.6;
        const ph = phasorFig([[new C(v.Vs), new C(0), "Vs", "#111"], [r.Ef, new C(0), "Ef", "#2a9d8f"], [new C(v.Vs), r.Ef, "jX·I", "#e9c46a"], [r.I.scale(sc), new C(0), "Ia (배율)", "#d62828"]]);
        draw(pph, ph.tr, ph.lay);
        const TT = dg.map((x) => syncTorque(M.rad(x), v.Vs, v.Ef, v.Xd, v.Xq, ws)), tot = TT.map((q) => q[0] + q[1]);
        let km = 0; tot.forEach((x, i) => { if (x > tot[km]) km = i; });
        const [tf, trr] = syncTorque(M.rad(v.d), v.Vs, v.Ef, v.Xd, v.Xq, ws), Tnow = tf + trr;
        const tr = [line(dg, TT.map((q) => q[0]), "여자 토크 Tf", { dash: "dot" })];
        if (Math.abs(v.Xd - v.Xq) > 1e-9) tr.push(line(dg, TT.map((q) => q[1]), "릴럭턴스 토크 Tr", { dash: "dot", color: "#e9c46a" }));
        tr.push(line(dg, tot, "전체 토크", { width: 3, color: "#2a9d8f" }), pts([v.d], [Tnow], "현재"));
        draw(p, tr, { shapes: [vrect(0, dg[km], 1)], annotations: [topLabel(dg[km] / 2, "안정 운전 범위")], xaxis: tx("토크각 δ [°]"), yaxis: tx("토크 [N·m] (4극, 60 Hz)") });
        const lag = r.Q > 0;
        metric(m[0], "전기자 전류", `${r.I.abs().toFixed(1)} A`); metric(m[1], "역률", `${Math.abs(r.pf).toFixed(3)} ${lag ? "지상" : "진상"}`, lag ? "부족여자" : "과여자");
        metric(m[2], "입력 전력 (3상)", `${(r.P / 1000).toFixed(2)} kW`); metric(m[3], "토크", `${Tnow.toFixed(1)} N·m`, `최대 ${tot[km].toFixed(1)} N·m @ ${dg[km]}°`);
        draw(pts_, [line([1800, 1800], [0, tot[km]], "동기 전동기: 동기 속도에서만 토크", { width: 5 }), pts([1800], [Tnow], "현재 토크 (토크각 δ 로 결정)")],
          { xaxis: Object.assign(tx("속도 [rpm]"), { range: [0, 2200] }), yaxis: tx("토크 [N·m]"), legend: { y: -0.3 }, margin: { b: 80 } });
        const Efr = M.linspace(60, 450, 200);
        draw(pv, [0, 5, 10, 15].map((Pk, i) => line(Efr, Efr.map((E) => { const sd = Pk * 1000 * v.Xd / (3 * v.Vs * E); return Math.abs(sd) <= 1 ? syncPhasor(v.Vs, E, Math.asin(sd), v.Xd).I.abs() : NaN; }), `부하 ${Pk} kW`, { color: COL[i] })),
          { shapes: [vline(v.Ef, 1, { color: "#d62828" })], xaxis: tx("여자 전압 Ef [V] (∝ 계자 전류)"), yaxis: Object.assign(tx("전기자 전류 [A]"), { rangemode: "tozero" }) });
      });
    });
  };

  // ================================================================ 4장 슬라이드 그림 보강
  const extend = (name, before, after) => { const f = T[name]; T[name] = function (tab) { if (before) before(tab); f(tab); if (after) after(tab); }; };
  const playBtn = (s, slider, step, max) => {
    const btn = el("button", { text: "▶ 재생", style: "padding:6px 14px;border:1px solid #d9534f;color:#d9534f;background:#fff;border-radius:8px;cursor:pointer;align-self:flex-end;margin-bottom:6px" }, s.cur);
    let playing = false, last = 0;
    const tick = (now) => { if (!playing) return; if (now - last > 30) { last = now; slider.value = ((+slider.value + step) % (max + step)); slider.dispatchEvent(new Event("input")); } requestAnimationFrame(tick); };
    btn.onclick = () => { playing = !playing; btn.textContent = playing ? "⏸ 멈춤" : "▶ 재생"; if (playing) requestAnimationFrame(tick); };
    return btn;
  };
  const curCol = (i, mx) => { const a = Math.min(Math.abs(i) / (mx || 1), 1); return i >= 0 ? `rgba(214,40,40,${0.15 + 0.85 * a})` : `rgba(29,78,216,${0.15 + 0.85 * a})`; };

  // ---------------------------------------------------------------- 농형 · 권선형 연결 구조 (전개도)
  function cageLadderSVG(P, alpha, N = 24) {
    const W = 900, H = 300, o = svg.start(W, H), x0 = 50, x1 = 850, yT = 70, yB = 230, dx = (x1 - x0) / N;
    const xs = M.range(N, (j) => x0 + dx * (j + 0.5)), ib = M.range(N, (j) => Math.cos(P / 2 * 2 * Math.PI * j / N - alpha));
    const S = []; let acc = 0; for (let j = 0; j < N; j++) { acc += ib[j]; S.push(acc); } const mS = M.mean(S), ring = S.map((x) => x - mS), mr = Math.max(M.max(ring.map(Math.abs)), 1e-9);
    svg.text(o, W / 2, 16, "농형 회전자 펼친 그림: 막대(세로) 양 끝이 단락환(가로)에 모두 붙어 있음 — 왼쪽 끝과 오른쪽 끝은 실제로 이어진 원통", 12, "#333", "middle", "bold");
    // 단락환
    for (let j = 0; j < N; j++) {
      const xa = xs[j], xb = j < N - 1 ? xs[j + 1] : x1 + 10, w = 2 + 9 * Math.abs(ring[j]) / mr, col = "#92400e";
      svg.line(o, xa, yT, xb, yT, col, w); svg.line(o, xa, yB, xb, yB, col, w);
      if (Math.abs(ring[j]) / mr > 0.25 && j < N - 1) {
        const xm = (xa + xb) / 2, d = ring[j] > 0 ? 1 : -1;
        svg.arrow(o, xm - 7 * d, yT - 14, xm + 7 * d, yT - 14, "#92400e", 1.6); svg.arrow(o, xm + 7 * d, yB + 14, xm - 7 * d, yB + 14, "#92400e", 1.6);
      }
    }
    svg.line(o, x0 - 10, yT, xs[0], yT, "#92400e", 2); svg.line(o, x0 - 10, yB, xs[0], yB, "#92400e", 2);
    svg.text(o, x0 - 14, yT, "단락환", 11, "#92400e", "end", "bold"); svg.text(o, x0 - 14, yB, "단락환", 11, "#92400e", "end", "bold");
    // 막대
    xs.forEach((x, j) => {
      svg.line(o, x, yT, x, yB, curCol(ib[j], 1), 7);
      if (Math.abs(ib[j]) > 0.2) { const L = 30 * Math.abs(ib[j]), yc = (yT + yB) / 2; if (ib[j] > 0) svg.arrow(o, x + 12, yc + L / 2, x + 12, yc - L / 2, "#d62828", 1.8); else svg.arrow(o, x + 12, yc - L / 2, x + 12, yc + L / 2, "#1d4ed8", 1.8); }
    });
    svg.text(o, W / 2, 268, `막대 ${N}개가 각자 하나의 '상' — 전류 분포가 고정자 자계를 따라 저절로 ${P}극 모양이 됨 (빨강 ↑, 파랑 ↓, 굵기·진하기 = 크기)`, 11, "#333");
    svg.text(o, W / 2, 288, "위로 흐른 막대 전류는 단락환을 따라 옆으로 가서 아래로 흐르는 막대로 돌아옴 → 회로가 회전자 안에서 닫힘 (밖으로 나오는 단자 없음)", 11, "#555");
    return svg.done(o);
  }
  function woundDevSVG(alpha, Pst) {
    const W = 900, H = 330, o = svg.start(W, H), xs = M.range(12, (k) => 70 + 56 * k), yT = 80, yB = 190;
    const belt = ["a", "a", "c′", "c′", "b", "b", "a′", "a′", "c", "c", "b′", "b′"], ph = (b) => "abc".indexOf(b[0]), sg = (b) => (b.length > 1 ? -1 : 1);
    const ir = [0, 1, 2].map((k) => Math.cos(alpha - 2 * Math.PI * k / 3));
    svg.text(o, W / 2, 16, "권선형 회전자 펼친 그림 (2극, 12슬롯, 상마다 코일 2개 직렬) — 권선 끝을 꺼내 Y 결선 + 슬립링", 12, "#333", "middle", "bold");
    svg.text(o, 20, 318, "선 색 = 상 (빨강 a, 초록 b, 파랑 c), 검은 화살표 = 전류 방향·크기, ′ = 코일의 돌아오는 쪽", 11, "#555", "start");
    const coils = { a: [[0, 6], [1, 7]], b: [[4, 10], [5, 11]], c: [[2, 8], [3, 9]] };
    ["a", "b", "c"].forEach((q, k) => {
      const col = COLP[q], lvl = yT - 14 - 13 * k;
      for (const [s1, s2] of coils[q]) svg.poly(o, [[xs[s1], yT], [xs[s1], lvl], [xs[s2], lvl], [xs[s2], yT]], col, 1.6);
      const [c1, c2] = coils[q], yl = yB + 14 + 9 * k;           // 코일 1 끝 → 코일 2 시작
      svg.poly(o, [[xs[c1[1]], yB], [xs[c1[1]], yl], [xs[c2[0]], yl], [xs[c2[0]], yB]], col, 1.6);
      const ys = yB + 48 + 14 * k; svg.poly(o, [[xs[c1[0]], yB], [xs[c1[0]], ys], [760 + 26 * k, ys], [760 + 26 * k, 128]], col, 1.6);   // 시작 → 슬립링
      svg.poly(o, [[xs[c2[1]], yB], [xs[c2[1]], 300], [xs[c2[1]] + 1, 300]], col, 1.6);                                                // 끝 → 중성점
    });
    svg.line(o, Math.min(...[7, 11, 9].map((k) => xs[k])) - 4, 300, Math.max(...[7, 11, 9].map((k) => xs[k])) + 4, 300, "#111", 3);
    svg.text(o, xs[9] + 120, 300, "← Y 결선 중성점 (회전자 안에서 묶음)", 11, "#111", "start", "bold");
    xs.forEach((x, k) => {
      const b = belt[k], i = sg(b) * ir[ph(b)];
      svg.line(o, x, yT, x, yB, COLP[b[0]], 6);
      svg.text(o, x - 13, (yT + yB) / 2, b, 13, COLP[b[0]], "end", "bold");
      if (Math.abs(i) > 0.2) { const L = 30 * Math.abs(i), yc = (yT + yB) / 2; if (i > 0) svg.arrow(o, x + 11, yc + L / 2, x + 11, yc - L / 2, "#111", 1.8); else svg.arrow(o, x + 11, yc - L / 2, x + 11, yc + L / 2, "#111", 1.8); }
    });
    ["a", "b", "c"].forEach((q, k) => { const x = 760 + 26 * k; o.push(`<ellipse cx="${x}" cy="112" rx="8" ry="18" fill="#fde68a" stroke="#92400e" stroke-width="1.5"/>`); svg.rect(o, x - 5, 80, 10, 12, "#475569", "#111", 1, 1); svg.line(o, x, 80, x, 50 - 0 * k, "#333", 1.3); });
    svg.line(o, 760, 50, 812, 50, "#333", 1.3); svg.text(o, 786, 40, "브러시 → 외부 저항", 11, "#7c3aed", "middle", "bold"); svg.text(o, 786, 145, "슬립링", 11, "#92400e", "middle", "bold");
    if (Pst !== 2) svg.text(o, W / 2, 48, `⚠ 고정자를 ${Pst}극으로 바꾸면 2극으로 감은 회전자 권선은 맞지 않음 → 권선형은 고정자와 같은 극수로 감아야 함`, 12, "#d62828", "middle", "bold");
    return svg.done(o);
  }
  extend("wiring", null, (tab) => {
    tab.section((s) => {
      s.h("권선형과 농형의 연결 구조 차이 (회전자를 펼쳐서 본 그림)");
      s.row(); s.select("Pc", "고정자 극수 P", [2, 4], 2); const ts = s.slider("tc", "시각 (회전자 전류 전기각) [°]", 0, 360, 3, 0); playBtn(s, ts, 6, 360); s.end();
      const a = s.svg(300), b = s.svg(330), tb = s.table();
      s.on((v) => {
        const al = M.rad(v.tc); a.innerHTML = cageLadderSVG(+v.Pc, al); b.innerHTML = woundDevSVG(al, +v.Pc);
        table(tb, ["", "권선형 (Wound-Rotor)", "농형 (Squirrel-Cage)"], [
          ["회전자 도체", "절연 전선을 여러 번 감은 3상 분포권 (상마다 여러 턴)", "구리·알루미늄 막대 (막대 하나 = 1턴), 절연 없음"],
          ["상과 극수", "3상, 고정자와 같은 극수로 감아야 함", "막대 수만큼의 상 — 극수는 고정자를 저절로 따라감 (위 P 를 바꿔 보세요)"],
          ["회로를 닫는 곳", "회전자 안에서 Y 결선 → 세 끝을 슬립링·브러시로 꺼내 <b>밖에서</b> 외부 저항 또는 단락", "막대 양 끝을 단락환으로 <b>안에서</b> 바로 단락"],
          ["외부 회로 연결", "가능: 외부 저항으로 기동 전류↓·기동 토크↑, 속도 제어, 슬립 전력 회수", "불가: 회전자 저항은 설계 때 고정 (심구형·2중 농형으로 보완)"],
          ["등가회로", "Rr′ → Rr′ + Rext′ (외부 저항이 회전자 저항에 직렬로 더해짐)", "Rr′ 고정 (Rext = 0 인 권선형과 같음)"],
          ["구조·정비", "복잡·고가, 브러시·슬립링 마모 → 정비 필요", "간단·튼튼·저가, 정비 거의 없음 (유도 전동기의 약 95 %)"],
        ]);
      });
    });
  });

  // ---------------------------------------------------------------- 4.1.1 구조 (슬라이드 5, 6, 7)
  const PARTS = { "고정자 철심": "얇은 규소 강판을 쌓은 원통, 안쪽 슬롯에 3상 권선", "고정자 권선": "3상 분포권, 끝부분(코일 엔드)이 철심 밖으로 나옴", "회전자": "농형 막대 또는 권선형 권선이 들어 있는 철심", "축": "회전자를 지지하고 부하로 토크 전달", "베어링": "축을 프레임(엔드 브래킷)에 지지", "프레임": "고정자를 고정, 바깥 냉각 핀으로 열 방출", "냉각 팬": "축에 달려 같이 돌며 바람을 불어 냉각", "단자함": "3상 전원 연결, Y·Δ 결선을 바꾸는 곳", "공극": "고정자와 회전자 사이 좁은 틈 (일정한 폭)" };
  function cutawaySVG(sel) {
    const o = svg.start(760, 330), hi = (k, c) => (sel === k ? "#fde047" : c), cy = 170;
    svg.rect(o, 120, 60, 470, 220, hi("프레임", "#e5e7eb"), "#64748b", 2, 10);
    for (let k = 0; k < 9; k++) svg.line(o, 150 + 50 * k, 52, 150 + 50 * k, 60, "#94a3b8", 4);
    svg.rect(o, 255, 30, 90, 30, hi("단자함", "#cbd5e1"), "#475569", 1.5, 4);
    svg.rect(o, 200, 72, 300, 50, hi("고정자 철심", "#9ca3af"), "#4b5563", 1.5, 2); svg.rect(o, 200, 218, 300, 50, hi("고정자 철심", "#9ca3af"), "#4b5563", 1.5, 2);
    for (let k = 0; k < 15; k++) { svg.line(o, 205 + 20 * k, 72, 205 + 20 * k, 122, "#6b7280", 0.6); svg.line(o, 205 + 20 * k, 218, 205 + 20 * k, 268, "#6b7280", 0.6); }
    [[170, 80], [500, 80], [170, 226], [500, 226]].forEach(([x, y]) => svg.rect(o, x, y, 30, 36, hi("고정자 권선", "#ea580c"), "#9a3412", 1.5, 12));
    svg.rect(o, 205, 128, 290, 84, hi("회전자", "#cbd5e1"), "#475569", 1.5, 3);
    for (let k = 0; k < 12; k++) svg.line(o, 215 + 24 * k, 130, 225 + 24 * k, 210, "#b45309", 2);
    svg.rect(o, 200, 122, 300, 6, hi("공극", "#fff"), "none", 0, 0); svg.rect(o, 200, 212, 300, 6, hi("공극", "#fff"), "none", 0, 0);
    svg.rect(o, 40, cy - 9, 640, 18, hi("축", "#94a3b8"), "#475569", 1.5, 3);
    [[140, cy], [560, cy]].forEach(([x]) => svg.rect(o, x - 12, cy - 22, 24, 44, hi("베어링", "#64748b"), "#111", 1.5, 4));
    for (let k = -2; k <= 2; k++) svg.line(o, 625, cy + 14 * k, 655, cy + 14 * k + 6, hi("냉각 팬", "#16a34a"), 4);
    const lab = [["프레임", 600, 70, 700, 40], ["단자함", 300, 30, 300, 12], ["고정자 철심", 350, 95, 460, 20], ["고정자 권선", 185, 90, 90, 40], ["회전자", 350, 190, 350, 300], ["공극", 480, 215, 650, 300], ["축", 60, cy, 40, 120], ["베어링", 140, cy + 22, 120, 310], ["냉각 팬", 640, cy + 30, 720, 250]];
    for (const [k, x, y, lx, ly] of lab) { svg.line(o, x, y, lx, ly, sel === k ? "#d97706" : "#94a3b8", 1); svg.text(o, lx, ly + (ly > y ? 10 : -8), k, 12, sel === k ? "#b45309" : "#333", "middle", sel === k ? "bold" : "normal"); }
    return svg.done(o);
  }
  function eddySVG(n) {
    const o = svg.start(640, 240), box = (x, nn, title) => {
      svg.text(o, x + 110, 18, title, 12, "#333", "middle", "bold");
      const h = 170 / nn;
      for (let k = 0; k < nn; k++) {
        svg.rect(o, x, 35 + k * h, 220, h - (nn > 1 ? 3 : 0), "#e5e7eb", "#64748b", 1, 1);
        const ry = Math.max((h - 6) / 2 - 3, 1.5); o.push(`<ellipse cx="${x + 110}" cy="${35 + k * h + (h - 3) / 2}" rx="90" ry="${ry}" fill="none" stroke="#d62828" stroke-width="${nn > 1 ? 1.2 : 2.5}" stroke-dasharray="5 3"/>`);
      }
      for (let k = 0; k < 4; k++) { const xx = x + 35 + 50 * k; svg.circle(o, xx, 225, 6, "#fff", "#1d4ed8", 1.5); svg.circle(o, xx, 225, 1.8, "#1d4ed8", "#1d4ed8", 1); }
    };
    box(20, 1, "통짜 철심: 와전류가 크게 한 바퀴"); box(390, n, `성층 철심 (${n}장, 사이 절연): 작은 고리로 쪼개짐`);
    svg.text(o, 320, 236, "● 시변 자속 (종이에서 나오는 방향)", 10, "#1d4ed8");
    return svg.done(o);
  }
  function slotSVG(q, sel) {
    const o = svg.start(340, 340), cx0 = 170, cy0 = 170, Ns = 6 * q, order = ["a", "c′", "b", "a′", "c", "b′"];
    svg.circle(o, cx0, cy0, 160, "#eef1f6", "#94a3b8", 1.5); svg.circle(o, cx0, cy0, 112, "#fff", "#94a3b8", 1.5); svg.circle(o, cx0, cy0, 96, "#f1f5f9", "#64748b", 1);
    for (let k = 0; k < Ns; k++) {
      const a = Math.PI / 2 - 2 * Math.PI * (k + 0.5) / Ns + Math.PI / 6, b = order[Math.floor(k / q)], c = COLP[b[0]], x = cx0 + 128 * Math.cos(a), y = cy0 - 128 * Math.sin(a);
      const on = sel === "3상 모두" || sel[0] === b[0];
      o.push(`<circle cx="${x}" cy="${y}" r="${Math.min(10, 300 / Ns)}" fill="${on ? c : "#e5e7eb"}" fill-opacity="${on ? 0.8 : 1}" stroke="#475569" stroke-width="1"/>`);
      if (on) { if (b.length > 1) { const d = 3.5; svg.line(o, x - d, y - d, x + d, y + d, "#fff", 1.6); svg.line(o, x - d, y + d, x + d, y - d, "#fff", 1.6); } else svg.circle(o, x, y, 2.2, "#fff", "#fff", 1); }
    }
    svg.text(o, cx0, cy0 - 14, `슬롯 ${Ns}개`, 12, "#333", "middle", "bold"); svg.text(o, cx0, cy0 + 4, `매극 매상 q = ${q}`, 11, "#555");
    svg.text(o, cx0, cy0 + 24, "빨강 a · 초록 b · 파랑 c", 10, "#555");
    return svg.done(o);
  }
  extend("structure", (tab) => {
    tab.section((s) => {
      s.h("유도 전동기의 구조 (단면) — 부품을 골라 위치를 확인");
      const [c0, c1] = s.cols([3, 1]); s.into(c0); const g = s.svg(330); s.into(c1); s.radio("part", "부품", Object.keys(PARTS), "고정자 철심"); const nt = s.note();
      s.on((v) => { g.innerHTML = cutawaySVG(v.part); nt.innerHTML = `<b>${v.part}</b>: ${PARTS[v.part]}`; });
    });
  }, (tab) => {
    tab.section((s) => {
      s.h("와전류 손실 줄이기: 얇은 강판을 절연해 쌓기 (성층 철심)");
      s.row(); s.slider("nsh", "강판 장 수 (같은 전체 두께)", 1, 10, 1, 5); s.end(); const g = s.svg(240), m = s.metrics(2);
      s.on((v) => { g.innerHTML = eddySVG(v.nsh); metric(m[0], "강판 두께", `1/${v.nsh} 배`); metric(m[1], "와전류 손실 (∝ 두께²)", `${(100 / v.nsh ** 2).toFixed(1)} %`, "통짜 철심 = 100 %"); });
    });
    tab.section((s) => {
      s.h("고정자 슬롯에 3상 권선 배치 (분포권, 2극) — 120° 간격으로 a·b·c 상 띠가 반복");
      const [c0, c1] = s.cols([1, 2]); s.into(c0); s.options("q2", "매극 매상 슬롯 수 q", [1, 2, 3, 4], 2); s.radio("ph2", "보기", ["3상 모두", "a상만", "b상만", "c상만"], "3상 모두");
      s.note("● 나오는 전류, × 들어가는 전류. a 와 a′ 는 같은 코일의 가는 쪽·오는 쪽 (180° 떨어짐). 고압은 Y 결선, 저압은 Δ 결선을 주로 씀."); s.into(c1); const g = s.svg(340);
      s.on((v) => { g.innerHTML = slotSVG(v.q2, v.ph2); });
    });
  });

  // ---------------------------------------------------------------- 4.1.2 시각별 자극 위치 (슬라이드 11)
  function poleSVG(P, wt) {
    const o = svg.start(200, 200), cx0 = 100, cy0 = 100, n = 72, pp = P / 2;
    svg.circle(o, cx0, cy0, 92, "#eef1f6", "#94a3b8", 1);
    for (let k = 0; k < n; k++) {
      const a0 = 2 * Math.PI * k / n, a1 = 2 * Math.PI * (k + 1) / n, F = Math.cos(pp * (a0 + a1) / 2 - wt);
      const col = F >= 0 ? `rgba(214,40,40,${Math.abs(F)})` : `rgba(29,78,216,${Math.abs(F)})`, r0 = 66, r1 = 80, p = (r, a) => `${cx0 + r * Math.cos(a)},${cy0 - r * Math.sin(a)}`;
      o.push(`<polygon points="${p(r0, a0)} ${p(r1, a0)} ${p(r1, a1)} ${p(r0, a1)}" fill="${col}" stroke="none"/>`);
    }
    svg.circle(o, cx0, cy0, 60, "#fff", "#64748b", 1);
    for (let k = 0; k < P; k++) { const a = (wt + Math.PI * k) / pp, x = cx0 + 45 * Math.cos(a), y = cy0 - 45 * Math.sin(a); svg.text(o, x, y, k % 2 ? "S" : "N", 16, k % 2 ? "#1d4ed8" : "#d62828", "middle", "bold"); }
    const a = wt / pp; svg.arrow(o, cx0, cy0, cx0 + 34 * Math.cos(a), cy0 - 34 * Math.sin(a), "#111", 2.4);
    return svg.done(o);
  }
  extend("rotating", null, (tab) => {
    tab.section((s) => {
      s.h("시각 t0 → t3 의 자극 위치: 전원 1주기에 2극은 한 바퀴, 4극은 반 바퀴 (빨강 N, 파랑 S)");
      s.row(); s.select("Ps", "극수", [2, 4, 6], 2); s.end(); const [a, b, c, d] = s.cols([1, 1, 1, 1]).map((col) => { s.into(col); const h = s.html(""); const g = s.svg(200); return [h, g]; });
      s.end(); const nt = s.note();
      s.on((v) => { [a, b, c, d].forEach(([h, g], k) => { h.innerHTML = `<b>t${k}: ωt = ${90 * k}°</b>`; g.innerHTML = poleSVG(+v.Ps, M.rad(90 * k)); });
        nt.innerHTML = `ωt 가 90° 갈 때 자극은 기계각 ${(180 / v.Ps).toFixed(1)}° 돎 → 기계각 θm = (2/P)·전기각, 동기 속도 ${(120 * 60 / v.Ps).toFixed(0)} rpm (60 Hz)`; });
    });
  });

  // ---------------------------------------------------------------- 4.1.3 등가회로: 철손 저항·여자 전류 (슬라이드 14), 전력 흐름 (21, 27)
  function circuitRc(s, Rc) {
    const Vph = IM.V / Math.sqrt(3), Zs = new C(IM.Rs, IM.Xls), Zr = new C(IM.Rr / s, IM.Xlr), Zm = Rc > 0 ? new C(Rc).mul(new C(0, IM.Xm)).div(new C(Rc, IM.Xm)) : new C(0, IM.Xm);
    const Zp = Zm.mul(Zr).div(Zm.add(Zr)), I1 = new C(Vph).div(Zs.add(Zp)), E1 = I1.mul(Zp), I2 = E1.div(Zr), Ic = Rc > 0 ? E1.scale(1 / Rc) : new C(0), Im = E1.div(new C(0, IM.Xm));
    const Pin = 3 * Vph * I1.re, Pcu1 = 3 * I1.abs() ** 2 * IM.Rs, Pcore = Rc > 0 ? 3 * E1.abs() ** 2 / Rc : 0, Pag = 3 * I2.abs() ** 2 * IM.Rr / s, Pcu2 = s * Pag, Pm = (1 - s) * Pag;
    return { I1, I2, E1, Ic, Im, Iphi: Ic.add(Im), Pin, Pcu1, Pcore, Pag, Pcu2, Pm };
  }
  function statorEqSVG(r, Rc) {
    const o = svg.start(560, 210), yT = 50, yB = 180, f = (z) => `${z.abs().toFixed(2)} A`;
    svg.circle(o, 25, yT, 4); svg.circle(o, 25, yB, 4); svg.text(o, 18, (yT + yB) / 2, "Vs", 13, "#222", "end");
    svg.line(o, 29, yT, 50, yT); svg.resistor(o, 50, yT, 120, yT); svg.inductor(o, 120, yT, 200, yT); svg.line(o, 200, yT, 470, yT); svg.line(o, 29, yB, 470, yB);
    svg.text(o, 85, yT - 20, "Rs", 12); svg.text(o, 160, yT - 20, "jXls", 12);
    svg.line(o, 250, yT, 250, 75); svg.line(o, 230, 75, 330, 75); svg.line(o, 230, 155, 330, 155); svg.line(o, 250, 155, 250, yB);
    svg.resistor(o, 230, 75, 230, 155, Rc > 0 ? "#333" : "#cbd5e1"); svg.inductor(o, 330, 75, 330, 155);
    svg.text(o, 222, 115, Rc > 0 ? `Rc ${Rc} Ω` : "Rc = ∞", 11, "#333", "end"); svg.text(o, 342, 115, "jXm", 11, "#333", "start");
    svg.arrow(o, 252, yT + 2, 252, 72, "#7c3aed"); svg.text(o, 258, 64, `Iφ ${f(r.Iphi)}`, 11, "#7c3aed", "start");
    svg.text(o, 205, 140, `Ic ${f(r.Ic)}`, 10, "#e76f51", "end"); svg.text(o, 352, 140, `Im ${f(r.Im)}`, 10, "#2a9d8f", "start");
    svg.arrow(o, 60, yT - 30, 110, yT - 30); svg.text(o, 85, yT - 42, `Is ${f(r.I1)}`, 11, "#d62828");
    svg.arrow(o, 380, yT - 12, 440, yT - 12); svg.text(o, 410, yT - 26, `Ir′ ${f(r.I2)}`, 11, "#d62828");
    svg.arrow(o, 470, yB - 20, 470, yT + 20, "#2a9d8f"); svg.text(o, 480, (yT + yB) / 2, "es", 13, "#2a9d8f", "start", "bold");
    svg.text(o, 520, (yT + yB) / 2 + 18, "→ 회전자", 11, "#555");
    return svg.done(o);
  }
  extend("equivalent", null, (tab) => {
    tab.section((s) => {
      s.h("철손 저항 Rc 와 여자 전류: Iφ = Ic (철손분) + Im (자화 전류) — 위 회전 속도 슬라이더와 연동");
      s.row(); s.slider("Rc", "철손 저항 Rc [Ω] (0 = 철손 무시)", 0, 1000, 10, 400, { all: true }); s.end();
      const [c0, c1] = s.cols([3, 2]); s.into(c0); const g = s.svg(210); s.into(c1); s.html("<b>페이저 (E 기준, 여자 전류 확대)</b>"); const pp = s.plot(260);
      s.on((v) => {
        const sl = Math.max(1 - v.nr / 100, 1e-4), r = circuitRc(sl, v.Rc); g.innerHTML = statorEqSVG(r, v.Rc);
        const rot = new C(1).div(C.polar(1, r.E1.arg())), E = r.E1.mul(rot), k = 0.6 * E.abs() / Math.max(r.I1.abs(), 1e-9), kk = k * 3;
        const ph = phasorFig([[E, new C(0), "E", "#111"], [r.I1.mul(rot).scale(k), new C(0), "Is", "#d62828"], [r.I2.mul(rot).scale(k), new C(0), "Ir′", "#e76f51"],
          [r.Iphi.mul(rot).scale(kk), new C(0), "Iφ ×3", "#7c3aed", [34, 4]], [r.Im.mul(rot).scale(kk), new C(0), "Im ×3", "#2a9d8f", [-32, 4]], [r.Ic.mul(rot).scale(kk).add(r.Im.mul(rot).scale(kk)), r.Im.mul(rot).scale(kk), "Ic ×3", "#d97706", [30, -14]]]);
        draw(pp, ph.tr, ph.lay);
      });
    });
    tab.section((s) => {
      s.h("전력의 흐름 (입력 → 손실 → 축 출력)");
      s.row(); s.slider("Pfw", "기계손 (마찰·풍손) [W]", 0, 500, 10, 120, { all: true }); s.end(); const p = s.plot(320), tb = s.table();
      s.on((v) => {
        const sl = Math.max(1 - v.nr / 100, 1e-4), r = circuitRc(sl, v.Rc), Pfw = v.Pfw * (1 - sl) ** 2, Pst = 0.005 * Math.max(r.Pin, 0), Pout = r.Pm - Pfw - Pst;
        const kw = (x) => Math.max(x, 0) / 1000;
        draw(p, [{ type: "sankey", arrangement: "fixed", valueformat: ".2f", valuesuffix: " kW",
          node: { label: ["입력 전력 Pin", "고정자 동손 Ps", "철손 Pc", "공극 전력 Pag", "회전자 동손 Pr = s·Pag", "기계적 출력 Pm", "기계손", "표유 부하손", "축 출력 Pout"],
            color: ["#264653", "#e76f51", "#e9c46a", "#2a9d8f", "#e76f51", "#457b9d", "#94a3b8", "#94a3b8", "#16a34a"], pad: 18, thickness: 16,
            x: [0.01, 0.3, 0.3, 0.35, 0.65, 0.65, 0.98, 0.98, 0.98], y: [0.5, 0.05, 0.2, 0.6, 0.1, 0.65, 0.3, 0.42, 0.75] },
          link: { source: [0, 0, 0, 3, 3, 5, 5, 5], target: [1, 2, 3, 4, 5, 6, 7, 8], value: [r.Pcu1, r.Pcore, r.Pag, r.Pcu2, r.Pm, Pfw, Pst, Pout].map(kw),
            color: ["rgba(231,111,81,.35)", "rgba(233,196,106,.45)", "rgba(42,157,143,.35)", "rgba(231,111,81,.35)", "rgba(69,123,157,.35)", "rgba(148,163,184,.4)", "rgba(148,163,184,.4)", "rgba(22,163,74,.35)"] } }],
          { margin: { l: 10, r: 10, t: 10, b: 10 }, showlegend: false, hovermode: false });
        const loss = r.Pcu1 + r.Pcore + r.Pcu2 + Pfw + Pst, pct = (x) => loss > 0 ? `${(x / loss * 100).toFixed(1)} %` : "—";
        table(tb, ["손실 (표 4.1)", "현재 값", "전체 손실 중 비율", "교재의 일반적 비율"], [
          ["고정자 저항 손실 (Is²Rs)", `${r.Pcu1.toFixed(0)} W`, pct(r.Pcu1), "25 ~ 40 %"], ["회전자 저항 손실 (Ir²Rr)", `${r.Pcu2.toFixed(0)} W`, pct(r.Pcu2), "15 ~ 25 %"],
          ["철 손실 (히스테리시스 + 와전류)", `${r.Pcore.toFixed(0)} W`, pct(r.Pcore), "15 ~ 25 %"], ["기계적 손실 (마찰 + 풍손)", `${Pfw.toFixed(0)} W`, pct(Pfw), "5 ~ 15 %"],
          ["표유 부하 손실 (입력의 0.5 % 가정)", `${Pst.toFixed(0)} W`, pct(Pst), "10 ~ 20 %"], ["<b>효율 Pout / Pin</b>", `<b>${r.Pin > 0 ? (Pout / r.Pin * 100).toFixed(1) : "—"} %</b>`, "", "이상 효율 1 − s = " + ((1 - sl) * 100).toFixed(1) + " %"]]);
      });
    });
  });

  // ---------------------------------------------------------------- 명판 (슬라이드 28)
  function nameplateSVG(v) {
    const o = svg.start(560, 230), Pm = v.hp * 746, Ir = Pm / (Math.sqrt(3) * v.VL * v.pf * 0.9);
    svg.rect(o, 10, 10, 540, 210, "#e2e8f0", "#475569", 2, 8); svg.text(o, 280, 32, "3상 유도 전동기 (THREE PHASE INDUCTION MOTOR)", 14, "#111", "middle", "bold");
    const cells = [["출력", `${v.hp} HP (${(Pm / 1000).toFixed(2)} kW)`], ["극수", "4 P"], ["전압", `${v.VL} V`], ["전류", `${Ir.toFixed(1)} A`], ["주파수", "60 Hz"], ["회전수", `${v.nrt} r/min`],
      ["효율", "90 %"], ["역률", `${(v.pf * 100).toFixed(0)} %`], ["정격", "연속 (CONT)"], ["절연", "F 종 (155 °C)"], ["기동 계급", "KVA code H"], ["보호 방식", "IP 44"]];
    cells.forEach(([k, val], i) => { const x = 20 + (i % 3) * 178, y = 50 + Math.floor(i / 3) * 40; svg.rect(o, x, y, 170, 34, "#fff", "#94a3b8", 1, 3); svg.text(o, x + 8, y + 17, k, 11, "#555", "start"); svg.text(o, x + 162, y + 17, val, 12, "#111", "end", "bold"); });
    return svg.done(o);
  }
  extend("characteristics", null, (tab) => {
    tab.section((s) => {
      s.h("유도 전동기 명판 (위 예제 1 입력값으로 채움): 정격 = 연속으로 낼 수 있는 출력·전압·전류·회전수");
      const g = s.svg(230); s.note("전류는 Pm/(√3·V·역률·효율) 로 계산. 기동 계급(코드 문자)은 기동 시 1 HP 당 kVA, 보호 방식 IP 뒤 두 자리는 먼지·물에 대한 보호 등급.");
      s.on((v) => { g.innerHTML = nameplateSVG(v); });
    });
  });

  // ---------------------------------------------------------------- 4.1.6 슬롯 모양과 전류 분포 (슬라이드 32, 33)
  function barSVG(fr, kind, h = 25) {
    const o = svg.start(220, 262), n = 24, x0 = 80, top = 20, Hh = 196, d = Math.sqrt(2 * 2.8e-8 / (2 * Math.PI * Math.max(fr, 1e-3) * 4e-7 * Math.PI)) * 1000;
    svg.rect(o, x0 - 30, top - 10, 120, Hh + 30, "#e5e7eb", "#94a3b8", 1, 2); svg.text(o, x0 + 30, top - 2, "공극 쪽 (위)", 10, "#555");
    if (kind === "deep") {
      const J = M.range(n, (k) => { const y = (k + 0.5) / n * h * 1e-3, z = new C((h * 1e-3 - y) / (d * 1e-3), (h * 1e-3 - y) / (d * 1e-3)); const ch = new C(Math.cosh(z.re) * Math.cos(z.im), Math.sinh(z.re) * Math.sin(z.im)); return ch.abs(); });
      const mx = M.max(J);
      J.forEach((j, k) => svg.rect(o, x0, top + 10 + k * (Hh - 10) / n, 60, (Hh - 10) / n + 0.5, `rgba(214,40,40,${0.08 + 0.92 * j / mx})`, "none", 0, 0));
      svg.rect(o, x0, top + 10, 60, Hh - 10, "none", "#92400e", 1.5, 1);
    } else if (kind === "round") {
      o.push(`<circle cx="${x0 + 30}" cy="${top + 60}" r="34" fill="rgba(214,40,40,0.75)" stroke="#92400e" stroke-width="1.5"/>`);
    } else {
      const s = fr / 60, Zo = new C(2.0 / s, 0.6), Zi = new C(0.3 / s, 3.0), Io = Zi.abs() / (Zo.abs() + Zi.abs()), Ii = 1 - Io;
      o.push(`<circle cx="${x0 + 30}" cy="${top + 40}" r="18" fill="rgba(214,40,40,${0.1 + 0.9 * Io})" stroke="#92400e" stroke-width="1.5"/>`);
      svg.rect(o, x0 + 27, top + 58, 6, 50, "#fff", "#94a3b8", 1, 0);
      svg.rect(o, x0 + 5, top + 108, 50, 100, `rgba(214,40,40,${0.1 + 0.9 * Ii})`, "#92400e", 1.5, 6);
      svg.text(o, x0 + 66, top + 40, `바깥 ${(Io * 100).toFixed(0)} %`, 10, "#333", "start"); svg.text(o, x0 + 66, top + 158, `안쪽 ${(Ii * 100).toFixed(0)} %`, 10, "#333", "start");
    }
    for (let k = 0; k < 5; k++) { const y = top + 40 + k * 38; o.push(`<path d="M${x0 - 22},${y} q${-12},${8} 0,${16}" fill="none" stroke="#1d4ed8" stroke-width="${0.6 + 0.4 * k}"/>`); }
    svg.text(o, x0 + 30, top + Hh + 32, "파란 곡선 = 슬롯 누설 자속 (아래쪽일수록 많이 쇄교)", 9, "#1d4ed8");
    return svg.done(o);
  }
  extend("rotor", null, (tab) => {
    tab.section((s) => {
      s.h("슬롯 모양과 도체 전류 분포: 회전자 주파수가 높으면(기동 시) 전류가 공극 쪽 위로 몰림 (빨강 진할수록 전류 밀도 큼)");
      s.row(); s.slider("frb", "회전자 주파수 fr [Hz] (기동 60 Hz, 운전 1~3 Hz)", 0.5, 60, 0.5, 60); s.end();
      const cs = s.cols([1, 1, 1]).map((c, k) => { s.into(c); s.html(["<b>(a) 일반형 (둥근 막대)</b>", "<b>(b) 심구형 (깊은 막대)</b>", "<b>2중 농형 (바깥·안쪽 막대)</b>"][k]); return s.svg(260); });
      s.end(); const m = s.metrics(2);
      s.on((v) => {
        cs[0].innerHTML = barSVG(v.frb, "round"); cs[1].innerHTML = barSVG(v.frb, "deep"); cs[2].innerHTML = barSVG(v.frb, "double");
        metric(m[0], "심구형 유효 저항 R_ac / R_dc", deepBar(v.frb, 25).toFixed(2), "기동 시 커지고 운전 시 1 에 가까움");
        metric(m[1], "표피 깊이 δ", `${(Math.sqrt(2 * 2.8e-8 / (2 * Math.PI * v.frb * 4e-7 * Math.PI)) * 1000).toFixed(1)} mm`, "도체 깊이 25 mm");
      });
    });
  });

  // ---------------------------------------------------------------- 4.1.7 시험 회로 (슬라이드 35~37)
  function meterSVG(o, x, y, lab) { svg.circle(o, x, y, 14, "#fff", "#333", 1.5); svg.text(o, x, y + 1, lab, 12, "#111", "middle", "bold"); }
  function testSVG(kind, v) {
    const o = svg.start(820, 230), yT = 60, yB = 190;
    svg.text(o, 40, 25, "3상 전원", 11, "#333"); svg.circle(o, 40, yT, 5); svg.circle(o, 40, yB, 5);
    svg.line(o, 45, yT, 90, yT); meterSVG(o, 104, yT, "A"); svg.line(o, 118, yT, 150, yT); svg.rect(o, 150, yT - 16, 40, 32, "#fff", "#333", 1.5, 3); svg.text(o, 170, yT, "W", 12, "#111", "middle", "bold");
    svg.line(o, 190, yT, 260, yT); svg.line(o, 45, yB, 260, yB); svg.line(o, 225, yT, 225, 110); meterSVG(o, 225, 124, "V"); svg.line(o, 225, 138, 225, yB);
    svg.rect(o, 260, yT - 20, 90, yB - yT + 30, "#e5e7eb", "#475569", 1.5, 12); svg.text(o, 305, 125, "유도", 12, "#333"); svg.text(o, 305, 142, "전동기", 12, "#333");
    svg.text(o, 305, yB + 30, kind === "nl" ? "무부하 (자유 회전)" : "회전자 구속 (Lock)", 11, kind === "nl" ? "#16a34a" : "#d62828", "middle", "bold");
    const V = kind === "nl" ? v.V_nl : v.V_bl, I = kind === "nl" ? v.I_nl : v.I_bl, P = kind === "nl" ? v.P_nl : v.P_bl;
    svg.text(o, 104, yT - 26, `${I.toFixed(2)} A`, 11, "#d62828"); svg.text(o, 170, yT - 26, `${P.toFixed(0)} W`, 11, "#d62828"); svg.text(o, 190, 124, `${V.toFixed(1)} V`, 11, "#d62828", "end");
    svg.arrow(o, 380, 125, 430, 125, "#2563eb", 3); svg.text(o, 405, 108, "간략화", 11, "#2563eb");
    const x0 = 460; svg.circle(o, x0, yT, 4); svg.circle(o, x0, yB, 4); svg.line(o, x0, yB, 780, yB); svg.text(o, x0 - 8, 125, "Vs", 12, "#333", "end");
    svg.line(o, x0 + 4, yT, 480, yT); svg.resistor(o, 480, yT, 540, yT); svg.inductor(o, 540, yT, 610, yT); svg.text(o, 510, yT - 18, "Rs", 11); svg.text(o, 575, yT - 18, "jXls", 11);
    if (kind === "nl") {
      svg.line(o, 610, yT, 700, yT); svg.line(o, 650, yT, 650, 90); svg.line(o, 620, 90, 690, 90); svg.line(o, 620, 160, 690, 160); svg.line(o, 650, 160, 650, yB);
      svg.resistor(o, 620, 90, 620, 160); svg.inductor(o, 690, 90, 690, 160); svg.text(o, 612, 125, "Rc", 11, "#333", "end"); svg.text(o, 700, 125, "jXm", 11, "#333", "start");
      svg.text(o, 740, 90, "회전자 회로 없음", 10, "#555"); svg.text(o, 740, 105, "(s ≈ 0 → Ir ≈ 0)", 10, "#555");
    } else {
      svg.line(o, 610, yT, 640, yT); svg.inductor(o, 640, yT, 710, yT); svg.line(o, 710, yT, 740, yT); svg.resistor(o, 740, yT, 740, yB); svg.text(o, 675, yT - 18, "jXlr′", 11); svg.text(o, 752, 125, "Rr′", 11, "#333", "start");
      svg.text(o, 640, 150, "자화 가지 Xm 무시", 10, "#555"); svg.text(o, 640, 165, "(s = 1 → Rr′ 가 작음)", 10, "#555");
    }
    return svg.done(o);
  }
  function rllSVG(conn) {
    const o = svg.start(380, 200), cx0 = 150, cy0 = 105, A = [[cx0, 30], [cx0 - 75, 160], [cx0 + 75, 160]];
    if (conn === "Y") { A.forEach((p) => { svg.resistor(o, cx0, cy0, p[0], p[1]); }); svg.circle(o, cx0, cy0, 3, "#111"); }
    else { [[0, 1], [1, 2], [2, 0]].forEach(([a, b]) => svg.resistor(o, A[a][0], A[a][1], A[b][0], A[b][1])); }
    A.forEach((p, k) => { svg.circle(o, p[0], p[1], 5, "#fff"); svg.text(o, p[0] + (k === 0 ? 14 : 0), p[1] + (k === 0 ? 0 : 18), "abc"[k], 12, "#333", "middle", "bold"); });
    svg.line(o, A[1][0], A[1][1], A[1][0], 190, "#d62828", 1.5); svg.line(o, A[2][0], A[2][1], A[2][0], 190, "#d62828", 1.5); svg.line(o, A[1][0], 190, A[2][0], 190, "#d62828", 1.5);
    meterSVG(o, cx0, 190, "Ω"); svg.text(o, 300, 80, conn === "Y" ? "R측정 = 2Rs" : "R측정 = Rs·2Rs / 3Rs", 12, "#d62828", "middle", "bold");
    svg.text(o, 300, 100, conn === "Y" ? "→ Rs = R / 2" : "= (2/3)Rs → Rs = 1.5 R", 12, "#d62828", "middle", "bold");
    return svg.done(o);
  }
  extend("tests", null, (tab) => {
    tab.section((s) => {
      s.h("① 고정자 저항 측정: 두 단자 사이 저항 (결선에 따라 계산이 다름)");
      const [c0, c1] = s.cols([1, 1]); s.into(c0); s.html("<b>Y 결선</b>"); const a = s.svg(200); s.into(c1); s.html("<b>Δ 결선</b>"); const b = s.svg(200);
      s.end(); s.note("직류로 잰 저항은 실제 운전 때(교류, 표피 효과)의 저항보다 조금 작음.");
      s.on(() => { a.innerHTML = rllSVG("Y"); b.innerHTML = rllSVG("D"); });
    });
    tab.section((s) => {
      s.h("② 무부하 시험 회로와 간략화 등가회로 (위 측정값 사용)"); const a = s.svg(230);
      s.h("③ 구속 시험 회로와 간략화 등가회로"); const b = s.svg(230);
      s.on((v) => { a.innerHTML = testSVG("nl", v); b.innerHTML = testSVG("bl", v); });
    });
  });

  // ---------------------------------------------------------------- 4.1.8 폐루프 블록도 · 운전점 이동 (슬라이드 44, 45)
  function blockSVG(x) {
    const o = svg.start(900, 250), box = (bx, by, w, h, t, sub, fill = "#fff") => { svg.rect(o, bx, by, w, h, fill, "#475569", 1.5, 6); svg.text(o, bx + w / 2, by + h / 2 - (sub ? 8 : 0), t, 12, "#111", "middle", "bold"); if (sub) svg.text(o, bx + w / 2, by + h / 2 + 10, sub, 11, "#d62828"); };
    const sum = (cx, cy) => { svg.circle(o, cx, cy, 11, "#fff", "#475569", 1.5); svg.text(o, cx, cy, "Σ", 12); };
    svg.text(o, 30, 170, `n* ${x.nref.toFixed(0)}`, 12, "#111", "start", "bold"); svg.arrow(o, 30, 185, 95, 185); sum(108, 185); svg.text(o, 92, 172, "+", 12); svg.text(o, 115, 205, "−", 12);
    svg.arrow(o, 119, 185, 160, 185); box(160, 160, 100, 50, "속도 PI", `e = ${(x.nref - x.n).toFixed(0)} rpm`);
    svg.arrow(o, 260, 185, 290, 185); box(290, 160, 110, 50, "슬립 주파수 제한", `±${x.frm} Hz`, "#fef3c7");
    svg.arrow(o, 400, 185, 450, 185); svg.text(o, 425, 202, `fr* ${x.fr.toFixed(2)} Hz`, 11, "#d62828"); sum(462, 185); svg.text(o, 448, 172, "+", 12); svg.text(o, 470, 205, "+", 12);
    svg.arrow(o, 473, 185, 520, 140); svg.text(o, 505, 175, `fs* ${x.fs.toFixed(1)} Hz`, 11, "#d62828", "start");
    box(520, 40, 110, 50, "V/f 패턴", `${x.V.toFixed(0)} V`, "#e0f2fe"); svg.arrow(o, 575, 115, 575, 90); svg.line(o, 520, 140, 575, 140); svg.line(o, 575, 140, 575, 115);
    svg.arrow(o, 630, 65, 680, 65); box(680, 40, 100, 50, "PWM 인버터", "", "#e0f2fe"); svg.arrow(o, 780, 65, 820, 65);
    svg.circle(o, 845, 65, 25, "#e5e7eb", "#475569", 1.5); svg.text(o, 845, 65, "IM", 12, "#111", "middle", "bold"); svg.text(o, 845, 105, `T ${x.T.toFixed(0)} N·m`, 11, "#d62828");
    svg.line(o, 845, 90, 845, 235); svg.line(o, 845, 235, 108, 235); svg.arrow(o, 108, 235, 108, 196); svg.text(o, 700, 225, `실제 속도 nm ${x.n.toFixed(0)} rpm (속도 센서)`, 11, "#d62828");
    box(410, 215, 100, 30, "× P/120", "", "#fff"); svg.arrow(o, 462, 215, 462, 196); svg.text(o, 520, 200, `fm ${x.fm.toFixed(1)} Hz`, 11, "#d62828", "start");
    return svg.done(o);
  }
  extend("speed", null, (tab) => {
    tab.section((s) => {
      s.h("폐루프 속도 제어 블록도 (교재 그림 4.44) — 시각을 움직이면 각 신호 값이 바뀜 (위 폐루프 설정 사용)");
      s.row(); const ts = s.slider("tcl", "시각 [s]", 0, 2.99, 0.01, 0.5); playBtn(s, ts, 0.02, 2.98); s.end();
      const g = s.svg(250); s.h("운전점 이동 (교재 그림 4.45): 슬립 주파수를 바꾸며 토크 곡선을 갈아탐"); const p = s.plot(360);
      s.on((v) => {
        const R = vfClosed(v.nref, v.TLc, v.frm, v.bst), k = Math.min(R.t.length - 1, Math.max(0, Math.round(v.tcl / (R.t[1] - R.t[0])))), fm = R.n[k] * 2 / 60;
        g.innerHTML = blockSVG({ nref: R.nref[k], n: R.n[k], frm: v.frm, fr: R.fr[k], fs: R.fs[k], V: vfV(R.fs[k], v.bst), T: R.T[k], fm });
        const tr = [], sl = M.linspace(1, 0.002, 160);
        [0.25, 0.5, 1].forEach((frac, i) => { const kk = Math.round(k * frac), f = R.fs[kk]; if (f < 0.5) return; const Rk = sl.map((x) => circuit(x, IM, vfV(f, v.bst), f));
          tr.push(line(Rk.map((r) => r.n), Rk.map((r) => r.T), `fs = ${f.toFixed(1)} Hz 곡선 (t = ${R.t[kk].toFixed(2)} s)`, { color: COL[i + 2], dash: frac < 1 ? "dot" : "solid" })); });
        tr.push(line(R.n.slice(0, k + 1), R.T.slice(0, k + 1), "운전점 궤적", { color: "#111", width: 2.5 }), pts([R.n[k]], [R.T[k]], "현재 운전점"));
        tr.push(line([0, 2000], [R.t[k] >= 2 ? v.TLc : 0, R.t[k] >= 2 ? v.TLc : 0], "부하 토크", { color: "#999", dash: "dash" }));
        draw(p, tr, { xaxis: Object.assign(tx("속도 [rpm]"), { range: [0, 2000] }), yaxis: Object.assign(tx("토크 [N·m]"), { rangemode: "tozero" }) });
      });
    });
  });

  // ---------------------------------------------------------------- 4.2 동기 전동기: 구조, d/q 축, 등가회로, 기동 (슬라이드 52, 55, 57, 58, 60)
  function smSVG(kind, ang) {
    const o = svg.start(260, 260), cx0 = 130, cy0 = 130, P = (r, a) => [cx0 + r * Math.cos(a), cy0 - r * Math.sin(a)];
    svg.circle(o, cx0, cy0, 120, "#eef1f6", "#94a3b8", 1.5); svg.circle(o, cx0, cy0, 92, "#fff", "#94a3b8", 1);
    ["a", "c′", "b", "a′", "c", "b′"].forEach((b, k) => { const [x, y] = P(104, Math.PI / 2 - k * Math.PI / 3); svg.circle(o, x, y, 7, COLP[b[0]], "#334155", 1); svg.text(o, x, y - 14, b, 10, COLP[b[0]], "middle", "bold"); });
    const rot = (pts) => pts.map(([x, y]) => { const r = Math.hypot(x, y), a = Math.atan2(y, x) + ang; return P(r, a).join(","); }).join(" ");
    if (kind === "cyl") {
      svg.circle(o, cx0, cy0, 80, "#e2e8f0", "#475569", 1.5);
      for (let k = -2; k <= 2; k++) { if (k === 0) continue; for (const sgn of [1, -1]) { const a = ang + Math.PI / 2 + sgn * (Math.PI / 2 - k * 0.22); const [x, y] = P(66, a); svg.circle(o, x, y, 5, "#f59e0b", "#92400e", 1); } }
    } else {
      o.push(`<polygon points="${rot([[-24, -40], [24, -40], [24, 40], [-24, 40]])}" fill="#e2e8f0" stroke="#475569" stroke-width="1.5"/>`);
      o.push(`<polygon points="${rot([[-48, 40], [48, 40], [36, 84], [-36, 84]])}" fill="#e2e8f0" stroke="#475569" stroke-width="1.5"/>`);
      o.push(`<polygon points="${rot([[-48, -40], [48, -40], [36, -84], [-36, -84]])}" fill="#e2e8f0" stroke="#475569" stroke-width="1.5"/>`);
      o.push(`<polygon points="${rot([[-30, 30], [30, 30], [30, 42], [-30, 42]])}" fill="#f59e0b" stroke="#92400e"/>`); o.push(`<polygon points="${rot([[-30, -30], [30, -30], [30, -42], [-30, -42]])}" fill="#f59e0b" stroke="#92400e"/>`);
    }
    const [nx, ny] = P(56, ang + Math.PI / 2), [sx, sy] = P(56, ang - Math.PI / 2);
    svg.text(o, nx, ny, "N", 15, "#d62828", "middle", "bold"); svg.text(o, sx, sy, "S", 15, "#1d4ed8", "middle", "bold");
    const [dx, dy] = P(118, ang + Math.PI / 2), [qx, qy] = P(118, ang + Math.PI);
    svg.arrow(o, cx0, cy0, dx, dy, "#16a34a", 2); svg.text(o, dx + 12, dy, "d 축", 11, "#16a34a", "start", "bold");
    svg.arrow(o, cx0, cy0, qx, qy, "#7c3aed", 2); svg.text(o, qx, qy - 12, "q 축", 11, "#7c3aed", "middle", "bold");
    return svg.done(o);
  }
  function smEqSVG(salient, r, v) {
    const o = svg.start(560, 200), yT = 50, yB = 170;
    svg.circle(o, 30, yT, 4); svg.circle(o, 30, yB, 4); svg.text(o, 22, 110, "Vs", 13, "#222", "end"); svg.line(o, 30, yB, 420, yB);
    svg.line(o, 34, yT, 60, yT); svg.resistor(o, 60, yT, 130, yT); svg.inductor(o, 130, yT, 230, yT); svg.line(o, 230, yT, 420, yT);
    svg.text(o, 95, yT - 20, "Rs", 12); svg.text(o, 180, yT - 20, salient ? "jXd , jXq (d·q 축으로 나눔)" : `jXs = ${v.Xd} Ω`, 12);
    svg.circle(o, 420, 110, 26, "#fff", "#333", 1.5); o.push(`<path d="M406,110 q7,-12 14,0 q7,12 14,0" fill="none" stroke="#333" stroke-width="1.5"/>`); svg.line(o, 420, yT, 420, 84); svg.line(o, 420, 136, 420, yB);
    svg.text(o, 456, 104, "Ef", 13, "#2a9d8f", "start", "bold"); svg.text(o, 456, 122, `${v.Ef} V`, 11, "#555", "start");
    svg.arrow(o, 270, yT - 16, 330, yT - 16); svg.text(o, 300, yT - 30, `Is = ${r.I.abs().toFixed(1)} A`, 11, "#d62828");
    svg.text(o, 500, 165, "계자 (직류 여자)", 10, "#555");
    return svg.done(o);
  }
  function smStart(method, TL, J) {
    const P = 4, ws = 2 * Math.PI * 60, Tmax = 150, sm = 0.3, Tdm = 120, h = 2e-4, n = Math.round(3 / h), R = { t: [], n: [], d: [] };
    let wr = 0, th = 0, the = 0, wsrc = method.startsWith("인버터") ? 0 : ws, field = !method.startsWith("댐퍼");
    for (let k = 0; k < n; k++) {
      const t = k * h; if (method.startsWith("인버터")) wsrc = Math.min(ws, 2 * Math.PI * 30 * t);
      the += wsrc * h; const wre = wr * P / 2, d = the - th * P / 2, sl = wsrc > 1 ? (wsrc - wre) / wsrc : 0;
      if (method.startsWith("댐퍼") && Math.abs(sl) < 0.05) field = true;
      const Ts = field ? Tmax * Math.sin(d) : 0, Td = method.startsWith("댐퍼") ? 2 * Tdm / (sl / sm + sm / (sl || 1e-6)) * (Math.abs(sl) > 1e-6 ? 1 : 0) : 0;
      wr += h * (Ts + Td - TL * Math.sign(wr || 1) * (Math.abs(wr) > 0.5 ? 1 : Math.abs(wr) / 0.5) - 0.02 * wr) / J; th += wr * h;
      if (k % 20 === 0) { R.t.push(t); R.n.push(wr * RPM); R.d.push(M.deg(((d % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI)); }
    }
    return R;
  }
  extend("synchronous", (tab) => {
    tab.section((s) => {
      s.h("3상 동기 전동기의 구조: 원통형 · 돌극형 회전자 (계자 권선에 직류 → N·S 극), d 축 = 계자 자속 방향, q 축 = 90° 앞");
      s.row(); const ts = s.slider("rang", "회전자 위치 [°]", 0, 360, 2, 0); playBtn(s, ts, 3, 360); s.end();
      const [c0, c1, c2] = s.cols([1, 1, 1]); s.into(c0); s.html("<b>(a) 원통형 (비돌극)</b>"); const a = s.svg(260); s.into(c1); s.html("<b>(b) 돌극형</b>"); const b = s.svg(260);
      s.into(c2); s.note("<b>원통형</b>: 공극이 고름 → 어느 방향이나 인덕턴스가 같음 (Xd = Xq = Xs), 고속용 (터빈 발전기).<br><b>돌극형</b>: 극이 튀어나와 d 축 공극은 좁고 q 축은 넓음 → Xd > Xq (보통 Xq = 0.5~0.8 Xd), 릴럭턴스 토크가 더해짐, 저속용.<br>고정자는 유도 전동기와 같은 3상 권선 (전기자).");
      s.on((v) => { a.innerHTML = smSVG("cyl", M.rad(v.rang)); b.innerHTML = smSVG("sal", M.rad(v.rang)); });
    });
  }, (tab) => {
    tab.section((s) => {
      s.h("동기 전동기의 등가회로와 d·q 축 전류 (위 슬라이더와 연동, Xq ≠ Xd 이면 돌극형)");
      const [c0, c1] = s.cols([3, 2]); s.into(c0); const g = s.svg(200); s.into(c1); s.html("<b>Is 를 d·q 성분으로 나눈 페이저</b>"); const pp = s.plot(280);
      s.on((v) => {
        const r = syncPhasor(v.Vs, v.Ef, M.rad(v.d), v.Xd, v.Xq); g.innerHTML = smEqSVG(Math.abs(v.Xd - v.Xq) > 1e-9, r, v);
        const q = C.polar(1, -M.rad(v.d)), Iq = q.scale(r.I.re * q.re + r.I.im * q.im), Id = r.I.sub(Iq), sc = v.Vs / Math.max(r.I.abs(), 1e-9) * 0.6;
        const ph = phasorFig([[new C(v.Vs), new C(0), "Vs", "#111"], [r.Ef, new C(0), "Ef (q 축)", "#2a9d8f"], [r.I.scale(sc), new C(0), "Is", "#d62828", [-4, 18]], [Iq.scale(sc), new C(0), "Iq", "#7c3aed", [-16, -10]], [r.I.scale(sc), Iq.scale(sc), "Id", "#16a34a", [-22, -8]]]);
        draw(pp, ph.tr, ph.lay);
      });
    });
    tab.section((s) => {
      s.h("동기 전동기의 기동 (교재 4.2.3): 60 Hz 를 바로 걸면 회전자가 따라가지 못해 평균 토크 0");
      s.row(); s.radio("smm", "기동 방법", ["직접 투입 (계자 여자, 댐퍼 없음)", "댐퍼 권선으로 유도 기동 → 동기 근처에서 계자 여자", "인버터로 주파수를 0 → 60 Hz 서서히 증가"], "직접 투입 (계자 여자, 댐퍼 없음)");
      s.slider("smTL", "부하 토크 [N·m]", 0, 60, 5, 10); s.slider("smJ", "관성 J [kg·m²]", 0.02, 0.5, 0.01, 0.1); s.end(); const p = s.plot(340);
      s.on((v) => {
        const R = smStart(v.smm, v.smTL, v.smJ), lay = sub(2, 1, { titles: ["회전 속도 [rpm]", "부하각 δ [°] (회전자계와 회전자 자극의 각도 차)"], sharex: true });
        Object.assign(lay.xaxis2, tx("시간 [s]")); lay.shapes = [hline(1800, 1, { color: "#16a34a", dash: "dash" })];
        draw(p, [line(R.t, R.n, "속도", { width: 2.5 }), line(R.t, R.d, "δ", { n: 2, color: "#7c3aed" })], Object.assign(lay, { showlegend: false }));
      });
    });
  });

  const api = Object.assign(T, { _calc: { smStart, circuitRc, IM, circuit, maxTorque, opPoints, doubleCage, nema, deepBar, runTests, estimate, regions, vfClosed, syncPhasor, syncTorque, mmf, windingMMF } });
  root.LabCh4 = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
