/*
 * The storyboard. window.renderAt(t) draws second t of a 22.0 s loop from nothing but t.
 * Five cards share one size and one spot. Each new card glides up from below while the last one
 * recedes behind it, so renderAt(22) lands exactly on renderAt(0).
 */
(() => {
  const { lerp, ease, seg, spring, pulse, mix, rgba, bezierPoint, pose, hms } = window.Lib;

  const DURATION = 22;
  const FPS = 30;
  const C = {
    ink: '#FFFFFF', ink3: '#9CA3AF', idle: '#20202C',
    indigo: '#6366F1', indigoInk: '#B9BBFF', emerald: '#10B981', emeraldDark: '#10271F', amber: '#F59E0B',
    dotIndigo: '#818CF8', dotEmerald: '#34D399', dotAmber: '#FBBF24',
  };
  const CARD = { x: 70, y: 358, w: 820, h: 600 };
  const BUTTON_Y = CARD.y + 505; // the middle of every primary button

  /* ------------------------------------------------------------------ markup */

  const icon = (paths, size) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24">${paths}</svg>`;
  const I = {
    lock: '<rect x="3.5" y="11" width="17" height="11" rx="2.5" fill="currentColor"/><path class="shackle" d="M7.5 14V7a4.5 4.5 0 0 1 9 0v4.5"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20.5h16"/>',
    file: '<path d="M14.5 2h-8A2.5 2.5 0 0 0 4 4.5v15A2.5 2.5 0 0 0 6.5 22h11a2.5 2.5 0 0 0 2.5-2.5v-12z"/><path d="M14 2.3V8h5.7"/>',
    check: '<path class="draw" pathLength="1" d="M5 12.5l4.7 4.7L19.5 7.3"/>',
  };
  const button = (id, label, sealed, ic) => `
    <div class="btn" data-id="${id}">
      <div class="face" data-id="${id}Face">${label}</div>
      <div class="face sealed" data-id="${id}Sealed">${icon(I[ic], 30)}${sealed}</div>
    </div>`;

  const camera = document.getElementById('camera');
  camera.insertAdjacentHTML('beforeend', `
    <div class="card" data-id="lockCard">
      <div class="center muted" style="top:150px;font-size:26px">Brand Identity</div>
      <div class="center hero" style="top:200px;font-size:90px">₹45,000</div>
      ${button('lock', 'Lock in Escrow', 'Locked in vault', 'lock')}
    </div>

    <div class="card" data-id="termsCard">
      ${[['₹45,000', 'Held in escrow'], ['72 hours', 'Review window'], ['₹0 fee', '100% to freelancer']].map(([big, small], i) => `
        <div class="term" data-id="term${i}" style="top:${42 + i * 172}px"><b>${big}</b><span>${small}</span></div>`).join('')}
      <div class="hairline" style="top:214px"></div>
      <div class="hairline" style="top:386px"></div>
      <div class="abs" data-id="accent" style="left:24px;top:96px;width:3px;height:64px;border-radius:2px;background:${C.indigo}"></div>
    </div>

    <div class="card" data-id="deliverCard">
      <div class="abs" style="left:52px;top:48px;font-weight:600">Priya Nair <span class="muted" style="font-weight:400">· Deliver</span></div>
      <svg class="abs" style="left:52px;top:112px" width="716" height="318">
        <rect data-id="zoneFill" x="1" y="1" width="714" height="316" rx="20"/>
        <rect data-id="zoneDash" x="1" y="1" width="714" height="316" rx="20" fill="none" stroke-width="2" stroke-dasharray="10 10"/>
      </svg>
      <div class="center muted" data-id="zoneHint" style="top:217px;display:grid;justify-items:center;gap:20px">${icon(I.upload, 48)}<span>Drop file here</span></div>
      <div class="abs row" data-id="sealed" style="left:0;top:288px;width:820px;justify-content:center;gap:10px;font-weight:600;color:var(--emerald-ink)">${icon(I.check, 30)}File sealed</div>
      ${button('submit', 'Submit milestone', 'Submitted', 'check')}
      <div class="file" data-id="file"><span style="color:${C.indigoInk}">${icon(I.file, 32)}</span><b>brand-v3.fig</b><span class="muted">8.2 MB</span></div>
    </div>

    <div class="card" data-id="protectCard">
      <div class="layer" data-id="timerBeat">
        <div class="center hero" data-id="timer" style="top:190px;font-size:98px;line-height:108px;color:${C.indigoInk}"></div>
        <div class="abs" style="left:180px;top:324px;width:460px;height:4px;border-radius:2px;background:rgba(255,255,255,0.1);overflow:hidden"><div data-id="timerBar" style="height:4px;border-radius:2px;background:${C.indigo}"></div></div>
        <div class="center" style="top:362px;font-size:27px;line-height:36px;color:var(--ink-2)">Auto-releases if client stays silent</div>
      </div>
      <div class="layer" data-id="disputeBeat">
        <div class="abs" data-id="shield" style="left:374px;top:190px;color:${C.amber}">${icon(I.shield, 72)}</div>
        <div class="center" style="top:288px;font-size:56px;line-height:68px;font-weight:650;letter-spacing:-0.03em">Dispute freeze</div>
        <div class="center" style="top:372px;font-size:26px;color:var(--ink-2)">Arbitrator rules Release or Refund</div>
      </div>
    </div>

    <div class="card" data-id="payoutCard">
      <div class="abs row" data-id="ready" style="left:0;top:138px;width:820px;justify-content:center;gap:12px;font-size:24px"><span style="color:${C.indigoInk}">${icon(I.file, 28)}</span><span>brand-v3.fig <span class="muted">· Ready</span></span></div>
      ${button('approve', 'Approve &amp; release', 'Approved', 'check')}
      <div class="abs" data-id="tick" style="left:366px;top:118px;width:88px;height:88px;border-radius:44px;background:${C.emerald};display:grid;place-items:center;color:#05231A">${icon(I.check, 48)}</div>
      <div class="center hero" data-id="paid" style="top:238px;font-size:94px">₹45,000</div>
      <div class="center" data-id="paidTo" style="top:352px;font-size:30px;line-height:38px;font-weight:500">Paid to Priya Nair</div>
      <div class="center" data-id="footer" style="top:432px;font-size:24px;line-height:32px;color:#A1A1AA">₹0 fee · Ledger balanced</div>
    </div>

    <div class="ring" data-id="ring"></div>
    <div id="cursor"><svg width="46" height="67" viewBox="0 0 20 29"><path d="M0 0V23.2L5.35 18.1 8.9 26.6 13.3 24.75 9.8 16.5H17Z" fill="#0A0A0F" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg></div>
  `);

  const $ = {};
  camera.querySelectorAll('[data-id]').forEach((el) => { $[el.dataset.id] = el; });
  const pill = document.getElementById('pill');
  const dot = pill.querySelector('.dot');
  const cursor = document.getElementById('cursor');

  /* -------------------------------------------------------------- pill track */

  const PILL = [
    [-0.6, 'Lock funds', C.dotIndigo],
    [2.25, 'Locked in vault', C.dotEmerald],
    [4.65, 'Funds held', C.dotIndigo],
    [6.0, '72h review', C.dotIndigo],
    [7.3, 'Zero fee', C.dotIndigo],
    [8.5, 'Submit work', C.dotIndigo],
    [11.84, 'Submitted', C.dotEmerald],
    [13.0, '72h auto-release', C.dotIndigo],
    [14.9, 'Dispute shield', C.dotAmber],
    [16.8, 'Client approves', C.dotIndigo],
    [19.0, 'Payout settled', C.dotEmerald],
    [21.4, 'Lock funds', C.dotIndigo],
  ].map(([at, text, color]) => {
    const el = document.createElement('span');
    el.className = 'label';
    el.textContent = text;
    pill.append(el);
    return { at, text, color, el };
  });
  let pillWidths = [];
  /** Labels trade places over 160 ms. Their opacities always add up to 1, so the capsule is never empty. */
  const SWAP = 0.16;

  const renderPill = (t) => {
    let i = PILL.length - 1;
    while (PILL[i].at > t) i--;
    const now = PILL[i];
    const from = Math.max(0, i - 1);
    const p = seg(t, now.at, now.at + 0.5);
    // A narrowing pill waits for the old label to fade, a widening one opens ahead of the new label.
    const wait = pillWidths[i] < pillWidths[from] ? 0.06 : 0;
    const w = lerp(pillWidths[from], pillWidths[i], seg(t, now.at + wait, now.at + wait + 0.3, wait ? ease.inOut : ease.out));
    const swap = seg(t, now.at, now.at + SWAP, ease.linear);
    pill.style.width = `${w.toFixed(2)}px`;
    pill.style.left = `${(480 - w / 2).toFixed(2)}px`;
    PILL.forEach((s, k) => {
      if (k === i) pose(s.el, { y: lerp(14, 0, p), o: swap });
      else if (k === i - 1) pose(s.el, { y: lerp(0, -14, p), o: 1 - swap });
      else pose(s.el, { o: 0 });
    });
    dot.style.background = mix(PILL[from].color, now.color, seg(t, now.at, now.at + 0.3, ease.linear));
  };

  /* ------------------------------------------------------- cursor and camera */

  const CLICK = { lock: 2.1, submit: 11.8, approve: 18.1 };
  const RING = 0.22;
  const DRAG = [9.2, 10.6];
  const ON_BUTTON = [690, BUTTON_Y + 9];
  const FILE = { w: 400, h: 88, grab: [364, 62] }; // grab: where the cursor holds the chip
  const ZONE_MID = [CARD.w / 2, 271]; // in card coordinates
  const DROP = [CARD.x + ZONE_MID[0] - FILE.w / 2 + FILE.grab[0], CARD.y + ZONE_MID[1] - FILE.h / 2 + FILE.grab[1]];
  const AWAY = [900, 1290];

  // [start, end, from, control 1, control 2, to, easing]. The cursor always enters and leaves below the frame.
  const PATH = [
    [0.7, 1.9, AWAY, [880, 1100], [790, 940], ON_BUTTON, ease.glide],
    [2.7, 3.35, ON_BUTTON, [735, 975], [820, 1120], AWAY, ease.inOut],
    [DRAG[0], DRAG[1], [800, 1360], [830, 1060], [770, 800], DROP, ease.drag],
    [10.9, 11.6, DROP, [710, 675], [735, 780], ON_BUTTON, ease.glide],
    [12.2, 12.8, ON_BUTTON, [735, 975], [820, 1120], AWAY, ease.inOut],
    [17.0, 17.95, AWAY, [880, 1100], [790, 940], ON_BUTTON, ease.glide],
    [18.45, 19.05, ON_BUTTON, [735, 975], [820, 1120], AWAY, ease.inOut],
  ];

  const cursorAt = (t) => {
    let i = PATH.length - 1;
    while (i > 0 && PATH[i][0] > t) i--;
    const [a, b, p0, c1, c2, p1, e] = PATH[i];
    return bezierPoint(p0, c1, c2, p1, seg(t, a, b, e));
  };
  const pressed = (t, c) => Math.min(seg(t, c - 0.1, c, ease.inOut), 1 - seg(t, c + 0.06, c + 0.36));

  const renderCursor = (t) => {
    const [x, y] = cursorAt(t);
    const hold = Math.min(seg(t, 9.0, 9.1), 1 - seg(t, DRAG[1], DRAG[1] + 0.2));
    pose(cursor, { x, y, s: 1 - 0.12 * Math.max(hold, ...Object.values(CLICK).map((c) => pressed(t, c))), o: y < 1210 ? 1 : 0 });

    // The ring grows by size, not by scale, so its stroke stays 1.5px all the way out.
    const hit = Object.values(CLICK).find((c) => t > c - 1e-6 && t < c + RING); // 354 / 30 falls a rounding error short of 11.8
    const [rx, ry] = cursorAt(hit ?? 0);
    const r = hit === undefined ? 0 : lerp(10, 46, seg(t, hit, hit + RING, ease.soft));
    Object.assign($.ring.style, { left: `${rx - r}px`, top: `${ry - r}px`, width: `${2 * r}px`, height: `${2 * r}px` });
    pose($.ring, { o: hit === undefined ? 0 : 0.7 * (1 - seg(t, hit, hit + RING, ease.linear)) });
  };

  // Push-ins: [ramp in from, to, ramp out from, to], zoom, focus point. They never overlap.
  const PUSH = [
    [[1.65, 2.25, 2.75, 3.6], 0.035, [480, BUTTON_Y]],
    [[10.2, 10.75, 10.85, 11.4], 0.03, [480, CARD.y + ZONE_MID[1]]],
    [[11.42, 11.95, 12.05, 12.7], 0.035, [480, BUTTON_Y]],
    [[17.65, 18.25, 18.6, 19.5], 0.04, [480, BUTTON_Y]],
  ];
  const renderCamera = (t) => {
    const [times, zoom, [x, y]] = PUSH.find(([p]) => t < p[3]) ?? PUSH[0];
    camera.style.transformOrigin = `${x}px ${y}px`;
    camera.style.transform = `scale(${(1 + zoom * pulse(t, times)).toFixed(5)})`;
  };

  /* ------------------------------------------------------------- shared parts */

  const draw = (root, p) => {
    const path = root.querySelector('.draw');
    path.style.strokeDasharray = '1 2';
    path.style.strokeDashoffset = (1 - p).toFixed(4);
    path.style.opacity = Math.min(1, p * 5).toFixed(4); // the round cap would flash as a dot at p = 0
  };

  /** A primary button: indigo once `ready`, then a sealed dark-emerald state after its click. */
  const renderButton = (t, id, ready = 1) => {
    const at = CLICK[id];
    const seal = seg(t, at + 0.04, at + 0.5, ease.inOut);
    const el = $[id];
    el.style.background = seal > 0 ? mix(C.indigo, C.emeraldDark, seal) : mix(C.idle, C.indigo, ready);
    el.style.boxShadow = `inset 0 0 0 1px ${rgba(C.emerald, 0.42 * seal)}, inset 0 1px 0 rgba(255,255,255,${(0.16 * ready * (1 - seal)).toFixed(4)})`;
    pose(el, { s: 1 - 0.016 * pressed(t, at) });
    $[`${id}Face`].style.color = mix(C.ink3, C.ink, ready);
    // One crossfade, the labels sliding past each other: their opacities add up to 1, so the button is never blank.
    const swap = seg(t, at + 0.03, at + 0.19, ease.linear);
    const slide = seg(t, at + 0.03, at + 0.35);
    pose($[`${id}Face`], { y: -20 * slide, o: 1 - swap });
    // It arrives white and turns green with the button: emerald on indigo would be hard to read.
    $[`${id}Sealed`].style.color = mix(C.ink, C.dotEmerald, seal);
    pose($[`${id}Sealed`], { y: 20 * (1 - slide), o: swap });
  };

  /* ------------------------------------------------------------------ scenes */

  const renderLock = (t) => {
    renderButton(t, 'lock');
    $.lockSealed.querySelector('.shackle').style.transform = `translateY(${(-3.6 * (1 - spring(t, 2.5, 24, 0.6))).toFixed(3)}px)`;
  };

  const renderTerms = (t) => {
    const second = seg(t, 5.95, 6.35, ease.inOut);
    const third = seg(t, 7.25, 7.65, ease.inOut);
    const on = [1 - second, second - third, third];
    const lit = seg(t, 4.65, 5.0, ease.inOut);
    on.forEach((v, i) => {
      const row = $[`term${i}`];
      pose(row, { o: lerp(1, lerp(0.42, 1, v), lit) });
      // Each side grows from its own edge, so the active row still lines up with the hairlines.
      for (const el of row.children) pose(el, { s: 1 + 0.015 * v * lit });
    });
    pose($.accent, { y: 172 * (second + third), o: lit });
  };

  const renderDeliver = (t) => {
    const dropped = seg(t, DRAG[1], DRAG[1] + 0.35);
    const over = seg(t, 9.8, 10.15, ease.inOut);
    $.zoneFill.style.fill = dropped > 0 ? mix('#1B1B30', '#191923', dropped) : mix('#14141D', '#1B1B30', over);
    $.zoneFill.style.opacity = over;
    $.zoneDash.style.stroke = mix('#4B4B5E', C.indigo, over);
    $.zoneDash.style.opacity = 1 - dropped;
    pose($.zoneHint, { y: 8 * over, o: 1 - seg(t, 9.65, 9.9, ease.linear) });

    // The chip rides the cursor. On landing its own box dissolves, so the zone holds the file directly.
    const [cx, cy] = cursorAt(Math.min(t, DRAG[1]));
    const snap = spring(t, DRAG[1], 20, 0.78);
    $.file.style.background = rgba('#262636', 1 - dropped);
    $.file.style.boxShadow = `inset 0 0 0 1px ${rgba('#FFFFFF', 0.16 * (1 - dropped))}, 0 34px 44px -22px ${rgba('#000000', 0.85 * (1 - dropped))}`;
    pose($.file, {
      x: cx - CARD.x - FILE.grab[0],
      y: cy - CARD.y - FILE.grab[1] - 28 * snap,
      r: -2.4 * Math.sin(Math.PI * seg(t, ...DRAG, ease.drag)),
      s: lerp(1.04, 1, dropped),
      o: t >= DRAG[0] ? 1 : 0,
    });
    pose($.sealed, { y: 12 * (1 - seg(t, 10.78, 11.15)), o: seg(t, 10.78, 10.95, ease.linear) });
    draw($.sealed, seg(t, 10.82, 11.15, ease.inOut));

    renderButton(t, 'submit', seg(t, 10.8, 11.15, ease.inOut));
    draw($.submitSealed, seg(t, 11.94, 12.2, ease.inOut));
  };

  const smoother = (p) => p * p * p * (p * (6 * p - 15) + 10);

  const renderProtect = (t) => {
    const run = seg(t, 13.25, 14.65, smoother);
    $.timer.textContent = hms(72 * 3600 * (1 - run));
    $.timerBar.style.width = `${(460 * run).toFixed(2)}px`;
    // Out over 100 ms, one empty frame, in over 140 ms: the two beats never share the card.
    const cut = 14.9;
    pose($.timerBeat, { o: 1 - seg(t, cut - 0.1, cut, ease.linear) });
    pose($.disputeBeat, { y: 8 * (1 - seg(t, cut, cut + 0.3)), o: seg(t, cut, cut + 0.14, ease.linear) });
  };

  const renderPayout = (t) => {
    renderButton(t, 'approve');
    draw($.approveSealed, seg(t, 18.24, 18.5, ease.inOut));

    // The amount is one continuous object: it grows into place while everything else changes around it.
    const settle = seg(t, 18.9, 19.45, ease.inOut);
    const gone = seg(t, 18.85, 19.1, ease.inOut);
    pose($.paid, { y: lerp(-22, 0, settle), s: lerp(86 / 94, 1, settle) });
    pose($.ready, { y: -16 * gone, o: 1 - gone });
    if (gone > 0) pose($.approve, { y: 20 * gone, o: 1 - gone });

    pose($.tick, { s: lerp(0.4, 1, spring(t, 19.12, 16, 0.68)), o: seg(t, 19.12, 19.24, ease.linear) });
    draw($.tick, seg(t, 19.28, 19.65, ease.inOut));
    [$.paidTo, $.footer].forEach((el, i) => {
      const at = 19.26 + i * 0.12;
      pose(el, { y: 18 * (1 - seg(t, at, at + 0.5)), o: seg(t, at, at + 0.24, ease.linear) });
    });
  };

  /* -------------------------------------------------------------- card stack */

  const MOVE = 0.7;
  // Each card enters, recedes when the next one enters, and is gone when the one after that enters.
  const ENTER = [-0.7, 4.2, 8.2, 12.7, 16.5, 21.3, 26.2];
  const SCENES = [
    [$.lockCard, renderLock],
    [$.termsCard, renderTerms],
    [$.deliverCard, renderDeliver],
    [$.protectCard, renderProtect],
    [$.payoutCard, renderPayout],
  ];

  const renderStack = (t) => SCENES.forEach(([card, render], i) => {
    const [start, next, after] = ENTER.slice(i, i + 3);
    // Local time: a card seen again across the loop point keeps counting from its own entrance.
    const s = t < start ? t + DURATION : t >= start + DURATION ? t - DURATION : t;
    const enter = seg(s, start, start + MOVE, ease.stack);
    const back = seg(s, next, next + MOVE, ease.stack);
    const gone = seg(s, after, after + 0.22, ease.linear); // clears before the next card turns translucent
    card.style.zIndex = s < next ? 3 : s < after ? 2 : 1;
    pose(card, {
      y: 880 * (1 - enter) - 56 * back,
      s: 1 - 0.1 * back,
      o: s >= start && gone < 1 ? lerp(lerp(1, 0.34, back), 0, gone) : 0,
    });
    render(s);
  });
  $.ring.style.zIndex = 4;
  cursor.style.zIndex = 5;

  /* -------------------------------------------------------------------- main */

  window.FILM = { duration: DURATION, fps: FPS, frames: DURATION * FPS };

  window.renderAt = (seconds) => {
    const t = ((seconds % DURATION) + DURATION) % DURATION;
    renderStack(t);
    renderPill(t);
    renderCursor(t);
    renderCamera(t);
  };

  /** Resolves once Inter is loaded and the pill labels are measured. */
  window.ready = (async () => {
    const faces = await document.fonts.load('600 28px Inter', '₹0 A');
    if (!faces.length || faces[0].status !== 'loaded') throw new Error('Inter did not load');
    pillWidths = PILL.map((p) => 51 + p.el.getBoundingClientRect().width + 28);
    const q = new URLSearchParams(location.search).get('t');
    window.renderAt(q === null ? 0 : Number(q));
  })();
})();
