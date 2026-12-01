"""권선 전개도와 결선도 (2D Plotly)."""
import plotly.graph_objects as go

from motors.winding import Winding
from ui.diagrams import Sketch

PCOL = ["#d62828", "#2a9d3a", "#1d4ed8"]
PN = ["A", "B", "C"]


def _arrow(fig, x, y0, y1, col):
    fig.add_annotation(x=x, y=y1, ax=x, ay=y0, xref="x", yref="y", axref="x", ayref="y", showarrow=True,
                       arrowhead=2, arrowsize=1, arrowwidth=1.6, arrowcolor=col, text="")


def development(w: Winding, height=430):
    """슬롯을 펼친 권선 전개도. 상전류가 모두 + 일 때의 도체 전류 방향(위 ↑ = ⊙ 로 봄)을 화살표로 표시."""
    S, fig = w.slots, go.Figure()
    xs = {0: ([], []), 1: ([], []), 2: ([], [])}

    def add(ph, pts):
        X, Y = xs[ph]
        X.extend([p[0] for p in pts] + [None]); Y.extend([p[1] for p in pts] + [None])

    conc = w.kind == "concentrated"
    off = 0.18
    # 코일: 위층(왼쪽) 변 → 위쪽 코일 끝 → 아래층(오른쪽) 변 → 아래쪽 코일 끝
    for c in w.coils:
        if conc:
            xa, xb = c.slot_a + 1 + off, c.slot_b + 1 - off
            if xb < xa:                      # 마지막 이빨 코일: 오른쪽 끝에서 1번 슬롯으로 이어짐
                xb += S
        else:
            xa, xb = c.slot_a + 1 - off, c.slot_b + 1 + off
            if xb < xa:
                xb += S
        mid = (xa + xb) / 2
        h = 0.25 if conc else 0.55
        add(c.phase, [(xa, 0), (xa, 1), (mid, 1 + h), (xb, 1), (xb, 0), (mid, -h), (xa, 0)])
    for ph in range(3):
        X, Y = xs[ph]
        fig.add_trace(go.Scatter(x=X, y=Y, mode="lines", line=dict(color=PCOL[ph], width=2), name=f"{PN[ph]}상 코일",
                                 hoverinfo="skip"))
    # 도체 전류 방향 (상전류 > 0 기준): ⊙ → 위 화살표
    for cd in w.conductors:
        x = cd.slot + 1 + ((off if cd.layer == 1 else -off) if not conc else (-off if cd.layer == 0 else off))
        y0, y1 = (0.25, 0.75) if cd.sign > 0 else (0.75, 0.25)
        _arrow(fig, x, y0, y1, PCOL[cd.phase])
    # 슬롯 번호와 상대
    for k in range(S):
        fig.add_shape(type="rect", x0=k + 0.62, x1=k + 1.38, y0=-0.02, y1=1.02, line=dict(color="#ccc", width=1), layer="below")
        fig.add_annotation(x=k + 1, y=-0.75 if not conc else -0.45, text=str(k + 1), showarrow=False, font=dict(size=10, color="#555"))
        top = [c for c in w.conductors if c.slot == k and c.layer == 0][0]
        fig.add_annotation(x=k + 1, y=1.75 if not conc else 1.45, text=f"{PN[top.phase]}{'+' if top.sign > 0 else '−'}",
                           showarrow=False, font=dict(size=10, color=PCOL[top.phase]))
    # 극 피치
    tau = S / w.poles
    for j in range(w.poles):
        x0, x1 = 0.5 + j * tau, 0.5 + (j + 1) * tau
        fig.add_shape(type="line", x0=x0 + 0.05, x1=x1 - 0.05, y0=-1.1, y1=-1.1, line=dict(color="#888", width=1))
        fig.add_annotation(x=(x0 + x1) / 2, y=-1.3, text=f"{'N' if j % 2 == 0 else 'S'}극 피치", showarrow=False,
                           font=dict(size=10, color="#888"))
    kind = "분포권" if not conc else "집중권"
    title = (f"{kind} · {w.poles}극 · 슬롯 {S} · q = {w.q:g} · 코일 피치 {w.pitch} 슬롯 (극피치 {tau:g}) · "
             f"분포계수 {w.kd:.3f} × 피치계수 {w.kp:.3f} = 권선계수 {w.kw:.3f}")
    fig.update_layout(height=height, plot_bgcolor="white", margin=dict(l=10, r=10, t=40, b=10), hovermode=False,
                      title=dict(text=title, x=0, font=dict(size=13)),
                      legend=dict(orientation="h", y=1.08, x=1, xanchor="right"))
    fig.update_xaxes(visible=False, range=[0.2, S + 0.8 + (tau if not conc else 0)])
    fig.update_yaxes(visible=False, range=[-1.45, 2.0])
    return fig


def connection(w: Winding, conn="Y"):
    """상별 코일 그룹 직렬 연결 + Y / Δ 결선."""
    s = Sketch()
    groups = w.poles if w.kind == "distributed" else w.slots // 3
    n_show = min(groups, 4)
    if conn == "Y":
        s.text(4.6, 3.2, "Y 결선 (성형): 세 상의 끝을 한 점(중성점 N)에 모음 · 선간 전압 = √3 × 상전압", size=12, color="#555")
        ys = [2.2, 1.0, -0.2]
        for ph in range(3):
            y = ys[ph]
            s.text(-0.35, y, ["U", "V", "W"][ph], size=14, color=PCOL[ph])
            s.wire((0, y), (0.6, y))
            x = 0.6
            for g in range(n_show):
                s.inductor((x, y), (x + 1.1, y), "", loops=3)
                s.text(x + 0.55, y + 0.38, f"{PN[ph]}{g + 1}", size=10, color=PCOL[ph])
                x += 1.1
                if g < n_show - 1:
                    s.wire((x, y), (x + 0.25, y)); x += 0.25
            if groups > n_show:
                s.text(x + 0.35, y, "…", size=14); x += 0.7
            s.wire((x, y), (7.6, y), (7.6, 1.0))
        s.text(7.95, 1.0, "N", size=14)
        s.text(4.0, -0.95, f"한 상 = 코일 그룹 {groups}개 직렬 (그룹마다 극 하나{'' if w.kind == 'distributed' else ' = 이빨 코일'})",
               size=11, color="#555")
        return s.done([-0.8, 8.6], [-1.3, 3.5], height=300)
    # Δ
    s.text(3.0, 3.6, "Δ 결선 (환상): 세 상을 고리로 이음 · 상전압 = 선간 전압", size=12, color="#555")
    pts = [(3.0, 3.0), (5.4, -0.6), (0.6, -0.6)]
    for ph in range(3):
        a, b = pts[ph], pts[(ph + 1) % 3]
        s.inductor(a, b, f"{PN[ph]}상 ({groups} 그룹 직렬)", label_side=1 if ph != 2 else -1, loops=6)
        s.wire(a, (a[0] + (0.0 if ph else 0.0), a[1]))
    for ph, (x, y) in enumerate(pts):
        lx, ly = (x, y + 0.45) if ph == 0 else ((x + 0.55, y - 0.3) if ph == 1 else (x - 0.55, y - 0.3))
        s.text(lx, ly, ["U", "V", "W"][ph], size=14, color=PCOL[ph])
    return s.done([-0.8, 6.8], [-1.2, 4.0], height=300)


def terminal_box(conn="Y"):
    """6 단자 단자함: 위 U1 V1 W1, 아래 W2 U2 V2 와 연결판."""
    fig = go.Figure()
    top = [("U1", 0, 0), ("V1", 1, 1), ("W1", 2, 2)]
    bot = [("W2", 0, 2), ("U2", 1, 0), ("V2", 2, 1)]
    for row, y in ((top, 1.0), (bot, 0.0)):
        for name, x, ph in row:
            fig.add_shape(type="circle", x0=x - 0.18, x1=x + 0.18, y0=y - 0.18, y1=y + 0.18,
                          line=dict(color=PCOL[ph], width=2), fillcolor="white")
            fig.add_annotation(x=x, y=y, text=f"<b>{name}</b>", showarrow=False, font=dict(size=12, color=PCOL[ph]))
    # 권선 (U1–U2, V1–V2, W1–W2) 을 점선으로
    for ph, (x1, x2) in enumerate(((0, 1), (1, 2), (2, 0))):
        fig.add_shape(type="line", x0=x1, y0=0.82, x1=x2, y1=0.18, line=dict(color=PCOL[ph], width=1.5, dash="dot"))
    if conn == "Y":
        fig.add_shape(type="rect", x0=-0.25, x1=2.25, y0=-0.1, y1=0.1, line=dict(color="#555"), fillcolor="rgba(160,160,160,0.5)")
        note = "Y: 아래 세 단자(W2·U2·V2)를 가로 연결판 하나로 묶음 → 중성점"
    else:
        for x in (0, 1, 2):
            fig.add_shape(type="rect", x0=x - 0.08, x1=x + 0.08, y0=0.0, y1=1.0, line=dict(color="#555"),
                          fillcolor="rgba(160,160,160,0.5)", layer="below")
        note = "Δ: 세로 연결판 3개 (U1–W2, V1–U2, W1–V2) → 고리"
    for x, t in zip((0, 1, 2), ("L1", "L2", "L3")):
        fig.add_annotation(x=x, y=1.55, ax=x, ay=1.9, xref="x", yref="y", axref="x", ayref="y", showarrow=True,
                           arrowhead=2, arrowcolor="#333", text="")
        fig.add_annotation(x=x, y=2.02, text=f"전원 {t}", showarrow=False, font=dict(size=11))
    fig.add_annotation(x=1, y=-0.55, text=note, showarrow=False, font=dict(size=11, color="#555"))
    fig.update_xaxes(visible=False, range=[-0.8, 2.8]); fig.update_yaxes(visible=False, range=[-0.8, 2.2], scaleanchor="x")
    fig.update_layout(height=300, plot_bgcolor="white", margin=dict(l=5, r=5, t=5, b=5), dragmode=False)
    return fig


def bldc_connection():
    """BLDC: Y 결선 권선 + 3상 인버터 + 홀 센서."""
    s = Sketch()
    s.text(4.0, 3.5, "BLDC 결선: Y 결선 권선 ↔ 3상 인버터 (스위치 6개) ↔ 홀 센서 신호", size=12, color="#555")
    s.wire((0.3, 3.0), (5.0, 3.0)); s.wire((0.3, -0.8), (5.0, -0.8))
    s.text(0.0, 3.0, "+Vdc", size=12); s.text(0.0, -0.8, "0 V", size=12)
    for k, x in enumerate((1.2, 2.6, 4.0)):
        s.box(x, 2.2, 0.6, 0.5, ["Q1", "Q3", "Q5"][k]); s.box(x, 0.0, 0.6, 0.5, ["Q4", "Q6", "Q2"][k])
        s.wire((x, 3.0), (x, 2.45)); s.wire((x, 1.95), (x, 0.25)); s.wire((x, -0.25), (x, -0.8))
        s.wire((x, 1.1), (5.6, 1.1 + (1 - k) * 0.6))
        s.text(x + 0.35, 1.25, ["U", "V", "W"][k], size=12, color=PCOL[k])
    for k in range(3):                      # Y 결선: 각 상 코일 → 중성점
        y = 1.1 + (1 - k) * 0.6
        s.inductor((5.6, y), (7.0, y), "", loops=3)
        s.text(6.3, y + 0.25, f"{PN[k]}상", size=10, color=PCOL[k])
        s.wire((7.0, y), (7.4, y))
    s.wire((7.4, 1.7), (7.4, 0.5))
    s.box(6.5, -0.2, 2.0, 0.55, "홀 센서 Ha·Hb·Hc")
    s.arrow((5.5, -0.2), (4.6, -0.2), color="#2f855a")
    s.text(3.4, -0.45, "회전자 위치 → 켤 스위치 결정", size=10, color="#2f855a")
    return s.done([-0.6, 8.6], [-1.2, 3.8], height=320)


def dc_armature(poles: int, slots: int = 12, kind="lap", height=360):
    """DC 전기자 권선 전개도 (중권 / 파권): 코일 양 끝이 정류자편에 연결."""
    fig = go.Figure()
    S = slots
    y = S // poles
    if kind == "wave":
        yc = (S - 1) // (poles // 2) if poles > 2 else 1
        a = 2
    else:
        yc, a = 1, poles
    X, Y = [], []
    for k in range(S):
        xa, xb = k + 1 - 0.15, k + 1 + y + 0.15
        seg_a, seg_b = k + 1, k + 1 + yc
        X += [seg_a, xa, xa, (xa + xb) / 2, xb, xb, seg_b, None]
        Y += [-0.9, -0.2, 1.0, 1.5, 1.0, -0.2, -0.9, None]
    fig.add_trace(go.Scatter(x=X, y=Y, mode="lines", line=dict(color="#d97706", width=1.8), name="전기자 코일", hoverinfo="skip"))
    for k in range(S):
        fig.add_shape(type="rect", x0=k + 0.6, x1=k + 1.4, y0=-1.25, y1=-0.9, line=dict(color="#7a4a1f"), fillcolor="#e0a35f")
        fig.add_annotation(x=k + 1, y=-1.08, text=str(k + 1), showarrow=False, font=dict(size=9))
        fig.add_annotation(x=k + 1, y=-0.05, text="", showarrow=False)
    for j in range(poles):           # 브러시 (극 사이 중성축)
        xb = 1 + (j + 0.5) * S / poles
        fig.add_shape(type="rect", x0=xb - 0.3, x1=xb + 0.3, y0=-1.75, y1=-1.3, fillcolor="#333", line=dict(color="#111"))
        fig.add_annotation(x=xb, y=-1.95, text="+" if j % 2 == 0 else "−", showarrow=False, font=dict(size=14))
    for j in range(poles):
        x0 = 0.5 + j * S / poles
        fig.add_annotation(x=x0 + S / poles / 2, y=2.0, text=f"{'N' if j % 2 == 0 else 'S'}극 아래", showarrow=False,
                           font=dict(size=11, color="#d62828" if j % 2 == 0 else "#1d4ed8"))
    title = (f"{'중권 (lap)' if kind == 'lap' else '파권 (wave)'} · {poles}극 · 슬롯·정류자편 {S}개 · 코일 피치 {y} · "
             f"정류자 피치 {yc} · 병렬 회로 수 a = {a}")
    fig.update_layout(height=height, plot_bgcolor="white", margin=dict(l=10, r=10, t=40, b=10), hovermode=False,
                      title=dict(text=title, x=0, font=dict(size=13)), showlegend=False)
    fig.update_xaxes(visible=False, range=[0.2, S + y + 1.5]); fig.update_yaxes(visible=False, range=[-2.2, 2.3])
    return fig


# ---------------------------------------------------------------- 유도전동기 종류별 결선도
def _zig(fig, x0, y0, x1, y1, col="#333", n=6, amp=0.07):
    """저항 기호 (지그재그)."""
    xs, ys = [x0], [y0]
    L = ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5
    ux, uy = (x1 - x0) / L, (y1 - y0) / L
    for k in range(n):
        d = L * (0.15 + 0.7 * (k + 0.5) / n)
        a = amp * (1 if k % 2 else -1)
        xs.append(x0 + d * ux - a * uy); ys.append(y0 + d * uy + a * ux)
    xs.append(x1); ys.append(y1)
    fig.add_trace(go.Scatter(x=xs, y=ys, mode="lines", line=dict(color=col, width=2), hoverinfo="skip", showlegend=False))


def _coil(fig, x0, y0, x1, y1, col, n=4):
    import math
    L = ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5
    ux, uy = (x1 - x0) / L, (y1 - y0) / L
    xs, ys = [], []
    for k in range(n * 16 + 1):
        t = k / (n * 16)
        d = L * (0.1 + 0.8 * t)
        a = 0.08 * abs(math.sin(math.pi * n * t))
        xs.append(x0 + d * ux - a * uy); ys.append(y0 + d * uy + a * ux)
    fig.add_trace(go.Scatter(x=[x0] + xs + [x1], y=[y0] + ys + [y1], mode="lines", line=dict(color=col, width=2.5), hoverinfo="skip", showlegend=False))


def _ln(fig, pts, col="#333", w=2, dash=None):
    fig.add_trace(go.Scatter(x=[p[0] for p in pts], y=[p[1] for p in pts], mode="lines",
                             line=dict(color=col, width=w, dash=dash), hoverinfo="skip", showlegend=False))


def _txt(fig, x, y, t, col="#333", size=12):
    fig.add_annotation(x=x, y=y, text=t, showarrow=False, font=dict(size=size, color=col))


def _finish_fig(fig, xr, yr, h):
    fig.update_xaxes(visible=False, range=xr); fig.update_yaxes(visible=False, range=yr, scaleanchor="x")
    fig.update_layout(height=h, plot_bgcolor="white", margin=dict(l=5, r=5, t=5, b=5), dragmode=False, showlegend=False)
    return fig


def wound_rotor_connection():
    """권선형: 고정자 Y ← 3상 전원, 회전자 Y → 슬립링 → 브러시 → 외부 저항 Y."""
    import math
    fig = go.Figure()
    angs = [90, 210, 330]
    def wye(cx, cy, r, cols, label):
        ends = []
        for k, a in enumerate(angs):
            x, y = cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a))
            _coil(fig, cx, cy, x, y, cols[k]); ends.append((x, y))
        fig.add_shape(type="circle", x0=cx - 0.04, x1=cx + 0.04, y0=cy - 0.04, y1=cy + 0.04, fillcolor="#111", line=dict(color="#111"))
        _txt(fig, cx, cy - r - 0.35, label, "#111", 12)
        return ends
    se = wye(1.2, 1.5, 0.8, PCOL, "<b>고정자 권선 (Y)</b>")
    for k, (x, y) in enumerate(se):
        _ln(fig, [(x, y), (x - 0.5 if k != 2 else x + 0.3, y), (x - 0.5 if k != 2 else x + 0.3, 3.0)], PCOL[k])
        _txt(fig, x - 0.5 if k != 2 else x + 0.3, 3.15, ["U", "V", "W"][k], PCOL[k])
    _txt(fig, 1.2, 3.45, "3상 전원", "#333")
    fig.add_shape(type="line", x0=2.65, x1=2.65, y0=0.2, y1=2.9, line=dict(color="#94a3b8", dash="dash"))
    _txt(fig, 2.65, 0.05, "공극 (자속으로 연결)", "#64748b", 11)
    rc = ["#f87171", "#4ade80", "#60a5fa"]
    re_ = wye(4.0, 1.5, 0.7, rc, "<b>회전자 권선 (Y, 안에서 묶음)</b>")
    xs = [5.4, 5.75, 6.1]
    for k, (x, y) in enumerate(re_):
        yy = 2.6 - 0.18 * k
        _ln(fig, [(x, y), (x, yy), (xs[k], yy), (xs[k], 1.85)], rc[k])
        fig.add_shape(type="rect", x0=xs[k] - 0.08, x1=xs[k] + 0.08, y0=1.2, y1=1.85, fillcolor="#fde68a", line=dict(color="#92400e"))
        fig.add_shape(type="rect", x0=xs[k] - 0.06, x1=xs[k] + 0.06, y0=0.95, y1=1.17, fillcolor="#374151", line=dict(color="#111"))
        _ln(fig, [(xs[k], 0.95), (xs[k], 0.55 - 0.12 * k), (7.0 + 0.35 * k, 0.55 - 0.12 * k), (7.0 + 0.35 * k, 0.8)], "#333")
        _zig(fig, 7.0 + 0.35 * k, 0.8, 7.0 + 0.35 * k, 2.2, "#7c3aed")
        _txt(fig, xs[k], 2.0 + 0.0, "KLM"[k], rc[k], 11)
    _ln(fig, [(7.0, 2.2), (7.7, 2.2)], "#333", 2.5)
    _txt(fig, 5.75, 0.08, "슬립링 + 브러시", "#92400e", 11)
    _txt(fig, 7.35, 2.5, "<b>외부 저항 (Y)</b>", "#7c3aed", 12)
    _txt(fig, 7.35, 2.78, "기동 시 크게 → 운전 시 단락", "#555", 10)
    return _finish_fig(fig, [-0.2, 8.2], [-0.3, 3.6], 330)


def single_phase_connection(kind="cap"):
    """단상 유도전동기 결선: 콘덴서 기동형 / 셰이딩 코일형."""
    fig = go.Figure()
    _txt(fig, 0.3, 3.2, "<b>단상 전원</b>", "#333")
    for y, t in ((2.6, "L"), (0.4, "N")):
        fig.add_shape(type="circle", x0=0.22, x1=0.38, y0=y - 0.08, y1=y + 0.08, line=dict(color="#333"), fillcolor="white")
        _txt(fig, 0.05, y, t)
    if kind == "cap":
        _ln(fig, [(0.38, 2.6), (5.5, 2.6)]); _ln(fig, [(0.38, 0.4), (5.5, 0.4)])
        _ln(fig, [(1.8, 2.6), (1.8, 2.2)]); _coil(fig, 1.8, 2.2, 1.8, 0.8, "#d62828", 5); _ln(fig, [(1.8, 0.8), (1.8, 0.4)])
        _txt(fig, 1.15, 1.5, "<b>주권선</b><br>(운전 권선)", "#d62828", 11)
        _ln(fig, [(4.2, 2.6), (4.2, 2.35)])
        fig.add_shape(type="line", x0=4.0, x1=4.4, y0=2.35, y1=2.35, line=dict(color="#f59e0b", width=4))
        fig.add_shape(type="line", x0=4.0, x1=4.4, y0=2.2, y1=2.2, line=dict(color="#f59e0b", width=4))
        _txt(fig, 4.95, 2.28, "기동 콘덴서", "#b45309", 11)
        _ln(fig, [(4.2, 2.2), (4.2, 1.95)])
        _ln(fig, [(4.2, 1.95), (4.42, 1.75)], "#16a34a", 3); fig.add_shape(type="circle", x0=4.15, x1=4.25, y0=1.6, y1=1.7, line=dict(color="#16a34a"))
        _txt(fig, 5.05, 1.8, "원심 스위치<br>(75 % 속도에서 열림)", "#15803d", 10)
        _ln(fig, [(4.2, 1.6), (4.2, 1.45)]); _coil(fig, 4.2, 1.45, 4.2, 0.6, "#1d4ed8", 3); _ln(fig, [(4.2, 0.6), (4.2, 0.4)])
        _txt(fig, 3.45, 1.0, "<b>보조권선</b><br>(기동 권선)", "#1d4ed8", 11)
        _txt(fig, 3.0, -0.1, "보조권선 전류가 콘덴서로 약 90° 앞섬 → 두 권선(공간 90°)이 회전자계를 만들어 기동", "#555", 11)
        return _finish_fig(fig, [-0.2, 6.2], [-0.4, 3.4], 320)
    _ln(fig, [(0.38, 2.6), (2.0, 2.6), (2.0, 2.3)]); _ln(fig, [(0.38, 0.4), (4.4, 0.4), (4.4, 0.9)])
    _coil(fig, 2.0, 2.3, 2.0, 0.9, "#d62828", 4); _ln(fig, [(2.0, 0.9), (2.0, 0.7), (3.2, 0.7), (3.2, 2.5), (4.4, 2.5), (4.4, 2.3)], "#333")
    _coil(fig, 4.4, 2.3, 4.4, 0.9, "#d62828", 4)
    _txt(fig, 1.3, 1.6, "<b>자극 1 코일</b>", "#d62828", 11); _txt(fig, 5.45, 1.6, "<b>자극 2 코일</b>", "#d62828", 11)
    for cx in (2.0, 4.4):
        fig.add_shape(type="rect", x0=cx + 0.15, x1=cx + 0.55, y0=1.2, y1=2.0, line=dict(color="#b87333", width=4))
    _txt(fig, 3.2, 2.95, "셰이딩 코일 (굵은 구리 고리, 전원과 연결 안 됨 — 스스로 단락)", "#b87333", 11)
    _txt(fig, 3.2, -0.1, "주권선 두 개를 직렬로 전원에 연결 · 셰이딩 고리의 유도 전류가 자속을 뒤처지게 해 약한 회전자계를 만듦", "#555", 11)
    _ln(fig, [(2.35, 2.0), (2.6, 2.8)], "#b87333", 1); _ln(fig, [(4.75, 2.0), (4.0, 2.8)], "#b87333", 1)
    return _finish_fig(fig, [-0.2, 6.4], [-0.4, 3.3], 320)
