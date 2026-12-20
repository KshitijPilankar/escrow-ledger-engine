/*
 * The storyboard. window.renderAt(t) draws second t of a 19.0 s loop from nothing but t.
 * Four cards share one size and one spot. Each new card glides up from below while the last one
 * recedes behind it, so renderAt(19) lands exactly on renderAt(0).
 */
(() => {
  const { lerp, clamp, ease, seg, spring, pulse, mix, rgba, bezierPoint, pose } = window.Lib;

  const DURATION = 19;
  const FPS = 30;
  const C = {
    ink3: '#A1A1AA', idle: '#232330',
    indigo: '#6366F1', violet: '#8B5CF6', emerald: '#10B981', rose: '#A85C6C',
    dotIndigo: '#818CF8', dotEmerald: '#34D399',
  };
  const CARD = { x: 70, y: 358 };
  const PAD = 52;
  const INNER = 716; // card content width

  // The plan the film tells. Dates are two weeks apart, as on the calculator page.
  const FROM = 60_000;
  const TOTAL = 120_000;
  const FEE = 24_000; // a 20% marketplace cut
  const PLAN = [
    { name: 'Discovery', start: 34, share: 30, date: '20 Dec', color: C.indigo },
    { name: 'Design', start: 33, share: 40, date: '3 Jan', color: C.violet },
    { name: 'Build', start: 33, share: 30, date: '17 Jan', color: C.emerald },
  ];
  const rupees = (n) => `₹${n.toLocaleString('en-IN')}`;
  const step = (n, size) => Math.round(n / size) * size;
  const amount = (share) => (TOTAL * share) / 100;
  const FIRST = amount(PLAN[0].share);

  /* ------------------------------------------------------------------ markup */

  const TRACK_Y = 270; // slider centre line
  const TILE = { top: 350, w: 228, gap: 16 };
  const BAR = { top: 128, h: 40 };
  const ROW = { top: 214, h: 114 }; // split and funding cards
  const NODE = { top: 44, w: 272, h: 144 };
  const BEAM = { x: PAD + NODE.w, w: INNER - 2 * NODE.w };
  const RACE = { a: 172, b: 396, bar: 32, h: 36 }; // header centre lines, bar offset, bar height
  const TICK = { x: 368, y: 126, d: 84 };
  const HERO = { top: 236, size: 88, small: 40 };

  const lockIcon = (id) => `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path ${id ? `data-id="${id}"` : 'transform="translate(0 -3)"'} d="M8 11V7.6a4 4 0 0 1 8 0V11"/><rect x="5" y="11" width="14" height="9.5" rx="2.4" fill="currentColor"/></svg>`;
  const check = (id, size, stroke) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#05231A" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"><path data-id="${id}" pathLength="1" stroke-dasharray="1 2" d="M5 12.5l4.7 4.7L19.5 7.3"/></svg>`;
  const dividers = [1, 2].map((i) => `<div class="hairline" style="top:${ROW.top + i * ROW.h}px"></div>`).join('');

  const camera = document.getElementById('camera');
  camera.insertAdjacentHTML('beforeend', `
    <div class="card" data-id="budgetCard">
      <div class="abs muted" style="left:${PAD}px;top:64px">Brand &amp; Web Design</div>
      <div class="abs hero" data-id="budget" style="left:49px;top:102px;font-size:86px"></div>
      <div class="track" style="top:${TRACK_Y - 6}px"><div class="fill" data-id="fill"></div></div>
      ${PLAN.map((m, i) => `
        <div class="tile" style="left:${PAD + i * (TILE.w + TILE.gap)}px;top:${TILE.top}px;width:${TILE.w}px;height:186px">
          <div class="abs muted" style="left:24px;top:24px">${m.name}</div>
          <div class="abs sum" data-id="tile${i}" style="left:23px;top:66px;font-size:38px;line-height:48px"></div>
          <div class="meter"><i data-id="meter${i}" style="background:${m.color}"></i></div>
        </div>`).join('')}
      <div class="thumb" data-id="thumb"><i class="glow" data-id="glow"></i><i></i></div>
    </div>

    <div class="card" data-id="splitCard">
      <div class="abs muted" style="left:${PAD}px;top:60px">Split ${rupees(TOTAL)}</div>
      <div class="balanced" data-id="balanced"><i data-id="balancedDot">${check('balancedDraw', 18, 3.2)}</i>100% balanced</div>
      <div class="bar" style="top:${BAR.top}px;height:${BAR.h}px">${PLAN.map((m, i) => `<i data-id="part${i}" style="background:${m.color}"></i>`).join('')}</div>
      ${[0, 1].map((i) => `<div class="handle" data-id="handle${i}" style="top:${BAR.top + BAR.h / 2 - 32}px"><i data-id="aura${i}"></i></div>`).join('')}
      ${PLAN.map((m, i) => `
        <div class="line" style="top:${ROW.top + i * ROW.h}px;height:${ROW.h}px;line-height:${ROW.h}px">
          <span class="name">${i + 1}. ${m.name}</span><span class="share" data-id="share${i}"></span><span class="sum" data-id="sum${i}" style="right:0"></span>
        </div>`).join('')}
      ${dividers}
    </div>

    <div class="card" data-id="fundCard">
      ${[['bank', PAD, 'Your bank', 'Ready to fund', 'Stays with you'], ['vault', PAD + INNER - NODE.w, 'Escrow vault', 'Nothing locked', 'Locked']].map(([id, x, label, before, after]) => `
        <div class="tile" data-id="${id}Node" style="left:${x}px;top:${NODE.top}px;width:${NODE.w}px;height:${NODE.h}px">
          <div class="abs muted" style="left:24px;top:16px;font-size:22px">${label}</div>
          <div class="abs sum" data-id="${id}" style="left:23px;top:48px;font-size:42px;line-height:50px"></div>
          <div data-swap="${id}"><span class="abs muted" data-id="${id}Before" style="left:24px;top:100px;font-size:22px">${before}</span><span class="abs" data-id="${id}After" style="left:24px;top:100px;font-size:22px;color:#C7D2FE">${after}</span></div>
        </div>`).join('')}
      <div class="beam" style="left:${BEAM.x}px;top:${NODE.top + NODE.h / 2 - 40}px;width:${BEAM.w}px">
        <div class="wire"></div><div class="wire lit" data-id="wire"></div>
        ${[0, 1, 2].map((i) => `<div class="comet" data-id="comet${i}"></div>`).join('')}
      </div>
      <div class="spot" data-id="spot" style="top:${ROW.top + ROW.h + 8}px;height:${ROW.h - 16}px"></div>
      ${PLAN.map((m, i) => `
        <div class="line" data-id="turn${i}" style="top:${ROW.top + i * ROW.h}px;height:${ROW.h}px;line-height:${ROW.h}px">
          <div data-id="title${i}" style="left:0"><span class="name" style="position:static">${i + 1}. ${m.name}</span><span class="muted"> · ${m.date}</span></div>
          ${i === 1 ? '<span data-id="next" style="left:0;top:19px;font-size:22px;color:#C7D2FE">Next up · unlocks after delivery</span>' : ''}
          <span class="sum" style="right:176px">${rupees(amount(m.share))}</span>
          <div class="action${i ? ' off' : ''}" ${i ? '' : 'data-id="lock"'}>${lockIcon(i ? '' : 'shackle')}${i ? `<span>Lock #${i + 1}</span>` : '<div data-swap="lock"><span data-id="lockBefore">Lock #1</span><span data-id="lockAfter">Locked</span></div>'}</div>
        </div>`).join('')}
      ${dividers}
    </div>

    <div class="card" data-id="payoutCard">
      <div class="abs" data-id="race" style="inset:0">
        <div class="abs muted" style="left:${PAD}px;top:72px">On a ${rupees(TOTAL)} project</div>
        ${[['a', '20% marketplace'], ['b', 'Milestone Escrow · 0%']].map(([k, label]) => `
          <div class="abs" style="left:${PAD}px;top:${RACE[k] - 20}px;font-size:28px;line-height:40px;font-weight:600;letter-spacing:-.02em">${label}</div>
          <div class="abs lane" style="top:${RACE[k] + RACE.bar}px"></div>`).join('')}
        <div class="abs sum" data-id="rival" style="right:${PAD}px;top:${RACE.a - 25}px;font-size:${HERO.small}px;line-height:50px;letter-spacing:-.035em;color:#D4D4D8"></div>
        <div class="abs" data-id="rivalBar" style="left:${PAD}px;top:${RACE.a + RACE.bar}px;height:${RACE.h}px;border-radius:10px 0 0 10px;background:${C.rose}"></div>
        <div class="abs cut" data-id="cut" style="left:${PAD + INNER * 0.8 + 4}px;top:${RACE.a + RACE.bar}px;height:${RACE.h}px"></div>
        <div class="abs" data-id="fee" style="right:${PAD}px;top:${RACE.a + 82}px;font-weight:500;color:#F0A6B2">−${rupees(FEE)} fee</div>
        <div class="abs" data-id="kept" style="right:${PAD}px;top:${RACE.b + 82}px;font-weight:500;color:${C.dotEmerald}">+${rupees(FEE)} kept</div>
      </div>
      <div class="abs" data-id="ours" style="background:${C.emerald};overflow:hidden"><div class="abs" style="left:50%;top:50%;margin:-23px">${check('draw', 46, 2.2)}</div></div>
      <div class="abs hero" data-id="total" style="right:${PAD}px;top:${HERO.top}px;font-size:${HERO.size}px;transform-origin:100% 50%"></div>
      <div class="center" data-id="full" style="top:344px;font-size:28px;line-height:36px;font-weight:600">100% to freelancer</div>
      <div class="center muted" data-id="footer" style="top:436px">₹0 fee · ${rupees(FEE)} saved</div>
    </div>

    <div class="ring" data-id="ring"></div>
    <div id="cursor"><svg width="46" height="67" viewBox="0 0 20 29"><path d="M0 0V23.2L5.35 18.1 8.9 26.6 13.3 24.75 9.8 16.5H17Z" fill="#0A0A0F" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg></div>
  `);

  const $ = {};
  camera.querySelectorAll('[data-id]').forEach((el) => { $[el.dataset.id] = el; });
  const pill = document.getElementById('pill');
  const dot = pill.querySelector('.dot');
  const cursor = document.getElementById('cursor');

  /** Two labels trade places. Their opacities always add up to 1, so the spot is never blank. */
  const swap = (before, after, t, at, dy = 14) => {
    const fade = seg(t, at, at + 0.16, ease.linear);
    const slide = seg(t, at, at + 0.35);
    pose(before, { y: -dy * slide, o: 1 - fade });
    pose(after, { y: dy * (1 - slide), o: fade });
  };
  const arrive = (el, t, at, y = 16) => pose(el, { y: y * (1 - seg(t, at, at + 0.4)), o: seg(t, at, at + 0.2, ease.linear) });
  /** Draws a check stroke. The round cap would flash as a dot at p = 0, so it fades in with the first few percent. */
  const drawCheck = (el, p) => {
    el.style.strokeDashoffset = (1 - p).toFixed(4);
    el.style.opacity = Math.min(1, p * 5).toFixed(4);
  };

  /* ------------------------------------------------------------------- beats */

  const ENTER = [-0.6, 4.2, 8.8, 13.8, 18.4, 23.2];
  const MOVE = 0.6;

  const SLIDE = [0.8, 2.8]; // budget thumb held
  const PULL = [5.0, 7.2]; // bar divider held
  const LOCK = 9.8; // click
  const FLOW = [10.0, 10.9]; // money moves from bank to vault
  const NEXT = 11.8;
  const RUN = [14.2, 15.7]; // savings race
  const RESOLVE = 16.4;

  /* -------------------------------------------------------------- pill track */

  const PILL = [
    [ENTER[0], 'Set budget', C.dotIndigo],
    [ENTER[1], 'Split milestones', C.dotIndigo],
    [ENTER[2], 'Fund one at a time', C.dotIndigo],
    [FLOW[1], `${rupees(FIRST)} locked`, C.dotIndigo],
    [ENTER[3], 'Zero commission', C.dotEmerald],
    [RESOLVE + 0.2, 'Full payout', C.dotEmerald],
    [ENTER[4], 'Set budget', C.dotIndigo],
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
    if (i) swap(PILL[from].el, now.el, t, now.at, 26);
    else pose(now.el, {});
    dot.style.background = mix(PILL[from].color, now.color, seg(t, now.at, now.at + 0.3, ease.linear));
  };

  /* ------------------------------------------------------------ live values */

  const slid = (t) => seg(t, SLIDE[0] + 0.05, SLIDE[1], ease.drag);
  /** Moves in 1,500s, so the three equal milestones under it are always whole rupees. */
  const budgetAt = (t) => step(lerp(FROM, TOTAL, slid(t)), 1500);
  const thumbX = (t) => INNER * 0.36 * lerp(1, TOTAL / FROM, slid(t));
  const onThumb = (t) => [CARD.x + PAD + thumbX(t) + 3, CARD.y + TRACK_Y + 5];

  // The two dividers are linked: pulling the right one out widens Design and takes evenly from both sides.
  // The hand goes past the target, then eases back and lands on 30 / 40 / 30.
  const PEAK = 24;
  const TURN = 6.3;
  const pulled = (t, a, b) => (t < TURN ? lerp(a, PEAK, seg(t, PULL[0] + 0.2, TURN, ease.inOut)) : lerp(PEAK, b, seg(t, TURN, PULL[1], ease.drag)));
  const outerShares = (t) => [pulled(t, PLAN[0].start, PLAN[0].share), pulled(t, PLAN[2].start, PLAN[2].share)];
  const dividerX = (t) => { const [a, c] = outerShares(t); return [(INNER * a) / 100, (INNER * (100 - c)) / 100]; };
  const onDivider = (t) => [CARD.x + PAD + dividerX(t)[1] + 2, CARD.y + BAR.top + BAR.h / 2 + 8];

  const ON_LOCK = [CARD.x + PAD + INNER - 34, CARD.y + ROW.top + ROW.h / 2 + 8];
  const raced = (t) => step(lerp(0, TOTAL, seg(t, ...RUN, ease.drag)), 100);

  /* ------------------------------------------------------- cursor and camera */

  const AWAY = [900, 1290];
  // [start, end, from, control 1, control 2, to, easing]. The cursor always enters and leaves below the frame.
  const PATH = [
    [0.05, 0.72, AWAY, [860, 1080], [560, 860], onThumb(0), ease.glide],
    [3.1, 3.75, onThumb(SLIDE[1]), [700, 800], [850, 1060], AWAY, ease.inOut],
    [4.3, 4.92, AWAY, [930, 1000], [800, 640], onDivider(0), ease.glide],
    [7.55, 8.25, onDivider(PULL[1]), [760, 620], [920, 900], AWAY, ease.inOut],
    [9.05, 9.72, AWAY, [940, 1040], [890, 760], ON_LOCK, ease.glide],
    [10.35, 11.0, ON_LOCK, [880, 740], [930, 1000], AWAY, ease.inOut],
  ];
  const cursorAt = (t) => {
    if (t >= SLIDE[0] && t < PATH[1][0]) return onThumb(t);
    if (t >= PULL[0] && t < PATH[3][0]) return onDivider(t);
    let i = PATH.length - 1;
    while (i > 0 && PATH[i][0] > t) i--;
    const [a, b, p0, c1, c2, p1, e] = PATH[i];
    return bezierPoint(p0, c1, c2, p1, seg(t, a, b, e));
  };
  const held = (t, [down, up]) => Math.min(seg(t, down - 0.1, down + 0.03, ease.inOut), 1 - seg(t, up, up + 0.3));
  const HOLDS = [SLIDE, PULL, [LOCK, LOCK + 0.07]];
  // [moment, first radius, last radius]. Rings start outside whatever is being pressed.
  const HITS = [[SLIDE[0], 26, 58], [PULL[0], 14, 50], [LOCK, 10, 50]];
  const RING = 0.28;

  const renderCursor = (t) => {
    const [x, y] = cursorAt(t);
    pose(cursor, { x, y, s: 1 - 0.12 * Math.max(...HOLDS.map((h) => held(t, h))), o: y < 1210 ? 1 : 0 });

    // The ring grows by size, not by scale, so its stroke stays crisp all the way out.
    const hit = HITS.find(([at]) => t > at - 1e-6 && t < at + RING);
    const [rx, ry] = hit ? cursorAt(hit[0]) : [0, 0];
    const r = hit ? lerp(hit[1], hit[2], seg(t, hit[0], hit[0] + RING, ease.soft)) : 0;
    Object.assign($.ring.style, { left: `${(rx - r).toFixed(2)}px`, top: `${(ry - r).toFixed(2)}px`, width: `${(2 * r).toFixed(2)}px`, height: `${(2 * r).toFixed(2)}px` });
    pose($.ring, { o: hit ? 0.75 * (1 - seg(t, hit[0], hit[0] + RING, ease.linear)) : 0 });
  };

  // Push-ins: [ramp in from, to, ramp out from, to], extra scale, and the point the lens holds on to. They never overlap.
  const PUSH = [
    [[0.5, 1.4, 2.9, 3.95], 0.05, onThumb],
    [[4.75, 5.5, 7.3, 8.5], 0.06, onDivider],
    [[9.4, 10.1, 12.8, 13.75], 0.045, (t) => { const p = seg(t, 11.3, 12.2, ease.inOut); return [lerp(780, 300, p), lerp(CARD.y + 150, CARD.y + 250, p)]; }],
    [[14.3, 15.2, RESOLVE, 17.3], 0.045, (t) => [CARD.x + PAD + INNER * seg(t, ...RUN, ease.drag), CARD.y + 300]],
  ];
  const renderCamera = (t) => {
    const [times, zoom, focus] = PUSH.find(([p]) => t < p[3]) ?? PUSH[0];
    const [x, y] = focus(t);
    const s = 1 + zoom * pulse(t, times);
    camera.style.transform = `translate(${((1 - s) * x).toFixed(3)}px,${((1 - s) * y).toFixed(3)}px) scale(${s.toFixed(5)})`;
  };

  /* ------------------------------------------------------------------ scenes */

  const renderBudget = (t) => {
    const now = budgetAt(t);
    const grip = held(t, SLIDE);
    $.budget.textContent = rupees(now);
    $.fill.style.width = `${thumbX(t).toFixed(2)}px`;
    pose($.thumb, { x: PAD + thumbX(t) - 22, y: TRACK_Y - 22, s: 1 + 0.08 * grip });
    pose($.glow, { s: 1 + 0.12 * grip, o: lerp(0.6, 1, grip) });
    PLAN.forEach((_, i) => {
      $[`tile${i}`].textContent = rupees(now / 3);
      $[`meter${i}`].style.width = `${((100 * thumbX(t)) / INNER).toFixed(3)}%`;
    });
  };

  const renderSplit = (t) => {
    const [a, c] = outerShares(t);
    const shares = [a, 100 - a - c, c];
    const [d0, d1] = dividerX(t);
    // The outer two are rounded and Design takes the rest, so every frame adds up to 100% and to the full amount.
    const percents = [Math.round(a), 100 - Math.round(a) - Math.round(c), Math.round(c)];
    const first = step(amount(a), 100);
    const last = step(amount(c), 100);
    const sums = [first, TOTAL - first - last, last];
    let x = 0;
    shares.forEach((share, i) => {
      const w = (INNER * share) / 100;
      Object.assign($[`part${i}`].style, { left: `${x.toFixed(2)}px`, width: `${w.toFixed(2)}px` });
      x += w;
      $[`share${i}`].textContent = `${percents[i]}%`;
      $[`sum${i}`].textContent = rupees(sums[i]);
    });

    const grip = held(t, PULL);
    [d0, d1].forEach((d, i) => {
      pose($[`handle${i}`], { x: PAD + d - 4, s: 1 + (i ? 0.1 : 0.04) * grip });
      pose($[`aura${i}`], { o: (i ? 1 : 0.35) * grip });
    });

    const at = PULL[1] + 0.05;
    arrive($.balanced, t, at, 12);
    $.balanced.style.color = mix(C.dotEmerald, '#A7F3D0', seg(t, at + 0.3, at + 0.9, ease.inOut));
    const flash = 1 - seg(t, at + 0.1, at + 0.75, ease.soft);
    $.balancedDot.style.boxShadow = `0 0 0 ${(t < at ? 0 : 10 * (1 - flash)).toFixed(2)}px ${rgba(C.emerald, 0.45 * flash)}`;
    drawCheck($.balancedDraw, seg(t, at + 0.12, at + 0.42, ease.inOut));
  };

  const renderFund = (t) => {
    // Lock button: presses in, then seals from solid indigo to a quiet outline as the shackle drops.
    const sealed = seg(t, LOCK + 0.06, LOCK + 0.4, ease.inOut);
    pose($.lock, { s: 1 - 0.05 * held(t, HOLDS[2]) });
    $.lock.style.background = mix(C.indigo, '#24253F', sealed);
    $.lock.style.color = mix('#FFFFFF', '#C7D2FE', sealed);
    $.lock.style.boxShadow = `inset 0 0 0 1px ${rgba('#A5B4FC', lerp(0.3, 0.45, sealed))}`;
    $.shackle.setAttribute('transform', `translate(0 ${(-3 * (1 - spring(t, LOCK + 0.06, 26, 0.6))).toFixed(3)})`);
    swap($.lockBefore, $.lockAfter, t, LOCK + 0.06, 12);

    // Bank and vault share one counter, so together they always hold the full amount.
    const moved = step(FIRST * seg(t, ...FLOW, ease.inOut), 100);
    $.bank.textContent = rupees(TOTAL - moved);
    $.vault.textContent = rupees(moved);
    swap($.bankBefore, $.bankAfter, t, FLOW[1] - 0.25);
    swap($.vaultBefore, $.vaultAfter, t, FLOW[1] - 0.25);
    const full = seg(t, FLOW[0] + 0.45, FLOW[1], ease.inOut);
    $.vaultNode.style.background = rgba(C.indigo, 0.13 * full);
    $.vaultNode.style.boxShadow = `inset 0 0 0 1px ${mix('#26262F', C.dotIndigo, 0.85 * full)}`;
    pose($.vaultNode, { s: 1 + 0.025 * pulse(t, [10.4, 10.7, 10.8, 11.25]) });

    $.wire.style.width = `${(BEAM.w * seg(t, 9.9, 10.45, ease.soft)).toFixed(2)}px`;
    [0, 1, 2].forEach((i) => {
      const p = clamp((t - 9.9 - 0.24 * i) / 0.6);
      pose($[`comet${i}`], { x: lerp(-100, BEAM.w, p), o: p > 0 && p < 1 ? 1 : 0 });
    });

    // Only one milestone is funded. The next one steps forward, the last one steps back.
    const next = seg(t, NEXT, NEXT + 0.35, ease.inOut);
    pose($.spot, { o: next });
    pose($.title1, { y: -17 * next });
    pose($.next, { y: 8 * (1 - next), o: seg(t, NEXT + 0.08, NEXT + 0.3, ease.linear) });
    pose($.turn2, { o: 1 - 0.4 * next });
  };

  let totalWidth = 0; // of the full amount at payoff size
  const renderPayout = (t) => {
    const now = raced(t);
    const rival = Math.min(now, TOTAL - FEE);
    const rest = now - rival; // what the marketplace keeps and the freelancer would lose
    $.rival.textContent = rupees(rival);
    $.rivalBar.style.width = `${((INNER * rival) / TOTAL).toFixed(2)}px`;
    $.cut.style.width = `${Math.max(0, (INNER * rest) / TOTAL - 4).toFixed(2)}px`;
    arrive($.fee, t, 15.02);
    arrive($.kept, t, 15.5);
    pose($.race, { y: -20 * seg(t, RESOLVE, RESOLVE + 0.25, ease.linear), o: 1 - seg(t, RESOLVE, RESOLVE + 0.16, ease.linear) });

    // The winning bar folds into the check, and its amount grows into the payoff. The bar narrows first, then
    // rises past the amount while that is still off to the right, so the two never cross.
    const fold = seg(t, RESOLVE + 0.02, RESOLVE + 0.34, ease.inOut);
    const rise = seg(t, RESOLVE + 0.14, RESOLVE + 0.5, ease.inOut);
    const p = seg(t, RESOLVE + 0.2, RESOLVE + 0.64, ease.inOut);
    const w = lerp((INNER * now) / TOTAL, TICK.d, fold);
    const h = lerp(RACE.h, TICK.d, rise);
    Object.assign($.ours.style, {
      left: `${lerp(PAD, TICK.x, fold).toFixed(2)}px`,
      top: `${lerp(RACE.b + RACE.bar, TICK.y, rise).toFixed(2)}px`,
      width: `${w.toFixed(2)}px`,
      height: `${h.toFixed(2)}px`,
      borderRadius: `${lerp(10, TICK.d / 2, fold).toFixed(2)}px`,
    });
    drawCheck($.draw, seg(t, RESOLVE + 0.44, RESOLVE + 0.76, ease.inOut));
    $.total.textContent = rupees(now);
    pose($.total, {
      x: lerp(0, 410 + totalWidth / 2 - (PAD + INNER), p),
      y: lerp(RACE.b - (HERO.top + 48), 0, p),
      s: lerp(HERO.small / HERO.size, 1, p),
    });
    arrive($.full, t, RESOLVE + 0.5);
    arrive($.footer, t, RESOLVE + 0.56);
  };

  /* -------------------------------------------------------------- card stack */

  // Each card enters, recedes when the next one enters, and is gone when the one after that enters.
  const SCENES = [
    [$.budgetCard, renderBudget],
    [$.splitCard, renderSplit],
    [$.fundCard, renderFund],
    [$.payoutCard, renderPayout],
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
      y: 880 * (1 - enter) - 56 * back,
      s: 1 - 0.1 * back,
      o: s >= start && gone < 1 ? lerp(lerp(1, 0.34, back), 0, gone) : 0,
    });
    render(s);
  });
  $.ring.style.zIndex = 4;
  cursor.style.zIndex = 5;

  /* -------------------------------------------------------------------- main */

  const drawFrame = (t) => {
    renderStack(t);
    renderPill(t);
    renderCursor(t);
    renderCamera(t);
  };

  window.FILM = { duration: DURATION, fps: FPS, frames: DURATION * FPS };
  // Moments inside the film are used as they are: wrapping them would nudge 4.2 to 4.1999….
  window.renderAt = (seconds) => drawFrame(seconds >= 0 && seconds < DURATION ? seconds : ((seconds % DURATION) + DURATION) % DURATION);
  /** The film run to its very end without wrapping. check.mjs compares it with frame 0. */
  window.renderEnd = () => drawFrame(DURATION);

  /** Resolves once Inter is loaded and the labels are measured. */
  window.ready = (async () => {
    const faces = await document.fonts.load('600 28px Inter', '₹0 A');
    if (!faces.length || faces[0].status !== 'loaded') throw new Error('Inter did not load');
    pillWidths = PILL.map((p) => 51 + p.el.getBoundingClientRect().width + 28);
    $.total.textContent = rupees(TOTAL);
    totalWidth = $.total.getBoundingClientRect().width;
    const q = new URLSearchParams(location.search).get('t');
    window.renderAt(q === null ? 0 : Number(q));
  })();
})();
