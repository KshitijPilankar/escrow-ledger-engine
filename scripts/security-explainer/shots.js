/*
 * The storyboard. window.renderAt(t) draws second t of a 19.0 s loop from nothing but t.
 * Four cards share one size and one spot. Each new card glides up from below while the last one
 * recedes behind it (scale 0.90, 44px up, 34% opacity, no blur), so renderAt(19) lands exactly on renderAt(0).
 */
(() => {
  const { lerp, clamp, ease, seg, spring, pulse, mix, rgba, pose } = window.Lib;

  const DURATION = 19;
  const FPS = 30;
  const C = {
    indigo: '#6366F1', dotIndigo: '#818CF8', lilac: '#C7D2FE', emerald: '#10B981', mint: '#34D399',
    rose: '#F0A6B2', slate: '#8E6E7C', amber: '#FBBF24', ink2: '#D4D4D8', ink3: '#A1A1AA', dim: '#3B3B4A',
  };
  const CARD = { x: 60, y: 156 };
  const PAD = 48;
  const INNER = 744;
  const AMOUNT = 45_000;
  const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
  /** Fixed pseudo-random 0..1, the same on every run. */
  const H = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

  /* ------------------------------------------------------------------ timing */

  const ENTER = [-0.6, 4.8, 9.6, 14.4, 18.4, 23.8];
  const MOVE = 0.6;

  // Beat 1: one payment lock
  const WIN_AT = 1.1; // the first request's nose reaches the gate
  const LOCK_AT = 1.12; // the gate snaps shut
  const PAID_AT = 1.24;
  // Beat 2: balanced ledger
  const POST = [5.55, 6.2];
  const GROW = [6.2, 8.8];
  const BAL = 8.8;
  // Beat 3: safe retry
  const SEND_A = [9.8, 10.5];
  const REPLY = [11.4, 11.72];
  const SEND_B = [11.95, 12.55];
  const BACK = [12.85, 13.45];
  const DONE = 13.5;
  // Beat 4: sealed history
  const SLIDE_IN = 14.62;
  const SWEEP = [15.25, 16.05];
  const RESOLVE = 16.6;

  /* ------------------------------------------------------------------ layout */

  // Beat 1
  const G = { x: 404, top: 84, bottom: 304, right: 468 };
  const laneY = (i) => 104 + i * 30;
  const MID = laneY(3);
  const PKT_W = 30;
  const FROM_NOSE = PAD + PKT_W;
  const STOP_NOSE = G.x - 7;
  const PKTS = [{ lane: 3, hit: WIN_AT, travel: 0.95, win: true }];
  for (let k = 0; k < 49; k++) {
    const wave = Math.floor(k / 7);
    PKTS.push({ lane: ((k % 7) * 3 + wave) % 7, hit: 1.42 + wave * 0.36 + 0.12 * H(k), travel: 0.78 + 0.28 * H(k + 50) });
  }
  const STATS = [[48, 'Paid', 'paidN'], [296, 'Blocked', 'blockedN'], [544, 'Extra charged', 'extraN']];

  // Beat 2
  const NODE = { top: 40, w: 250, h: 132 };
  const BEAM = { x: PAD + NODE.w, w: INNER - 2 * NODE.w, y: NODE.top + NODE.h / 2 };
  const AXIS = 420;
  const BAR_Y = 352;
  const HALF = 368;

  // Beat 3
  const R = { a: 150, b: 258, edge: 510, vault: 530, from: 236, to: 496, drop: 330 };

  // Beat 4
  const ROWS = [[84, 'Funds locked', '₹45,000 · 12:40'], [196, 'Brief approved', 'Client · 12:51']];
  const SPOT = { x: 28, top: 308, w: 784, h: 132 };
  const SHIELD = { w: 92, h: 104, top: 128 };

  /* ------------------------------------------------------------------ markup */

  const lockIcon = (id) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path data-id="${id}" d="M8 11V7.6a4 4 0 0 1 8 0V11"/><rect x="5" y="11" width="14" height="9.5" rx="2.4" fill="currentColor"/></svg>`;
  const tick = (id, size, stroke, color = '#05231A') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"><path ${id ? `data-id="${id}" pathLength="1" stroke-dasharray="1 2"` : ''} d="M5 12.5l4.7 4.7L19.5 7.3"/></svg>`;
  const ok = (drawId) => `<i class="ok">${tick(drawId, 15, 3.6)}</i>`;
  const ring = (id) => `<div class="ring" data-id="${id}"></div>`;

  const camera = document.getElementById('camera');
  camera.insertAdjacentHTML('beforeend', `
    <div class="card" data-id="lockCard">
      <div class="abs muted" style="left:${PAD}px;top:36px">50 clicks at once</div>
      <div class="abs muted" style="left:${G.right}px;top:36px">Milestone #1</div>
      ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<div class="track" style="left:${PAD}px;top:${laneY(i) - 1}px;width:${G.x - 12 - PAD}px"></div>`).join('')}
      <div class="gglow" data-id="gglow" style="left:${G.x - 70}px;top:${G.top - 20}px;width:140px;height:${G.bottom - G.top + 40}px"></div>
      ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<div class="spark" data-id="spark${i}" style="left:${G.x - 12}px;top:${laneY(i) - 10}px"></div>`).join('')}
      ${PKTS.map((k, i) => `<i class="pkt${k.win ? ' win' : ''}" data-id="p${i}" style="top:${laneY(k.lane) - 4}px"></i>`).join('')}
      <div class="gate" data-id="gateTop" style="left:${G.x - 3}px;top:${G.top}px"></div>
      <div class="gate" data-id="gateBot" style="left:${G.x - 3}px"></div>
      ${ring('gateRing')}
      <div class="abs" data-swap="gate" style="left:${G.x - 100}px;top:316px;width:200px;height:30px">
        <div class="abs row mid muted" data-id="gateOpen" style="left:0;width:200px">Open</div>
        <div class="abs row mid" data-id="gateLocked" style="left:0;width:200px;gap:8px;color:${C.lilac}">${lockIcon('shackle')}Locked</div>
      </div>
      <div class="paidglow" data-id="paidGlow" style="left:${G.right - 60}px;top:96px;width:400px;height:190px"></div>
      <div class="abs hero" data-id="amount1" style="left:${G.right - 3}px;top:126px;font-size:68px;line-height:80px">${rupees(AMOUNT)}</div>
      <div class="abs" data-swap="paid" style="left:${G.right}px;top:216px;width:320px;height:30px">
        <div class="abs muted" data-id="waiting" style="left:0">Waiting</div>
        <div class="abs row" data-id="paid" style="left:0;color:${C.mint}">${ok('paidDraw')}Paid · 1 payment</div>
      </div>
      <div class="hairline" style="top:356px"></div>
      ${STATS.map(([x, label, id]) => `
        <div class="abs muted" style="left:${x}px;top:376px">${label}</div>
        <div class="abs stat" data-id="${id}" style="left:${x - 2}px;top:408px"></div>`).join('')}
    </div>

    <div class="card" data-id="ledgerCard">
      ${[['vault', PAD, 'Escrow vault', 'Out', C.rose], ['free', PAD + INNER - NODE.w, 'Freelancer', 'In', C.mint]].map(([id, x, label, side, color]) => `
        <div class="tile" data-id="${id}Node" style="left:${x}px;top:${NODE.top}px;width:${NODE.w}px;height:${NODE.h}px">
          <div class="abs muted" style="left:22px;top:18px">${label}</div>
          <div class="abs" style="right:22px;top:18px;font-weight:600;color:${color}">${side}</div>
          <div class="abs stat" data-id="${id}Amt" style="left:20px;top:60px;font-size:40px;line-height:48px"></div>
        </div>`).join('')}
      <div class="beam" style="left:${BEAM.x}px;top:${BEAM.y - 20}px;width:${BEAM.w}px">
        <div class="wire" style="width:100%;background:rgba(255,255,255,0.12)"></div>
        <div class="wire" data-id="wire" style="background:linear-gradient(to right, ${C.indigo}, ${C.emerald}) 0 0 / ${BEAM.w}px 2px no-repeat"></div>
        ${[0, 1, 2].map((i) => `<div class="comet" data-id="comet${i}"></div>`).join('')}
      </div>
      <div class="hairline" style="top:210px"></div>
      <div class="abs muted" style="left:${PAD}px;top:234px">Total out</div>
      <div class="abs muted" style="right:${PAD}px;top:234px">Total in</div>
      <div class="abs stat" data-id="outVal" style="left:${PAD - 2}px;top:266px"></div>
      <div class="abs stat" data-id="inVal" style="right:${PAD}px;top:266px"></div>
      <div class="abs" style="left:${PAD}px;top:${BAR_Y}px;width:${INNER}px;height:12px;border-radius:6px;background:#232330"></div>
      <div class="fill" data-id="outFill" style="top:${BAR_Y}px;background:${C.slate}"></div>
      <div class="fill" data-id="inFill" style="top:${BAR_Y}px;left:${AXIS + 4}px;background:${C.emerald}"></div>
      ${ring('knobRing')}
      <div class="knob" data-id="knob" style="left:${AXIS - 11}px;top:${BAR_Y - 5}px"></div>
      <div class="abs" data-swap="ledger" style="left:0;top:412px;width:840px;height:30px">
        <div class="center muted" data-id="posting">Posting both sides</div>
        <div class="center row mid" data-id="balanced" style="font-weight:500">${ok('balancedDraw')}₹0 drift · Books balanced</div>
      </div>
    </div>

    <div class="card" data-id="retryCard">
      <div class="abs muted" style="left:${PAD}px;top:36px">Your app</div>
      <div class="abs muted" style="left:${R.vault}px;top:36px">Escrow vault</div>
      <div class="abs" style="left:${R.edge - 1}px;top:92px;width:2px;height:212px;background:rgba(255,255,255,0.14)"></div>
      ${[['a', R.a, '1st try', C.mint], ['b', R.b, 'Retry', C.lilac]].map(([k, y, label, color]) => `
        <div class="abs muted" style="left:${PAD}px;top:${y - 15}px">${label}</div>
        <div class="track" style="left:140px;top:${y - 1}px;width:${R.edge - 140}px;background:rgba(255,255,255,0.08)"></div>
        <div class="abs" data-id="edge${k}" style="left:${R.edge - 2}px;top:${y - 28}px;width:4px;height:56px;border-radius:2px;background:${color}"></div>
        ${ring(`hit${k}`)}`).join('')}
      <div class="abs" data-id="cut" style="left:${R.drop - 14}px;top:${R.a - 2}px;width:28px;height:4px;background:#14141D"></div>
      ${ring('drop0')}${ring('drop1')}
      <div class="packet" data-id="reply" style="top:${R.a}px"><i class="dot" data-id="replyDot"></i></div>
      ${['a', 'b'].map((k) => `
        <div class="packet" data-id="pkt${k}" style="top:${k === 'a' ? R.a : R.b}px">
          <i class="dot" data-id="dot${k}" style="background:#E0E7FF;box-shadow:0 0 0 4px rgba(99,102,241,0.35),0 0 18px 4px rgba(99,102,241,0.45)"></i>
          <span class="tag" data-id="tag${k}">Key #8f2a</span>
        </div>`).join('')}
      <div class="abs" data-id="lost" style="left:140px;top:${R.a + 12}px;color:${C.amber}">Connection lost · retrying…</div>
      <div class="abs title" data-id="paidA" style="left:${R.vault}px;top:${R.a - 36}px">Paid ${rupees(AMOUNT)}</div>
      <div class="abs" data-id="savedA" style="left:${R.vault}px;top:${R.a + 2}px;color:${C.mint}">Receipt saved</div>
      <div class="abs" data-id="sameB" style="left:${R.vault}px;top:${R.b - 34}px;font-weight:500;color:${C.lilac}">Same key recognized</div>
      <div class="packet" data-id="rcpt" style="top:${R.b}px">
        <i class="dot" data-id="rcptDot" style="background:#D1FAE5;box-shadow:0 0 0 4px rgba(16,185,129,0.35),0 0 18px 4px rgba(16,185,129,0.4)"></i>
        <span class="rtag" data-id="rcptTag">Receipt · ${rupees(AMOUNT)}</span>
      </div>
      ${ring('caught')}
      <div class="hairline" style="top:330px"></div>
      <div class="abs muted" style="left:${PAD}px;top:352px">Total charged</div>
      <div class="abs hero" data-id="charged" style="left:${PAD - 3}px;top:380px;font-size:64px;line-height:72px"></div>
      <div class="abs" data-swap="retry" style="right:${PAD}px;top:402px;width:460px;height:30px">
        <div class="abs muted" data-id="awaiting" style="right:0">Waiting for a reply</div>
        <div class="abs row end" data-id="replayed" style="right:0;color:${C.mint};font-weight:500">${ok('replayDraw')}Replayed · ₹0 extra charged</div>
      </div>
    </div>

    <div class="card" data-id="sealCard">
      <div class="abs" data-id="list" style="inset:0">
        <div class="abs muted" style="left:${PAD}px;top:36px">Milestone #1 · audit trail</div>
        ${ROWS.map(([top, title, meta]) => `
          <div class="abs title" style="left:${PAD}px;top:${top + 20}px">${title}</div>
          <div class="abs muted" style="left:${PAD}px;top:${top + 58}px">${meta}</div>
          <div class="abs row" style="right:${PAD}px;top:${top + 22}px;color:${C.mint}">${tick('', 22, 2.6, C.mint)}Intact</div>`).join('')}
        <div class="hairline" style="top:190px"></div>
        <div class="abs" data-id="row2" style="inset:0">
          <div class="spot" data-id="spot" style="left:${SPOT.x}px;top:${SPOT.top}px;width:${SPOT.w}px;height:${SPOT.h}px"><div class="sweep" data-id="sweep"></div></div>
          <div class="abs title" style="left:${PAD}px;top:${SPOT.top + 24}px">landing-v3.fig</div>
          <div class="abs muted" style="left:${PAD}px;top:${SPOT.top + 66}px">Aarav Mehta · 13:02</div>
          <div class="abs num" data-id="fp" style="right:${PAD}px;top:${SPOT.top + 26}px">sha256: a9f4…c82e</div>
          <div class="abs" data-swap="seal" style="right:${PAD}px;top:${SPOT.top + 66}px;width:300px;height:30px">
            <div class="abs muted" data-id="checking" style="right:0">Checking…</div>
            <div class="abs row end" data-id="intact" style="right:0;color:${C.mint};font-weight:500">${ok('intactDraw')}Intact</div>
          </div>
        </div>
      </div>
      ${ring('shieldRing')}
      <svg class="abs" data-id="shield" style="left:${420 - SHIELD.w / 2}px;top:${SHIELD.top}px" width="${SHIELD.w}" height="${SHIELD.h}" viewBox="0 0 92 104">
        <defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34D399"/><stop offset="1" stop-color="#059669"/></linearGradient></defs>
        <path d="M46 3L83 17V50C83 76 67 92 46 101C25 92 9 76 9 50V17Z" fill="url(#sg)"/>
        <path d="M46 3L83 17V50C83 76 67 92 46 101C25 92 9 76 9 50V17Z" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.5"/>
        <path data-id="shieldDraw" pathLength="1" stroke-dasharray="1 2" d="M30 52L41.5 63.5L63 41" fill="none" stroke="#04261A" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <div class="center" data-id="headline" style="top:264px;font-size:44px;line-height:52px;font-weight:600;letter-spacing:-0.03em">Every rupee accounted for</div>
      <div class="center muted" data-id="footer" style="top:334px;font-size:24px">Locked · Balanced · Sealed</div>
    </div>
  `);

  const $ = {};
  camera.querySelectorAll('[data-id]').forEach((el) => { $[el.dataset.id] = el; });
  const pill = document.getElementById('pill');
  const dot = pill.querySelector('.dot');

  /* ----------------------------------------------------------------- helpers */

  /** Two labels trade places. Their opacities always add up to 1, so the spot is never blank. */
  const swap = (before, after, t, at, dy = 12) => {
    const fade = seg(t, at, at + 0.16, ease.linear);
    const slide = seg(t, at, at + 0.35);
    pose(before, { y: -dy * slide, o: 1 - fade });
    pose(after, { y: dy * (1 - slide), o: fade });
  };
  const arrive = (el, t, at, y = 14) => pose(el, { y: y * (1 - seg(t, at, at + 0.4)), o: seg(t, at, at + 0.2, ease.linear) });
  /** Draws a check stroke. The round cap would flash as a dot at p = 0, so it fades in with the first few percent. */
  const drawCheck = (el, p) => {
    el.style.strokeDashoffset = (1 - p).toFixed(4);
    el.style.opacity = Math.min(1, p * 5).toFixed(4);
  };
  /** A ring that grows by size, not by scale, so its stroke stays crisp all the way out. */
  const burst = (el, t, at, [x, y], [r0, r1], color, dur = 0.4, peak = 0.8) => {
    const live = t > at - 1e-6 && t < at + dur;
    const p = live ? seg(t, at, at + dur, ease.soft) : 0;
    const r = live ? lerp(r0, r1, p) : 0;
    Object.assign(el.style, { left: `${(x - r).toFixed(2)}px`, top: `${(y - r).toFixed(2)}px`, width: `${(2 * r).toFixed(2)}px`, height: `${(2 * r).toFixed(2)}px`, borderColor: color });
    pose(el, { o: live ? peak * (1 - seg(t, at, at + dur, ease.linear)) : 0 });
  };
  /** Like Lib.mix, but returns #RRGGBB so the result can be mixed again. */
  const mixHex = (a, b, p) => `#${mix(a, b, p).slice(4, -1).split(',').map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`;
  const show = (el, o) => {
    el.style.opacity = clamp(o).toFixed(4);
    el.style.visibility = o <= 0.0005 ? 'hidden' : 'inherit';
  };
  /** 1 at the moment, fading to 0 over `dur`; 0 before it. */
  const decay = (t, at, dur) => (t < at ? 0 : 1 - seg(t, at, at + dur, ease.linear));

  /* -------------------------------------------------------------- pill track */

  const PILL = [
    [ENTER[0], 'One payment lock', C.dotIndigo],
    [ENTER[1], 'Balanced ledger', C.dotIndigo],
    [ENTER[2], 'Safe retry', C.dotIndigo],
    [ENTER[3], 'Sealed history', C.dotIndigo],
    [RESOLVE + 0.1, 'Protected', C.mint],
    [ENTER[4], 'One payment lock', C.dotIndigo],
  ].map(([at, text, color]) => {
    const el = document.createElement('span');
    el.className = 'label';
    el.textContent = text;
    pill.append(el);
    return { at, text, color, el };
  });
  let pillWidths = [];

  const renderPill = (t) => {
    let i = PILL.length - 1;
    while (PILL[i].at > t) i--;
    const now = PILL[i];
    const from = Math.max(0, i - 1);
    // A narrowing pill waits for the old label to fade, a widening one opens ahead of the new label.
    const wait = pillWidths[i] < pillWidths[from] ? 0.06 : 0;
    const w = lerp(pillWidths[from], pillWidths[i], seg(t, now.at + wait, now.at + wait + 0.3, wait ? ease.inOut : ease.out));
    pill.style.width = `${w.toFixed(2)}px`;
    pill.style.left = `${(480 - w / 2).toFixed(2)}px`;
    PILL.forEach((s) => pose(s.el, { o: 0 }));
    if (i) swap(PILL[from].el, now.el, t, now.at, 22);
    else pose(now.el, {});
    dot.style.background = mix(PILL[from].color, now.color, seg(t, now.at, now.at + 0.3, ease.linear));
  };

  /* ------------------------------------------------------------------ camera */

  // Push-ins: [ramp in from, to, ramp out from, to], extra scale, and the point the lens holds on to. They never overlap.
  const PUSH = [
    [[0.3, 1.2, 3.7, 4.6], 0.04, () => [CARD.x + G.x, CARD.y + MID]],
    [[5.6, 6.5, 8.7, 9.5], 0.03, () => [CARD.x + AXIS, CARD.y + 300]],
    [[10.0, 10.9, 13.5, 14.3], 0.035, (t) => [CARD.x + R.edge, CARD.y + lerp(R.a, R.b, seg(t, 11.6, 12.4, ease.inOut))]],
    [[14.8, 15.5, RESOLVE - 0.05, 17.35], 0.04, () => [CARD.x + 420, CARD.y + SPOT.top + SPOT.h / 2]],
  ];
  const renderCamera = (t) => {
    const [times, zoom, focus] = PUSH.find(([p]) => t < p[3]) ?? PUSH[0];
    const [x, y] = focus(t);
    const s = 1 + zoom * pulse(t, times);
    camera.style.transform = s === 1 ? 'none' : `translate(${((1 - s) * x).toFixed(3)}px,${((1 - s) * y).toFixed(3)}px) scale(${s.toFixed(5)})`;
  };

  /* ------------------------------------------------------------------ scenes */

  const renderLock = (t) => {
    // Requests race in. The first clears the open gate; every later one stops against it.
    let impact = 0;
    const sparks = [0, 0, 0, 0, 0, 0, 0];
    let blocked = 0;
    PKTS.forEach((k, i) => {
      const el = $[`p${i}`];
      const begin = k.hit - k.travel;
      const p = (t - begin) / k.travel;
      const enter = seg(t, begin, begin + 0.12, ease.linear);
      let nose;
      let o;
      let sx = 1;
      if (k.win) {
        nose = lerp(FROM_NOSE, G.x, p);
        o = enter * (1 - seg(t, WIN_AT + 0.04, WIN_AT + 0.18, ease.linear));
      } else {
        nose = lerp(FROM_NOSE, STOP_NOSE, clamp(p));
        sx = 1 - 0.7 * seg(t, k.hit, k.hit + 0.24);
        o = enter * (1 - seg(t, k.hit + 0.03, k.hit + 0.26, ease.linear));
        const d = decay(t, k.hit, 0.3);
        impact = Math.max(impact, d);
        sparks[k.lane] = Math.max(sparks[k.lane], d);
        if (t >= k.hit) blocked++;
      }
      el.style.transform = `translate(${nose.toFixed(2)}px,0)${sx === 1 ? '' : ` scale(${sx.toFixed(4)},1)`}`;
      show(el, o);
    });
    sparks.forEach((v, i) => show($[`spark${i}`], 0.95 * v));

    // The gate closes on a stiff spring the moment the first request is through.
    const gap = Math.max(0, 36 * (1 - spring(t, LOCK_AT, 34, 0.5)));
    const locked = seg(t, LOCK_AT, LOCK_AT + 0.2, ease.linear);
    const color = mix(mixHex('#4A4A62', C.lilac, locked), '#FFFFFF', 0.4 * impact);
    Object.assign($.gateTop.style, { height: `${(MID - gap / 2 - G.top).toFixed(2)}px`, background: color });
    Object.assign($.gateBot.style, { top: `${(MID + gap / 2).toFixed(2)}px`, height: `${(G.bottom - MID - gap / 2).toFixed(2)}px`, background: color });
    show($.gglow, 0.18 + 0.4 * locked + 0.35 * impact);
    burst($.gateRing, t, WIN_AT, [G.x, MID], [10, 64], C.mint, 0.42);
    swap($.gateOpen, $.gateLocked, t, LOCK_AT + 0.04);
    $.shackle.setAttribute('transform', `translate(0 ${(-3 * (1 - spring(t, LOCK_AT + 0.04, 26, 0.6))).toFixed(3)})`);

    // The payment lands once, on the right.
    const lit = seg(t, PAID_AT - 0.04, PAID_AT + 0.24, ease.linear);
    $.amount1.style.color = mix(C.dim, '#FFFFFF', lit);
    show($.paidGlow, 0.25 * lit + 0.75 * pulse(t, [PAID_AT - 0.04, PAID_AT + 0.16, PAID_AT + 0.3, PAID_AT + 1.4]));
    swap($.waiting, $.paid, t, PAID_AT);
    drawCheck($.paidDraw, seg(t, PAID_AT + 0.1, PAID_AT + 0.4, ease.inOut));

    $.paidN.textContent = t >= PAID_AT ? '1' : '0';
    $.paidN.style.color = mix('#FFFFFF', C.mint, seg(t, PAID_AT, PAID_AT + 0.3, ease.linear));
    $.blockedN.textContent = String(blocked);
    $.extraN.textContent = rupees(0);
    $.extraN.style.color = mix('#FFFFFF', C.mint, seg(t, 3.85, 4.25, ease.inOut));
  };

  const renderLedger = (t) => {
    // One entry, written to both sides at once.
    const posted = Math.round(AMOUNT * seg(t, ...POST, ease.inOut));
    $.vaultAmt.textContent = posted ? `−${rupees(posted)}` : rupees(0);
    $.freeAmt.textContent = posted ? `+${rupees(posted)}` : rupees(0);
    const p = seg(t, POST[0], POST[1] + 0.2, ease.linear);
    $.vaultNode.style.boxShadow = `inset 0 0 0 1px ${mix('#26262F', '#7A5462', p)}`;
    $.freeNode.style.boxShadow = `inset 0 0 0 1px ${mix('#26262F', '#1F6B52', p)}`;

    $.wire.style.width = `${(BEAM.w * seg(t, 5.45, 5.9, ease.soft)).toFixed(2)}px`;
    // Three comets cycle along the beam, staggered by a third of a lap. No new lap starts after 9.0s.
    [0, 1, 2].forEach((i) => {
      const start = 5.45 + 0.3 * i;
      const laps = (t - start) / 0.9;
      const lap = Math.floor(laps);
      const q = laps - lap;
      const live = laps >= 0 && start + lap * 0.9 <= 9.0;
      pose($[`comet${i}`], { x: lerp(-70, BEAM.w - 70, q), o: live ? Math.min(1, q / 0.15, (1 - q) / 0.15) : 0 });
    });

    // Totals grow in lockstep from the centre: out to the left, in to the right.
    const g = seg(t, ...GROW, ease.inOut);
    const total = Math.round(AMOUNT * g);
    $.outVal.textContent = rupees(total);
    $.inVal.textContent = rupees(total);
    const w = HALF * g;
    Object.assign($.outFill.style, { left: `${(AXIS - 4 - w).toFixed(2)}px`, width: `${w.toFixed(2)}px` });
    $.inFill.style.width = `${w.toFixed(2)}px`;

    const done = seg(t, BAL, BAL + 0.2, ease.linear);
    const growing = seg(t, GROW[0], GROW[0] + 0.3, ease.linear);
    $.knob.style.background = mix(mixHex('#2A2A3A', C.lilac, growing), C.emerald, done);
    $.knob.style.boxShadow = `0 0 0 5px ${rgba('#14141D', 1)}, 0 0 0 6px ${mix('#3A3A4C', '#1F6B52', done)}`;
    pose($.knob, { s: 1 + 0.3 * pulse(t, [BAL, BAL + 0.1, BAL + 0.16, BAL + 0.5]) });
    burst($.knobRing, t, BAL, [AXIS, BAR_Y + 6], [14, 64], C.mint, 0.5);

    swap($.posting, $.balanced, t, BAL + 0.04);
    $.balanced.style.color = mix(C.mint, '#A7F3D0', seg(t, BAL + 0.35, BAL + 0.9, ease.inOut));
    drawCheck($.balancedDraw, seg(t, BAL + 0.14, BAL + 0.44, ease.inOut));
  };

  const renderRetry = (t) => {
    // First attempt: the key goes in, the payment is made, the receipt is kept.
    const a = seg(t, ...SEND_A, ease.glide);
    pose($.pkta, { x: lerp(R.from, R.to, a) });
    show($.dota, seg(t, SEND_A[0], SEND_A[0] + 0.15, ease.linear) * (1 - seg(t, SEND_A[1], SEND_A[1] + 0.12, ease.linear)));
    show($.taga, seg(t, SEND_A[0], SEND_A[0] + 0.15, ease.linear) * (1 - seg(t, SEND_A[1] + 0.02, SEND_A[1] + 0.2, ease.linear)));
    burst($.hita, t, SEND_A[1], [R.edge, R.a], [8, 46], C.mint, 0.4);
    show($.edgea, pulse(t, [SEND_A[1] - 0.02, SEND_A[1] + 0.06, SEND_A[1] + 0.4, SEND_A[1] + 0.8]));
    arrive($.paidA, t, SEND_A[1] + 0.1);
    arrive($.savedA, t, SEND_A[1] + 0.35);
    $.charged.textContent = rupees(Math.round((AMOUNT * seg(t, SEND_A[1] + 0.1, SEND_A[1] + 0.5)) / 100) * 100);

    // The reply never reaches the app.
    const r = seg(t, ...REPLY, ease.linear);
    pose($.reply, { x: lerp(R.to, R.drop, r) });
    $.replyDot.style.background = mix('#D1FAE5', C.amber, seg(t, REPLY[1] - 0.1, REPLY[1], ease.linear));
    show($.replyDot, seg(t, REPLY[0], REPLY[0] + 0.08, ease.linear) * (1 - seg(t, REPLY[1] - 0.02, REPLY[1] + 0.1, ease.linear)));
    burst($.drop0, t, REPLY[1], [R.drop, R.a], [6, 40], C.amber, 0.4);
    burst($.drop1, t, REPLY[1] + 0.14, [R.drop, R.a], [6, 40], C.amber, 0.4, 0.6);
    show($.cut, seg(t, REPLY[1], REPLY[1] + 0.12, ease.linear));
    arrive($.lost, t, REPLY[1] + 0.06);
    $.lost.style.color = mix(C.amber, '#8A7440', seg(t, DONE, DONE + 0.5, ease.inOut));

    // The retry carries the same key. The vault knows it and sends the first receipt back.
    const b = seg(t, ...SEND_B, ease.glide);
    pose($.pktb, { x: lerp(R.from, R.to, b) });
    show($.dotb, seg(t, SEND_B[0], SEND_B[0] + 0.15, ease.linear) * (1 - seg(t, SEND_B[1], SEND_B[1] + 0.12, ease.linear)));
    show($.tagb, seg(t, SEND_B[0], SEND_B[0] + 0.15, ease.linear) * (1 - seg(t, SEND_B[1] + 0.02, SEND_B[1] + 0.2, ease.linear)));
    burst($.hitb, t, SEND_B[1], [R.edge, R.b], [8, 46], C.lilac, 0.4);
    show($.edgeb, pulse(t, [SEND_B[1] - 0.02, SEND_B[1] + 0.06, BACK[0] + 0.2, BACK[0] + 0.6]));
    arrive($.sameB, t, SEND_B[1] + 0.08);

    const back = seg(t, ...BACK, ease.glide);
    pose($.rcpt, { x: lerp(R.to, R.from, back), o: seg(t, BACK[0], BACK[0] + 0.15, ease.linear) });
    burst($.caught, t, BACK[1], [R.from, R.b], [8, 44], C.mint, 0.42);

    swap($.awaiting, $.replayed, t, DONE);
    drawCheck($.replayDraw, seg(t, DONE + 0.1, DONE + 0.4, ease.inOut));
    $.replayed.style.color = mix(C.mint, '#A7F3D0', seg(t, DONE + 0.35, DONE + 0.9, ease.inOut));
  };

  const renderSeal = (t) => {
    // The new delivery slides up into the trail, then a beam reads it and locks its fingerprint.
    const inP = seg(t, SLIDE_IN, SLIDE_IN + 0.5);
    pose($.row2, { y: 36 * (1 - inP), o: seg(t, SLIDE_IN, SLIDE_IN + 0.25, ease.linear) });
    const sweep = seg(t, ...SWEEP, ease.inOut);
    const head = lerp(0, SPOT.w + 160, sweep);
    pose($.sweep, { x: head - 160, o: t < SWEEP[0] || t > SWEEP[1] + 0.3 ? 0 : 1 - seg(t, SWEEP[1], SWEEP[1] + 0.3, ease.linear) });
    const sealed = seg(t, SWEEP[1] - 0.1, SWEEP[1] + 0.3, ease.linear);
    $.spot.style.background = mix('#191923', '#15241F', sealed);
    $.spot.style.boxShadow = `inset 0 0 0 1px ${mix('#33334A', '#1F7A5C', sealed)}`;
    // The fingerprint sits at the right of the row and lights as the beam's head passes it.
    $.fp.style.color = mix('#52525B', C.ink2, clamp((head - (SPOT.w - 250)) / 220));
    swap($.checking, $.intact, t, SWEEP[1] + 0.02);
    drawCheck($.intactDraw, seg(t, SWEEP[1] + 0.12, SWEEP[1] + 0.42, ease.inOut));

    // The trail steps back and the shield comes forward.
    pose($.list, { y: -24 * seg(t, RESOLVE, RESOLVE + 0.4, ease.inOut), o: 1 - seg(t, RESOLVE, RESOLVE + 0.22, ease.linear) });
    const rise = RESOLVE + 0.24;
    pose($.shield, { s: 0.72 + 0.28 * spring(t, rise, 16, 0.62), o: seg(t, rise, rise + 0.16, ease.linear) });
    drawCheck($.shieldDraw, seg(t, rise + 0.16, rise + 0.48, ease.inOut));
    burst($.shieldRing, t, rise + 0.22, [420, SHIELD.top + SHIELD.h / 2], [54, 118], C.mint, 0.55, 0.55);
    arrive($.headline, t, RESOLVE + 0.42);
    arrive($.footer, t, RESOLVE + 0.56);
  };

  /* -------------------------------------------------------------- card stack */

  // Each card enters, recedes when the next one enters, and is gone when the one after that enters.
  const SCENES = [
    [$.lockCard, renderLock],
    [$.ledgerCard, renderLedger],
    [$.retryCard, renderRetry],
    [$.sealCard, renderSeal],
  ];
  const renderStack = (t) => SCENES.forEach(([card, render], i) => {
    const [start, next, after] = ENTER.slice(i, i + 3);
    // Local time: a card seen again across the loop point keeps counting from its own entrance.
    const s = t < start ? t + DURATION : t >= start + DURATION ? t - DURATION : t;
    const enter = seg(s, start, start + MOVE, ease.stack);
    const back = seg(s, next, next + MOVE, ease.stack);
    const gone = seg(s, after, after + 0.1, ease.linear); // clears before the next card turns translucent
    card.style.zIndex = s < next ? 3 : s < after ? 2 : 1;
    pose(card, {
      y: 600 * (1 - enter) - 44 * back,
      s: 1 - 0.1 * back,
      o: s >= start && gone < 1 ? lerp(lerp(1, 0.34, back), 0, gone) : 0,
    });
    render(s);
  });

  /* -------------------------------------------------------------------- main */

  const drawFrame = (t) => {
    renderStack(t);
    renderPill(t);
    renderCamera(t);
  };

  window.FILM = { duration: DURATION, fps: FPS, frames: DURATION * FPS };
  // Moments inside the film are used as they are: wrapping them would nudge 4.8 to 4.7999….
  window.renderAt = (seconds) => drawFrame(seconds >= 0 && seconds < DURATION ? seconds : ((seconds % DURATION) + DURATION) % DURATION);
  /** The film run to its very end without wrapping. check.mjs compares it with frame 0. */
  window.renderEnd = () => drawFrame(DURATION);

  /** Resolves once Inter is loaded and the labels are measured. */
  window.ready = (async () => {
    const faces = await document.fonts.load('600 28px Inter', '₹0 A');
    if (!faces.length || faces[0].status !== 'loaded') throw new Error('Inter did not load');
    pillWidths = PILL.map((p) => 42 + p.el.getBoundingClientRect().width + 24);
    const q = new URLSearchParams(location.search).get('t');
    window.renderAt(q === null ? 0 : Number(q));
  })();
})();
