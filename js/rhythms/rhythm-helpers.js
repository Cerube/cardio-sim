/**
 * CardioSim - Shared Electrophysiology Rhythm Builder Helpers
 * Provides reusable multi-beat AP/conduction/contraction evaluators and
 * standard 6-channel metadata templates for all pathological rhythms.
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});
  const M = CardioSim.Math;

  const BASE_CHANNELS = [
    {
      id: 'sa',
      name: '窦房结',
      enName: 'SA Node',
      shortEn: 'SAN',
      cellType: '慢反应自律细胞',
      color: '#facc15',
      restMv: -60,
      peakMv: 10,
      minScale: -95,
      maxScale: 40,
      ecgLink: 'P波前起搏（体表ECG不可见）',
      ionMechanism:
        '4期由 If（Na⁺内流）与 T型 Ca²⁺ 通道触发自动除极；达阈电位后由 L型 Ca²⁺ 缓慢内流产生0期，3期由 K⁺ 外流复极。',
      heartTargets: ['sa-node']
    },
    {
      id: 'atrium',
      name: '心房肌',
      enName: 'Atrial Muscle',
      shortEn: 'Atria',
      cellType: '快反应工作心肌',
      color: '#fb923c',
      restMv: -85,
      peakMv: 20,
      minScale: -95,
      maxScale: 40,
      ecgLink: '0期除极形成 P波',
      ionMechanism:
        '快 Na⁺ 通道开放引发陡峭0期除极（先右房后左房），对应心电图 P波；平台期较短，复极波常隐匿于 QRS 波群内。',
      heartTargets: ['ra', 'la']
    },
    {
      id: 'av',
      name: '房室结',
      enName: 'AV Node',
      shortEn: 'AVN',
      cellType: '慢反应传导延迟',
      color: '#f472b6',
      restMv: -62,
      peakMv: 5,
      minScale: -95,
      maxScale: 40,
      ecgLink: '形成 PR段 生理性房室延搁',
      ionMechanism:
        '慢反应细胞（L型 Ca²⁺ 主导0期），传导速度缓慢，形成房室延搁；病理状态下易出现递减传导、阻滞或折返。',
      heartTargets: ['av-node']
    },
    {
      id: 'his',
      name: '希氏束 / 束支',
      enName: 'His & Bundle Branches',
      shortEn: 'His-BB',
      cellType: '快反应特化传导',
      color: '#38bdf8',
      restMv: -90,
      peakMv: 32,
      minScale: -95,
      maxScale: 40,
      ecgLink: 'PR段末期至 QRS波起点',
      ionMechanism:
        '兴奋越过房室结后经希氏束与左右束支沿室间隔高速下传；若某侧束支阻滞，对应心室只能经心肌缓慢扩布而明显延迟。',
      heartTargets: ['his-bundle', 'left-bundle', 'right-bundle']
    },
    {
      id: 'purkinje',
      name: '浦肯野纤维',
      enName: 'Purkinje Fibers',
      shortEn: 'Purkinje',
      cellType: '超快传导网络',
      color: '#2dd4bf',
      restMv: -90,
      peakMv: 35,
      minScale: -95,
      maxScale: 40,
      ecgLink: '同步触发 QRS波群',
      ionMechanism:
        '心脏传导最快部位（2~4 m/s），具有显著1期切迹与最长动作电位时程，保证左右心室肌几乎同步除极。',
      heartTargets: ['purkinje-left', 'purkinje-right']
    },
    {
      id: 'ventricle',
      name: '心室肌',
      enName: 'Ventricular Muscle',
      shortEn: 'Ventricle',
      cellType: '快反应工作心肌（实线内膜 / 虚线外膜）',
      color: '#f87171',
      secondaryColor: '#c084fc',
      restMv: -90,
      peakMv: 30,
      minScale: -95,
      maxScale: 40,
      ecgLink: '0期=QRS · 2期=ST段 · 3期=T波',
      ionMechanism:
        '0期快 Na⁺ 内流形成 QRS波群；2期平台期对应等电位 ST段；心外膜先于心内膜复极形成正向 T波（异常除极顺序常伴继发 ST-T 改变，T波与 QRS 主波方向相反）。',
      heartTargets: ['rv', 'lv', 'septum']
    }
  ];

  function cloneChannels(overrides) {
    return BASE_CHANNELS.map((ch) => {
      const ov = overrides && overrides[ch.id];
      return ov ? Object.assign({}, ch, ov) : Object.assign({}, ch);
    });
  }

  /**
   * Evaluates a Fast-Response AP across a list of beat onset times within [0, duration).
   * Handles periodic wrapping cleanly and picks the most recently fired active beat.
   */
  function evalMultiFastAP(tMs, duration, onsets, baseCfg) {
    const rest = baseCfg.rest;
    if (!onsets || !onsets.length) {
      return { mv: rest, norm: 0, phase: '4', phaseLabel: '4期 静息期', isDepolarizing: false, isActive: false };
    }
    const t = M.wrapTime(tMs, duration);
    let bestDt = Infinity;
    let bestItem = null;

    for (let i = 0; i < onsets.length; i++) {
      const item = typeof onsets[i] === 'number' ? { onset: onsets[i] } : onsets[i];
      const dt = M.elapsedSince(t, item.onset, duration);
      if (dt < bestDt) {
        bestDt = dt;
        bestItem = item;
      }
    }

    const cfg = Object.assign({}, baseCfg, bestItem);
    const activeSpan = cfg.upstrokeDur + cfg.phase1Dur + cfg.phase2Dur + cfg.phase3Dur;
    if (bestDt >= activeSpan) {
      return { mv: rest, norm: 0, phase: '4', phaseLabel: '4期 静息期', isDepolarizing: false, isActive: false };
    }
    return M.evalFastResponseAP(t, duration, cfg);
  }

  /**
   * Evaluates a Slow-Response Nodal AP across multiple beat events in a periodic window.
   * Supports partial/decremental sub-threshold beats (`ampScale < 1`) for AV blocks!
   */
  function evalMultiSlowAP(tMs, duration, events, baseCfg) {
    const mdp = baseCfg.mdp;
    const threshold = baseCfg.threshold;
    const peak = baseCfg.peak;

    if (!events || !events.length) {
      return { mv: mdp, norm: 0, phase: '4', phaseLabel: '4期 静息/舒张', isDepolarizing: false, isActive: false };
    }

    const t = M.wrapTime(tMs, duration);
    // Find most recent event AND next upcoming event to compute clean inter-beat Phase 4 drift
    let prevDt = Infinity;
    let prevEv = null;
    let nextWait = Infinity;

    for (let i = 0; i < events.length; i++) {
      const ev = typeof events[i] === 'number' ? { onset: events[i] } : events[i];
      const dt = M.elapsedSince(t, ev.onset, duration);
      if (dt < prevDt) {
        prevDt = dt;
        prevEv = ev;
      }
      const wait = M.elapsedSince(ev.onset, t, duration);
      if (wait > 0 && wait < nextWait) {
        nextWait = wait;
      }
    }

    const evCfg = Object.assign({}, baseCfg, prevEv);
    const upDur = evCfg.upstrokeDur;
    const repolDur = evCfg.repolDur;
    const activeDur = upDur + repolDur;
    const ampScale = evCfg.ampScale !== undefined ? evCfg.ampScale : 1;
    const effPeak = M.lerp(threshold, peak, ampScale);

    if (prevDt < activeDur) {
      // Active depolarization or repolarization of prevEv
      if (prevDt < upDur) {
        const u = prevDt / Math.max(1, upDur);
        const blend = 0.35 * M.smoothstep(0, 1, u) + 0.65 * Math.sin((u * Math.PI) / 2);
        const mv = M.lerp(threshold, effPeak, blend);
        const norm = M.clamp((mv - mdp) / (peak - mdp), 0, 1);
        return {
          mv,
          norm,
          phase: '0',
          phaseLabel: ampScale < 0.7 ? '0期 递减阻滞' : '0期 缓慢除极',
          isDepolarizing: true,
          isActive: true
        };
      }
      const u = (prevDt - upDur) / Math.max(1, repolDur);
      const ease = 0.5 - 0.5 * Math.cos(u * Math.PI);
      const mv = M.lerp(effPeak, mdp, ease);
      const norm = M.clamp((mv - mdp) / (peak - mdp), 0, 1);
      return {
        mv,
        norm,
        phase: '3',
        phaseLabel: '3期 复极',
        isDepolarizing: false,
        isActive: prevDt < activeDur * 0.85
      };
    }

    // Phase 4 between end of prevEv and start of next event
    const p4Elapsed = prevDt - activeDur;
    const p4Total = Math.max(1, p4Elapsed + (nextWait === Infinity ? duration - activeDur : nextWait));
    const u = M.clamp(p4Elapsed / p4Total, 0, 1);
    const rise = Math.pow(u, evCfg.phase4Power || 1.5);
    const mv = M.lerp(mdp, threshold, rise);
    const norm = M.clamp((mv - mdp) / (peak - mdp), 0, 1);

    return {
      mv,
      norm,
      phase: '4',
      phaseLabel: evCfg.isPacemaker ? '4期 自动除极' : '4期 静息/舒张',
      isDepolarizing: false,
      isActive: false
    };
  }

  /**
   * Evaluates traveling conduction waves across an array of { start, end, tail } specs.
   */
  function evalMultiWave(tMs, duration, specs) {
    if (!specs || !specs.length) return { head: 0, tail: 0, intensity: 0 };
    let best = { head: 0, tail: 0, intensity: 0 };
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const w = M.evalConductionWave(tMs, duration, sp.start, sp.end, sp.tail || 44);
      if (w.intensity > best.intensity) {
        best = w;
      }
    }
    return best;
  }

  /**
   * Evaluates maximum mechanical contraction envelope across an array of { start, peak, end, amp? }.
   */
  function evalMultiContraction(tMs, duration, specs) {
    if (!specs || !specs.length) return 0;
    let maxVal = 0;
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const c = M.evalContraction(tMs, duration, sp.start, sp.peak, sp.end) * (sp.amp !== undefined ? sp.amp : 1);
      if (c > maxVal) maxVal = c;
    }
    return maxVal;
  }

  /**
   * Evaluates sweep progress (0..1) across multiple beat onset times.
   */
  function evalMultiSweep(tMs, duration, onsets, sweepDur, activeWindow) {
    if (!onsets || !onsets.length) return 0;
    const t = M.wrapTime(tMs, duration);
    let bestDt = Infinity;
    for (let i = 0; i < onsets.length; i++) {
      const onset = typeof onsets[i] === 'number' ? onsets[i] : onsets[i].onset;
      const dt = M.elapsedSince(t, onset, duration);
      if (dt < bestDt) bestDt = dt;
    }
    if (bestDt >= activeWindow) return 0;
    return M.clamp(bestDt / Math.max(1, sweepDur), 0, 1);
  }

  function getChamberStatus(ap, contraction, filling, fibrillation) {
    if (fibrillation && fibrillation > 0.4) {
      return { text: '高频颤动', kind: 'fib' };
    }
    if (ap.phase === '0' || ap.phase === '1') return { text: '快速除极', kind: 'depol' };
    if (contraction > 0.34) return { text: '活跃收缩', kind: 'systole' };
    if (ap.phase === '2') return { text: '平台激动', kind: 'plateau' };
    if (ap.phase === '3') return { text: '复极舒张', kind: 'repol' };
    if (filling > 0.25) return { text: '被动充盈', kind: 'fill' };
    return { text: '静息舒张', kind: 'rest' };
  }

  /**
   * Standard Lead II P-QRS-T component generators for composing complex multi-beat strips.
   */
  function pWaveAt(t, pStart, pDur, dur, amp) {
    return M.periodicAsymGaussian(t, pStart + pDur * 0.5, amp !== undefined ? amp : 0.155, pDur * 0.21, pDur * 0.2, dur);
  }

  function narrowQRSAt(t, qrsStart, qrsDur, dur, scale) {
    const sc = scale !== undefined ? scale : 1;
    const q = M.periodicAsymGaussian(t, qrsStart + qrsDur * 0.14, -0.13 * sc, qrsDur * 0.055, qrsDur * 0.06, dur);
    const r = M.periodicAsymGaussian(t, qrsStart + qrsDur * 0.45, 1.26 * sc, qrsDur * 0.092, qrsDur * 0.092, dur);
    const s = M.periodicAsymGaussian(t, qrsStart + qrsDur * 0.77, -0.23 * sc, qrsDur * 0.068, qrsDur * 0.075, dur);
    return q + r + s;
  }

  function tWaveAt(t, tStart, tDur, dur, amp) {
    return M.periodicAsymGaussian(t, tStart + tDur * 0.58, amp !== undefined ? amp : 0.32, tDur * 0.25, tDur * 0.175, dur);
  }

  /**
   * Standard wide bizarre ectopic ventricular QRS + discordant T wave (PVC / VT / Escape beat)
   */
  function wideEctopicBeatAt(t, onset, qrsDur, tDur, dur, polarity) {
    const pol = polarity !== undefined ? polarity : -1; // -1 = predominantly negative/bizarre LV PVC, +1 = tall broad R
    const r1 = M.periodicAsymGaussian(t, onset + qrsDur * 0.34, pol * 1.15, qrsDur * 0.14, qrsDur * 0.18, dur);
    const notch = M.periodicAsymGaussian(t, onset + qrsDur * 0.66, pol * 0.62, qrsDur * 0.13, qrsDur * 0.16, dur);
    // Discordant T wave (opposite polarity to main QRS deflection)
    const tWave = M.periodicAsymGaussian(t, onset + qrsDur + tDur * 0.56, -pol * 0.42, tDur * 0.26, tDur * 0.22, dur);
    return r1 + notch + tWave;
  }

  CardioSim.RhythmHelpers = {
    BASE_CHANNELS,
    cloneChannels,
    evalMultiFastAP,
    evalMultiSlowAP,
    evalMultiWave,
    evalMultiContraction,
    evalMultiSweep,
    getChamberStatus,
    pWaveAt,
    narrowQRSAt,
    tWaveAt,
    wideEctopicBeatAt
  };
})(window);
