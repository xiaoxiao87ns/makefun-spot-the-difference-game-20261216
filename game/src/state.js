// Twin Tide scene state: scoring arithmetic, tide plate, fog, loupe/bank,
// hunt modes and hard-timer countdown, campaign save/load and settlement.
(function () {
  var root = typeof window !== 'undefined' ? window : globalThis;
  var TT = root.TT || (root.TT = {});

  TT.TITLE_LINE = 'Twin Tide: authenticate the twin harbor prints — spend the UV loupe or seal it unread · 24 scenes · 8 flaws a scene · 192 hidden differences · 6 harbor zones · 2 hunt modes';
  TT.COUNTS_LINE = '24 scenes · 8 flaws a scene · 192 hidden differences · 6 harbor zones · 2 hunt modes';
  TT.TITLE_COUNTS = { scenes: 24, perScene: 8, total: 192, zones: 6, modes: 2 };
  TT.TIMER_MS = 120000;
  TT.PAR_MS = 90000;
  TT.FOG_MS = 4000;
  var SAVE_KEY = 'twin-tide-v1';
  TT.SAVE_KEY = SAVE_KEY;

  var FIND_POINTS = 100;
  var LENS_POINTS = 50;
  var BANK_BONUS = 200;
  var WRONG_COST = 40;
  var BANKED_WRONG_COST = 80;
  var BANK_EXTRA = 6;
  var WRONG_JOLT = 20;
  var NUDGE_MAGS = [10, 8, 12, 6, 14, 10, 8, 12];

  function perScene() {
    return (typeof TT.DIFFS_PER_SCENE === 'number' && TT.DIFFS_PER_SCENE > 0) ? TT.DIFFS_PER_SCENE : 8;
  }
  function starsFor(score) {
    var s = Number(score) || 0;
    if (s >= 900) return 3;
    if (s >= 620) return 2;
    return 1;
  }
  TT.starsFor = starsFor;

  function fmtClock(ms) {
    var v = Number(ms) || 0;
    if (v < 0) v = 0;
    var s = Math.round(v / 1000);
    var m = Math.floor(s / 60);
    var r = s - m * 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  TT.fmtClock = fmtClock;

  function num(v, dflt) {
    var n = Number(v);
    return isNaN(n) ? dflt : n;
  }

  function rebuildLine(st) {
    var total = st.manualFinds + st.lensFinds;
    var gross = total * FIND_POINTS;
    var lensAdj = -(FIND_POINTS - LENS_POINTS) * st.lensFinds;
    var streakBonus = st.streakBonusTotal || 0;
    var wrongCost = st.wrongCostTotal || 0;
    var bankBonus = st.bankBonus || 0;
    var score = gross + lensAdj + streakBonus - wrongCost + bankBonus;
    st.score = score;
    st.stars = starsFor(score);
    st.finds = total;
    st.findCount = total;
    st.remain = Math.max(0, perScene() - total);
    st.streakBonus = streakBonus;
    st.line = {
      finds: total,
      manualFinds: st.manualFinds,
      lensFinds: st.lensFinds,
      findBase: gross,
      grossFindPts: gross,
      basePts: gross,
      findPts: gross + lensAdj,
      netFindPts: gross + lensAdj,
      lensAdj: lensAdj,
      lensPenalty: -lensAdj,
      lensPts: st.lensFinds * LENS_POINTS,
      streakBonus: streakBonus,
      streakPts: streakBonus,
      wrong: st.wrong,
      wrongCount: st.wrong,
      wrongs: st.wrong,
      wrongCost: wrongCost,
      wrongPenalty: wrongCost,
      wrongPts: -wrongCost,
      bankBonus: bankBonus,
      bank: bankBonus,
      score: score,
      total: score,
      remain: st.remain
    };
    return st.line;
  }

  function lineCheck(st) {
    if (!st || !st.line) return false;
    var L = st.line;
    var expected = L.findBase + L.lensAdj + L.streakBonus - L.wrongCost + L.bankBonus;
    var fromCounters = (st.manualFinds + st.lensFinds) * FIND_POINTS
      - (FIND_POINTS - LENS_POINTS) * st.lensFinds
      + (st.streakBonusTotal || 0) - (st.wrongCostTotal || 0) + (st.bankBonus || 0);
    return expected === st.score && fromCounters === st.score
      && L.score === st.score && L.finds === (st.manualFinds + st.lensFinds);
  }
  TT.lineCheck = lineCheck;

  function arithLine(st) {
    if (!st) return '';
    var L = st.line || rebuildLine(st);
    var s = 'SCORE ' + st.score + ' = ' + L.findBase + ' + ' + L.streakBonus + ' streak -' + L.wrongCost + ' wrong';
    if (L.lensAdj) s += ' ' + L.lensAdj + ' lens';
    if (L.bankBonus) s += ' +' + L.bankBonus + ' BANK';
    return s;
  }
  TT.arithLine = arithLine;

  function remain(st) {
    if (!st) return perScene();
    return Math.max(0, perScene() - (st.manualFinds + st.lensFinds));
  }
  TT.remain = remain;

  function newSceneState(sceneId, hardOpt) {
    var scene = TT.buildScene(sceneId);
    var hard = false;
    if (typeof hardOpt === 'boolean') hard = hardOpt;
    else if (hardOpt && typeof hardOpt === 'object' && typeof hardOpt.hardTimer === 'boolean') hard = hardOpt.hardTimer;
    var order = [];
    var st = {
      sceneId: sceneId,
      id: sceneId,
      scene: scene,
      found: {},
      foundOrder: order,
      foundIds: order,
      score: 0,
      stars: 1,
      streak: 0,
      bestStreak: 0,
      streakBonusTotal: 0,
      streakBonus: 0,
      wrong: 0,
      wrongCount: 0,
      wrongCostTotal: 0,
      manualFinds: 0,
      lensFinds: 0,
      finds: 0,
      findCount: 0,
      findSeq: 0,
      lensSpent: false,
      lensUsed: false,
      banked: false,
      sealed: false,
      lensBanked: false,
      bankBonus: 0,
      bankBonusPaid: false,
      plate: 0,
      plateShown: 0,
      plateTarget: 0,
      fogs: [],
      cleared: false,
      timedOut: false,
      missed: [],
      hardTimer: hard,
      timerMsLeft: TT.TIMER_MS,
      timerMs: TT.TIMER_MS,
      parMs: TT.PAR_MS,
      elapsedMs: 0,
      firstClickDone: false,
      clicked: false,
      remain: perScene(),
      line: null
    };
    rebuildLine(st);
    return st;
  }
  TT.newSceneState = newSceneState;

  function clickAt(st, side, x, y, now) {
    if (!st || st.cleared || st.timedOut) return { result: 'ignored', pts: 0, diff: null };
    var t = (typeof now === 'number' && !isNaN(now)) ? now : 0;
    var isRight = (side === 'R' || side === 'right' || side === 1);
    var shown = (typeof st.plateShown === 'number') ? st.plateShown : 0;
    var localX = isRight ? x - shown : x;
    var localY = y;
    var diffs = (st.scene && st.scene.diffs) || [];
    var best = null;
    var bestD2 = Infinity;
    var i;
    var d;
    var cx;
    var cy;
    var dx;
    var dy;
    var d2;
    for (i = 0; i < diffs.length; i++) {
      d = diffs[i];
      cx = isRight ? d.rx : d.lx;
      cy = isRight ? d.ry : d.ly;
      dx = localX - cx;
      dy = localY - cy;
      d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = d; }
    }
    var hitR = 60;
    if (best && typeof best.r === 'number') hitR = Math.max(40, Math.min(best.r, 62));
    if (best && bestD2 <= hitR * hitR) {
      if (st.found[best.id]) return { result: 'already', pts: 0, diff: best };
      st.firstClickDone = true;
      st.clicked = true;
      var bonus = Math.min(90, st.streak * 10);
      st.streakBonusTotal += bonus;
      st.streak += 1;
      if (st.streak > st.bestStreak) st.bestStreak = st.streak;
      st.manualFinds += 1;
      st.found[best.id] = true;
      st.foundOrder.push(best.id);
      st.findSeq += 1;
      var mag = NUDGE_MAGS[st.findSeq - 1];
      if (typeof mag !== 'number') mag = 8;
      var dir = (st.findSeq % 2 === 1) ? 1 : -1;
      var delta = dir * mag;
      if (st.banked) delta += dir * BANK_EXTRA;
      st.plate += delta;
      st.plateTarget = st.plate;
      var bankPaid = 0;
      if (st.banked && (st.manualFinds + st.lensFinds) >= perScene()) {
        st.bankBonus = BANK_BONUS;
        st.bankBonusPaid = true;
        bankPaid = BANK_BONUS;
      }
      rebuildLine(st);
      if (st.manualFinds + st.lensFinds >= perScene()) st.cleared = true;
      return {
        result: 'find',
        pts: FIND_POINTS + bonus + bankPaid,
        diff: best,
        streakBonus: bonus,
        bankBonus: bankPaid,
        side: isRight ? 'R' : 'L'
      };
    }
    st.firstClickDone = true;
    st.clicked = true;
    var cost = st.banked ? BANKED_WRONG_COST : WRONG_COST;
    st.wrong += 1;
    st.wrongCount = st.wrong;
    st.wrongCostTotal += cost;
    st.streak = 0;
    st.fogs.push({
      side: isRight ? 'R' : 'L',
      x: localX,
      y: localY,
      rawX: x,
      rawY: y,
      plateShown: shown,
      t0: t,
      until: t + TT.FOG_MS,
      cost: cost,
      pts: -cost
    });
    var wdir = (st.wrong % 2 === 1) ? 1 : -1;
    var jolt = WRONG_JOLT + (st.banked ? BANK_EXTRA : 0);
    st.plate += wdir * jolt;
    st.plateTarget = st.plate;
    rebuildLine(st);
    return {
      result: 'wrong',
      pts: -cost,
      cost: cost,
      diff: null,
      side: isRight ? 'R' : 'L',
      x: localX,
      y: localY
    };
  }
  TT.clickAt = clickAt;

  function settlePlate(st) {
    if (!st) return 0;
    st.plateShown = st.plate;
    st.plateTarget = st.plate;
    return st.plateShown;
  }
  TT.settlePlate = settlePlate;

  function useLens(st) {
    if (!st || st.cleared || st.timedOut || st.lensSpent || st.banked) return null;
    var diffs = (st.scene && st.scene.diffs) || [];
    var diff = null;
    var i;
    for (i = 0; i < diffs.length; i++) {
      if (!st.found[diffs[i].id]) { diff = diffs[i]; break; }
    }
    if (!diff) return null;
    st.lensSpent = true;
    st.lensUsed = true;
    st.lensFinds += 1;
    st.firstClickDone = true;
    st.clicked = true;
    st.found[diff.id] = true;
    st.foundOrder.push(diff.id);
    rebuildLine(st);
    if (st.manualFinds + st.lensFinds >= perScene()) st.cleared = true;
    return { result: 'find', pts: LENS_POINTS, diff: diff, viaLens: true, lens: true, streakBonus: 0 };
  }
  TT.useLens = useLens;

  function bankLens(st) {
    if (!st || st.cleared || st.timedOut || st.lensSpent || st.banked) return false;
    st.banked = true;
    st.sealed = true;
    st.lensBanked = true;
    return true;
  }
  TT.bankLens = bankLens;

  function toggleHardTimer(st) {
    if (!st || st.cleared || st.timedOut) return false;
    if (st.firstClickDone || st.manualFinds > 0 || st.lensFinds > 0 || st.wrong > 0 || st.lensSpent || st.banked) return false;
    st.hardTimer = !st.hardTimer;
    st.timerMsLeft = TT.TIMER_MS;
    return true;
  }
  TT.toggleHardTimer = toggleHardTimer;

  function tickTimer(st, dtMs) {
    if (!st || !st.hardTimer || st.cleared || st.timedOut) return false;
    var dt = num(dtMs, 0);
    if (dt < 0) dt = 0;
    var left = (typeof st.timerMsLeft === 'number') ? st.timerMsLeft : TT.TIMER_MS;
    st.timerMsLeft = Math.max(0, left - dt);
    if (st.timerMsLeft > 0) return false;
    st.timedOut = true;
    st.cleared = true;
    st.missed = [];
    var diffs = (st.scene && st.scene.diffs) || [];
    var i;
    for (i = 0; i < diffs.length; i++) {
      if (!st.found[diffs[i].id]) st.missed.push(diffs[i].id);
    }
    rebuildLine(st);
    return true;
  }
  TT.tickTimer = tickTimer;

  function defaultCampaign() {
    return { scenes: {}, version: 1 };
  }
  TT.defaultCampaign = defaultCampaign;

  function recordFromState(st) {
    return {
      stars: (typeof st.stars === 'number') ? st.stars : starsFor(st.score || 0),
      score: st.score || 0,
      finds: st.manualFinds + st.lensFinds,
      wrong: st.wrong || 0,
      bestStreak: st.bestStreak || 0,
      lensBanked: !!st.lensBanked,
      lensSpent: !!st.lensSpent,
      timedOut: !!st.timedOut,
      cleared: !!st.cleared
    };
  }

  function recordClear(campaign, st) {
    if (!campaign || typeof campaign !== 'object' || !st) return null;
    if (!campaign.scenes || typeof campaign.scenes !== 'object') campaign.scenes = {};
    var id = st.sceneId;
    if (id === undefined || id === null) id = (st.scene && st.scene.id !== undefined) ? st.scene.id : st.id;
    if (id === undefined || id === null) return null;
    var rec = recordFromState(st);
    var prev = campaign.scenes[id];
    if (prev && typeof prev.score === 'number' && prev.score >= rec.score) return prev;
    campaign.scenes[id] = rec;
    return rec;
  }
  TT.recordClear = recordClear;

  function campaignTotals(campaign) {
    var t = {
      cleared: 0,
      totalScore: 0,
      finds: 0,
      wrong: 0,
      stars: 0,
      bestStreak: 0,
      lensBanks: 0,
      lensSpends: 0,
      timeouts: 0
    };
    if (campaign && campaign.scenes && typeof campaign.scenes === 'object') {
      var keys = Object.keys(campaign.scenes);
      var i;
      var rec;
      for (i = 0; i < keys.length; i++) {
        rec = campaign.scenes[keys[i]];
        if (!rec || typeof rec !== 'object') continue;
        t.cleared += 1;
        t.totalScore += num(rec.score, 0);
        t.finds += num(rec.finds, 0);
        t.wrong += num(rec.wrong, 0);
        t.stars += num(rec.stars, 0);
        var bs = num(rec.bestStreak, 0);
        if (bs > t.bestStreak) t.bestStreak = bs;
        if (rec.lensBanked) t.lensBanks += 1;
        if (rec.lensSpent) t.lensSpends += 1;
        if (rec.timedOut) t.timeouts += 1;
      }
    }
    t.scenesCleared = t.cleared;
    t.score = t.totalScore;
    t.totalFinds = t.finds;
    return t;
  }
  TT.campaignTotals = campaignTotals;

  function settlement(campaign) {
    var totals = campaignTotals(campaign);
    var denom = totals.finds + totals.wrong;
    var accuracy = denom > 0 ? Math.round(100 * totals.finds / denom) : 100;
    return {
      totals: totals,
      accuracy: accuracy,
      cleared: totals.cleared,
      scenesCleared: totals.cleared,
      totalScore: totals.totalScore,
      finds: totals.finds,
      wrong: totals.wrong,
      stars: totals.stars,
      bestStreak: totals.bestStreak,
      lensBanks: totals.lensBanks,
      lensSpends: totals.lensSpends,
      timeouts: totals.timeouts
    };
  }
  TT.settlement = settlement;

  function storageOrDefault(storage) {
    if (storage) return storage;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (e) { /* fall through */ }
    try {
      if (root && root.localStorage) return root.localStorage;
    } catch (e) { /* fall through */ }
    return null;
  }

  function saveCampaign(campaign, storage) {
    var s = storageOrDefault(storage);
    if (!s || typeof s.setItem !== 'function') return false;
    try {
      s.setItem(SAVE_KEY, JSON.stringify(campaign || defaultCampaign()));
      return true;
    } catch (e) {
      return false;
    }
  }
  TT.saveCampaign = saveCampaign;

  function normalizeRecord(rec) {
    return {
      stars: num(rec.stars, starsFor(rec.score || 0)),
      score: num(rec.score, 0),
      finds: num(rec.finds, 0),
      wrong: num(rec.wrong, 0),
      bestStreak: num(rec.bestStreak, 0),
      lensBanked: !!rec.lensBanked,
      lensSpent: !!rec.lensSpent,
      timedOut: !!rec.timedOut,
      cleared: !!rec.cleared
    };
  }

  function loadCampaign(storage) {
    var s = storageOrDefault(storage);
    if (!s || typeof s.getItem !== 'function') return defaultCampaign();
    var raw;
    try {
      raw = s.getItem(SAVE_KEY);
    } catch (e) {
      return defaultCampaign();
    }
    if (!raw || typeof raw !== 'string') return defaultCampaign();
    var parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return defaultCampaign();
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return defaultCampaign();
    if (!parsed.scenes || typeof parsed.scenes !== 'object' || Array.isArray(parsed.scenes)) return defaultCampaign();
    var campaign = defaultCampaign();
    var keys = Object.keys(parsed.scenes);
    var i;
    var id;
    var rec;
    for (i = 0; i < keys.length; i++) {
      id = parseInt(keys[i], 10);
      if (isNaN(id) || id < 1 || id > 24 || Math.floor(id) !== id) continue;
      rec = parsed.scenes[keys[i]];
      if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
      campaign.scenes[id] = normalizeRecord(rec);
    }
    if (typeof parsed.version === 'number') campaign.version = parsed.version;
    return campaign;
  }
  TT.loadCampaign = loadCampaign;
})();
