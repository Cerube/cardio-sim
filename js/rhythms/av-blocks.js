/**
 * CardioSim - Atrioventricular (AV) Conduction Blocks
 * 1. 一度房室传导阻滞 (1st-Degree AV Block) — fixed markedly prolonged PR (>260 ms)
 * 2. 二度 I 型房室阻滞 / 文氏现象 (Mobitz I Wenckebach, 3:2) — progressive PR prolongation then dropped QRS
 * 3. 二度 II 型房室阻滞 (Mobitz II, 3:2) — constant PR with sudden His-Purkinje dropped QRS
 * 4. 三度（完全性）房室传导阻滞 (3rd-Degree Complete AV Block) — complete AV dissociation (independent atrial & ventricular rates!)
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});
  const M = CardioSim.Math;
  const H = CardioSim.RhythmHelpers;

  /**
   * Shared multi-beat AV block composer (handles 1st-degree, Mobitz I, Mobitz II, and 3rd-degree!)
   */
  function buildAVBlockCycle(opts) {
    const {
      rhythmId,
      hr,
      dur,
      pBeats,     // array of { pStart, pDur, conducted, pr?, blockSite?: 'av'|'his' }
      vBeats,     // array of { qrsStart, qrsDur, stDur, tDur, isWideEscape? }
      intervals,
      channels,
      segments,
      jumpTargets,
      staticBlocks // e.g. ['av'] for complete block, or dynamic
    } = opts;

    const saOnsets = pBeats.map((b) => M.wrapTime(b.pStart - 20, dur));
    const raOnsets = pBeats.map((b) => b.pStart);
    const laOnsets = pBeats.map((b) => M.wrapTime(b.pStart + b.pDur * 0.28, dur));

    const avEvents = pBeats.map((b) => {
      if (!b.conducted && b.blockSite === 'av') {
        return {
          onset: M.wrapTime(b.pStart + b.pDur * 0.45, dur),
          ampScale: 0.36,
          upstrokeDur: 55,
          repolDur: 85
        };
      }
      const pr = b.pr || 165;
      const slowUp = M.clamp(pr - 80, 65, 195);
      return {
        onset: M.wrapTime(b.pStart + b.pDur * 0.44, dur),
        ampScale: 1.0,
        upstrokeDur: slowUp,
        repolDur: Math.round(M.clamp(slowUp * 1.15, 105, 165))
      };
    });

    // Normal supraventricular conducted beats use His-Purkinje; low ventricular escape beats bypass anterograde His-Purkinje!
    const conductedVBeats = vBeats.filter((v) => !v.isWideEscape);
    const hasOnlyWideEscape = vBeats.length > 0 && conductedVBeats.length === 0;

    const hisOnsets = conductedVBeats.map((v) => M.wrapTime(v.qrsStart - 22, dur));
    const purkOnsets = conductedVBeats.map((v) => M.wrapTime(v.qrsStart - 2, dur));
    const vEndoOnsets = vBeats.map((v) => M.wrapTime(v.qrsStart + (v.isWideEscape ? 8 : 13), dur));
    const vEpiOnsets = vBeats.map((v) => M.wrapTime(v.qrsStart + (v.isWideEscape ? 42 : 34), dur));
    const sepOnsets = vBeats.map((v) => M.wrapTime(v.qrsStart + (v.isWideEscape ? 26 : 2), dur));
    const rvOnsets = vBeats.map((v) => M.wrapTime(v.qrsStart + (v.isWideEscape ? 48 : 15), dur));
    const lvOnsets = vBeats.map((v) => M.wrapTime(v.qrsStart + (v.isWideEscape ? 6 : 12), dur));

    const interWaves = pBeats.map((b) => ({ start: M.wrapTime(b.pStart - 6, dur), end: M.wrapTime(b.pStart + b.pDur * 0.54, dur), tail: 44 }));
    const bachWaves = pBeats.map((b) => ({ start: M.wrapTime(b.pStart - 2, dur), end: M.wrapTime(b.pStart + b.pDur * 0.68, dur), tail: 44 }));

    const hisWaves = conductedVBeats.map((v) => ({ start: M.wrapTime(v.qrsStart - 24, dur), end: M.wrapTime(v.qrsStart - 4, dur), tail: 34 }));
    const lbbWaves = conductedVBeats.map((v) => ({ start: M.wrapTime(v.qrsStart - 14, dur), end: M.wrapTime(v.qrsStart + 14, dur), tail: 40 }));
    const rbbWaves = conductedVBeats.map((v) => ({ start: M.wrapTime(v.qrsStart - 12, dur), end: M.wrapTime(v.qrsStart + 18, dur), tail: 40 }));
    const purkLWaves = conductedVBeats.map((v) => ({ start: M.wrapTime(v.qrsStart - 2, dur), end: M.wrapTime(v.qrsStart + v.qrsDur * 0.72, dur), tail: 52 }));
    const purkRWaves = conductedVBeats.map((v) => ({ start: M.wrapTime(v.qrsStart, dur), end: M.wrapTime(v.qrsStart + v.qrsDur * 0.8, dur), tail: 52 }));

    const raContSpecs = pBeats.map((b) => ({ start: b.pStart + 28, peak: b.pStart + b.pDur + 8, end: b.pStart + b.pDur + 84 }));
    const laContSpecs = pBeats.map((b) => ({ start: b.pStart + 52, peak: b.pStart + b.pDur + 32, end: b.pStart + b.pDur + 108 }));
    const rvContSpecs = vBeats.map((v) => ({ start: v.qrsStart + 36, peak: v.qrsStart + v.qrsDur + v.stDur + 20, end: v.qrsStart + v.qrsDur + v.stDur + v.tDur + 34 }));
    const lvContSpecs = vBeats.map((v) => ({ start: v.qrsStart + 30, peak: v.qrsStart + v.qrsDur + v.stDur + 26, end: v.qrsStart + v.qrsDur + v.stDur + v.tDur + 40 }));

    // Ventricular passive filling bump whenever RA / LA contracts (even on dropped beats!)
    const rvFillSpecs = pBeats.map((b) => ({ start: b.pStart + 46, peak: b.pStart + b.pDur + 30, end: b.pStart + b.pDur + 112, amp: 0.9 }));
    const lvFillSpecs = pBeats.map((b) => ({ start: b.pStart + 68, peak: b.pStart + b.pDur + 52, end: b.pStart + b.pDur + 132, amp: 0.92 }));

    const refV = vBeats[0] || { qrsDur: 90, stDur: 105, tDur: 155 };
    const vBase = {
      rest: -90,
      peak: 30,
      notch: 16,
      dome: 16,
      plateauEnd: 1,
      upstrokeDur: 3,
      phase1Dur: 10,
      phase2Dur: Math.max(55, refV.stDur + 68),
      phase3Dur: Math.max(70, refV.tDur - 14)
    };
    const vEpiBase = Object.assign({}, vBase, {
      notch: 8,
      dome: 14,
      plateauEnd: -2,
      phase2Dur: Math.max(40, refV.stDur + 42),
      phase3Dur: Math.max(60, refV.tDur - 34)
    });

    const atrBase = { rest: -85, peak: 20, notch: 8, plateauEnd: -16, upstrokeDur: 4, phase1Dur: 12, phase2Dur: 84, phase3Dur: 86 };

    function sampleECG(tMs) {
      const t = M.wrapTime(tMs, dur);
      let mv = 0;
      for (let i = 0; i < pBeats.length; i++) {
        mv += H.pWaveAt(t, pBeats[i].pStart, pBeats[i].pDur, dur, 0.155);
      }
      for (let j = 0; j < vBeats.length; j++) {
        const v = vBeats[j];
        if (v.isWideEscape) {
          // Lower-lateral LV escape propagates superior-rightward -> predominantly negative wide QRS in Lead II + discordant upright T wave
          mv += H.wideEctopicBeatAt(t, v.qrsStart, v.qrsDur, v.tDur, dur, -1);
        } else {
          mv += H.narrowQRSAt(t, v.qrsStart, v.qrsDur, dur, 1);
          mv += H.tWaveAt(t, v.qrsStart + v.qrsDur + v.stDur, v.tDur, dur, 0.31);
        }
      }
      return { mv };
    }

    function sampleAP(channelId, tMs) {
      const t = M.wrapTime(tMs, dur);
      if (channelId === 'sa') {
        return H.evalMultiSlowAP(t, dur, saOnsets, {
          isPacemaker: true, upstrokeDur: 50, repolDur: 118, mdp: -60, threshold: -40, peak: 10, phase4Power: 1.45
        });
      }
      if (channelId === 'atrium') return H.evalMultiFastAP(t, dur, raOnsets, atrBase);
      if (channelId === 'av') {
        return H.evalMultiSlowAP(t, dur, avEvents, {
          isPacemaker: false, upstrokeDur: 78, repolDur: 132, mdp: -62, threshold: -54, peak: 5, phase4Power: 1.6
        });
      }
      if (channelId === 'his') {
        if (hasOnlyWideEscape) {
          return { mv: -90, norm: 0, phase: '4', phaseLabel: '阻滞未下传', isDepolarizing: false, isActive: false };
        }
        return H.evalMultiFastAP(t, dur, hisOnsets, Object.assign({}, vBase, { peak: 32, notch: 12 }));
      }
      if (channelId === 'purkinje') {
        if (hasOnlyWideEscape) {
          return { mv: -90, norm: 0, phase: '4', phaseLabel: '未走希浦通路', isDepolarizing: false, isActive: false };
        }
        return H.evalMultiFastAP(t, dur, purkOnsets, Object.assign({}, vBase, { peak: 35, notch: 4, dome: 9, phase2Dur: vBase.phase2Dur + 14 }));
      }
      const endo = H.evalMultiFastAP(t, dur, vEndoOnsets, vBase);
      const epi = H.evalMultiFastAP(t, dur, vEpiOnsets, vEpiBase);
      return Object.assign({}, endo, { secondaryMv: epi.mv, secondaryNorm: epi.norm, secondaryPhase: epi.phase });
    }

    function sampleHeartState(tMs) {
      const t = M.wrapTime(tMs, dur);
      const saAP = sampleAP('sa', t);
      const avAP = sampleAP('av', t);
      const raAP = H.evalMultiFastAP(t, dur, raOnsets, atrBase);
      const laAP = H.evalMultiFastAP(t, dur, laOnsets, atrBase);
      const rvAP = H.evalMultiFastAP(t, dur, rvOnsets, vBase);
      const lvAP = H.evalMultiFastAP(t, dur, lvOnsets, vBase);
      const sepAP = H.evalMultiFastAP(t, dur, sepOnsets, vBase);

      const raCont = H.evalMultiContraction(t, dur, raContSpecs);
      const laCont = H.evalMultiContraction(t, dur, laContSpecs);
      const rvCont = H.evalMultiContraction(t, dur, rvContSpecs);
      const lvCont = H.evalMultiContraction(t, dur, lvContSpecs);
      const rvFill = M.clamp(H.evalMultiContraction(t, dur, rvFillSpecs) * (1 - rvCont), 0, 1);
      const lvFill = M.clamp(H.evalMultiContraction(t, dur, lvFillSpecs) * (1 - lvCont), 0, 1);

      const tricuspid = M.clamp((1 - M.smoothstep(0.06, 0.24, rvCont)) * (0.72 + 0.28 * raCont), 0, 1);
      const mitral = M.clamp((1 - M.smoothstep(0.06, 0.24, lvCont)) * (0.72 + 0.28 * laCont), 0, 1);
      const pulmonary = M.smoothstep(0.28, 0.64, rvCont);
      const aortic = M.smoothstep(0.3, 0.66, lvCont);

      // Compute active block markers (either persistent or flashing on dropped beat!)
      const activeBlocks = staticBlocks ? staticBlocks.slice() : [];
      pBeats.forEach((b) => {
        if (!b.conducted && b.blockSite) {
          const dt = M.elapsedSince(t, b.pStart + 35, dur);
          if (dt < 260 && activeBlocks.indexOf(b.blockSite) === -1) {
            activeBlocks.push(b.blockSite);
          }
        }
      });

      return {
        pathology: {
          blocks: activeBlocks,
          kentBundle: false,
          ectopicFocus: rhythmId === 'av-block-3' ? 'lv-escape' : null
        },
        nodes: {
          saNode: { intensity: M.clamp((saAP.mv + 44) / 54, 0, 1), mv: saAP.mv, phase: saAP.phase },
          avNode: { intensity: M.clamp((avAP.mv + 54) / 59, 0, 1), mv: avAP.mv, phase: avAP.phase }
        },
        pathways: {
          internodal: H.evalMultiWave(t, dur, interWaves),
          bachmann: H.evalMultiWave(t, dur, bachWaves),
          hisBundle: H.evalMultiWave(t, dur, hisWaves),
          leftBundle: H.evalMultiWave(t, dur, lbbWaves),
          rightBundle: H.evalMultiWave(t, dur, rbbWaves),
          purkinjeLeft: H.evalMultiWave(t, dur, purkLWaves),
          purkinjeRight: H.evalMultiWave(t, dur, purkRWaves)
        },
        chambers: {
          ra: {
            intensity: M.clamp((raAP.mv + 78) / 98, 0, 1),
            surge: H.evalMultiWave(t, dur, interWaves).intensity,
            depolSweep: H.evalMultiSweep(t, dur, raOnsets, 58, 240),
            repolSweep: H.evalMultiSweep(t, dur, raOnsets.map((x) => x + 98), 90, 125),
            mv: raAP.mv,
            phase: raAP.phase,
            contraction: raCont,
            filling: (1 - raCont) * 0.35,
            fibrillation: 0,
            status: H.getChamberStatus(raAP, raCont, (1 - raCont) * 0.35, 0)
          },
          la: {
            intensity: M.clamp((laAP.mv + 78) / 98, 0, 1),
            surge: H.evalMultiWave(t, dur, bachWaves).intensity,
            depolSweep: H.evalMultiSweep(t, dur, laOnsets, 60, 240),
            repolSweep: H.evalMultiSweep(t, dur, laOnsets.map((x) => x + 98), 90, 125),
            mv: laAP.mv,
            phase: laAP.phase,
            contraction: laCont,
            filling: (1 - laCont) * 0.35,
            fibrillation: 0,
            status: H.getChamberStatus(laAP, laCont, (1 - laCont) * 0.35, 0)
          },
          rv: {
            intensity: M.clamp((rvAP.mv + 83) / 113, 0, 1),
            surge: H.evalMultiWave(t, dur, purkRWaves).intensity,
            depolSweep: H.evalMultiSweep(t, dur, rvOnsets, refV.qrsDur * 0.72, refV.qrsDur + refV.stDur + refV.tDur + 30),
            repolSweep: H.evalMultiSweep(t, dur, vBeats.map((v) => v.qrsStart + v.qrsDur + v.stDur), refV.tDur * 0.92, refV.tDur + 35),
            mv: rvAP.mv,
            phase: rvAP.phase,
            contraction: rvCont,
            filling: rvFill,
            fibrillation: 0,
            status: H.getChamberStatus(rvAP, rvCont, rvFill, 0)
          },
          lv: {
            intensity: M.clamp((lvAP.mv + 83) / 113, 0, 1),
            surge: H.evalMultiWave(t, dur, purkLWaves).intensity,
            depolSweep: H.evalMultiSweep(t, dur, lvOnsets, refV.qrsDur * 0.72, refV.qrsDur + refV.stDur + refV.tDur + 30),
            repolSweep: H.evalMultiSweep(t, dur, vBeats.map((v) => v.qrsStart + v.qrsDur + v.stDur), refV.tDur * 0.95, refV.tDur + 38),
            mv: lvAP.mv,
            phase: lvAP.phase,
            contraction: lvCont,
            filling: lvFill,
            fibrillation: 0,
            status: H.getChamberStatus(lvAP, lvCont, lvFill, 0)
          },
          septum: {
            intensity: M.clamp((sepAP.mv + 83) / 113, 0, 1),
            surge: H.evalMultiWave(t, dur, lbbWaves).intensity,
            depolSweep: H.evalMultiSweep(t, dur, sepOnsets, 44, refV.qrsDur + refV.stDur + refV.tDur),
            mv: sepAP.mv,
            phase: sepAP.phase,
            contraction: (rvCont + lvCont) * 0.5
          }
        },
        valves: { tricuspid, mitral, pulmonary, aortic },
        vessels: { paPulse: pulmonary * rvCont, aortaPulse: aortic * lvCont, svcFlow: 0.5, ivcFlow: 0.5, pvFlow: 0.5 }
      };
    }

    function getSegmentAt(tMs) {
      const t = M.wrapTime(tMs, dur);
      for (let i = 0; i < segments.length; i++) {
        if (t >= segments[i].startMs && t < segments[i].endMs) return segments[i];
      }
      return segments[segments.length - 1];
    }

    const firstP = pBeats[0] || { pStart: 60, pDur: 90 };
    const firstV = vBeats[0] || { qrsStart: 280, qrsDur: 90, stDur: 100, tDur: 150 };

    return {
      rhythmId,
      hr,
      durationMs: dur,
      intervals,
      milestones: {
        saOnset: Math.max(12, firstP.pStart - 20),
        pStart: firstP.pStart,
        pEnd: firstP.pStart + firstP.pDur,
        qrsStart: firstV.qrsStart,
        qrsEnd: firstV.qrsStart + firstV.qrsDur,
        stEnd: firstV.qrsStart + firstV.qrsDur + firstV.stDur,
        tStart: firstV.qrsStart + firstV.qrsDur + firstV.stDur,
        tEnd: firstV.qrsStart + firstV.qrsDur + firstV.stDur + firstV.tDur
      },
      segments,
      jumpTargets,
      channels,
      sampleECG,
      sampleAP,
      sampleHeartState,
      getSegmentAt
    };
  }

  // ===========================================================================
  // 1. FIRST-DEGREE AV BLOCK (一度房室传导阻滞)
  // ===========================================================================
  function computeAVBlock1(hrInput) {
    const hr = M.clamp(Math.round(hrInput || 70), 55, 92);
    const rr = Math.round(60000 / hr);
    const pStart = 58;
    const pDur = 90;
    const pr = Math.min(285, Math.round(rr * 0.34)); // Markedly prolonged >200 ms!
    const qrsStart = pStart + pr;
    const qrsDur = 90;
    const qt = Math.round(402 * Math.sqrt(rr / 1000));
    const tDur = Math.round(qt * 0.44);
    const stDur = Math.max(46, qt - qrsDur - tDur);

    const channels = H.cloneChannels({
      av: {
        ecgLink: 'PR间期显著延长至 >200 ms（无脱落）',
        ionMechanism: '房室结慢反应传导进一步减慢，动作电位上升支拉长，导致 PR 段及 PR 间期显著延长，但每个窦性 P波最终仍能 1:1 下传心室。'
      }
    });

    const segments = [
      { id: 'tp_pre', groupId: 'tp', label: 'TP段', shortLabel: 'TP', startMs: 0, endMs: pStart, color: '#64748b', title: 'TP段 · 舒张末期', electrical: '窦房结正常起搏准备。', mechanical: '全心舒张充盈。' },
      { id: 'p', groupId: 'p', label: 'P波', shortLabel: 'P波', startMs: pStart, endMs: pStart + pDur, color: '#fb923c', title: 'P波 · 正常窦性心房除极', electrical: '窦房结按时触发右、左心房除极，P波形态正常。', mechanical: '心房先于心室明显提前收缩排血。' },
      { id: 'pr', groupId: 'pr', label: '显著延长PR段', shortLabel: `延长PR(${pr}ms)`, startMs: pStart + pDur, endMs: qrsStart, color: '#f43f5e', title: `一度房室阻滞核心特征 · PR间期延长至 ${pr} ms`, electrical: '电冲动在房室结内严重滞留缓慢爬行（房室结动作电位显著拉长），体表 PR 间期明显超过正常上限（200 ms）。', mechanical: '心房收缩早已结束，心室延迟等待后才迎来激动。' },
      { id: 'qrs', groupId: 'qrs', label: 'QRS波群', shortLabel: 'QRS', startMs: qrsStart, endMs: qrsStart + qrsDur, color: '#38bdf8', title: 'QRS波群 · 延迟但正常的 1:1 心室除极', electrical: '冲动最终穿过房室结进入正常希浦系统，形成正常窄 QRS 波群，无搏动脱落。', mechanical: '左右心室正常同步收缩。' },
      { id: 'st', groupId: 'st', label: 'ST段', shortLabel: 'ST段', startMs: qrsStart + qrsDur, endMs: qrsStart + qrsDur + stDur, color: '#a78bfa', title: 'ST段 · 心室平台期', electrical: '心室肌处于 2期平台期。', mechanical: '心室正常向主动脉与肺动脉射血。' },
      { id: 't', groupId: 't', label: 'T波', shortLabel: 'T波', startMs: qrsStart + qrsDur + stDur, endMs: qrsStart + qt, color: '#34d399', title: 'T波 · 正常心室复极', electrical: '心室肌 3期正常复极。', mechanical: '射血结束，半月瓣关闭。' },
      { id: 'tp', groupId: 'tp', label: 'TP段', shortLabel: 'TP', startMs: qrsStart + qt, endMs: rr, color: '#64748b', title: 'TP段 · 心室舒张期', electrical: '全心恢复静息电位，等待下一次窦性起搏。', mechanical: '房室瓣开放，被动充盈。' }
    ];

    return buildAVBlockCycle({
      rhythmId: 'av-block-1',
      hr,
      dur: rr,
      pBeats: [{ pStart, pDur, conducted: true, pr }],
      vBeats: [{ qrsStart, qrsDur, stDur, tDur }],
      intervals: { rr, pr, qrs: qrsDur, qt, qtc: Math.round(qt / Math.sqrt(rr / 1000)) },
      channels,
      segments,
      jumpTargets: segments.filter((s) => s.id !== 'tp_pre'),
      staticBlocks: []
    });
  }

  // ===========================================================================
  // 2. SECOND-DEGREE AV BLOCK MOBITZ I / WENCKEBACH (二度 I 型文氏现象 3:2)
  // ===========================================================================
  function computeMobitzI(hrInput) {
    const atrialHR = M.clamp(Math.round(hrInput || 75), 60, 95);
    const pp = Math.round(60000 / atrialHR);
    const dur = pp * 3; // 3 P waves -> 2 conducted QRS + 1 dropped beat (3:2 Wenckebach!)

    const pDur = 88;
    const pr1 = 175;
    const pr2 = Math.min(285, Math.round(pp * 0.36)); // Progressively longer!
    const qrsDur = 88;
    const stDur = 96;
    const tDur = 146;

    const p1 = 55;
    const p2 = p1 + pp;
    const p3 = p1 + pp * 2;
    const q1 = p1 + pr1;
    const q2 = p2 + pr2;

    const channels = H.cloneChannels({
      av: {
        ecgLink: 'PR 逐搏递增（文氏递减传导）直至第 3 搏阻滞脱落',
        ionMechanism: '房室结逐搏陷入相对不应期，传导速度递减（PR 175 → 285 ms），至第 3 个 P波彻底落入绝对不应期发生阻滞脱落，随后恢复。'
      }
    });

    const segments = [
      { id: 'b1_p', groupId: 'b1', label: '第1搏 (PR正常)', shortLabel: `P1→PR ${pr1}`, startMs: 0, endMs: q1, color: '#fb923c', title: `文氏周期第 1 搏 · PR = ${pr1} ms`, electrical: '经过前一次脱落休整后，房室结传导恢复良好，第 1 个 P波以较短 PR 下传。', mechanical: '心房先收缩，心室随之充盈。' },
      { id: 'b1_v', groupId: 'b1', label: 'QRS1', shortLabel: 'QRS1-T', startMs: q1, endMs: p2, color: '#38bdf8', title: '第 1 搏正常下传心室', electrical: '希浦系统与心室肌正常除极复极，形成窄 QRS 与正向 T波。', mechanical: '双心室正常收缩射血。' },
      { id: 'b2_p', groupId: 'b2', label: '第2搏 (PR延长)', shortLabel: `P2→PR ${pr2}`, startMs: p2, endMs: q2, color: '#f472b6', title: `文氏周期第 2 搏 · PR 显著延长至 ${pr2} ms`, electrical: '房室结尚未完全恢复，传导明显变慢（递减传导），PR 段肉眼可见地拉长。', mechanical: '心房收缩后等待更久，心室才迟缓激动。' },
      { id: 'b2_v', groupId: 'b2', label: 'QRS2', shortLabel: 'QRS2-T', startMs: q2, endMs: p3, color: '#a78bfa', title: '第 2 搏延迟下传心室', electrical: '冲动勉强挤过房室结，仍引发窄 QRS，但留给房室结的恢复时间已极短。', mechanical: '心室延迟收缩，随后迅速迎来第 3 个 P波。' },
      { id: 'b3_drop', groupId: 'drop', label: '第3搏 QRS脱落!', shortLabel: 'P3 受阻脱落✕', startMs: p3, endMs: dur, color: '#f43f5e', title: '文氏脱落 · P3 遇房室结阻滞，QRS 完全脱落！', electrical: '第 3 个窦性 P波正常激动左右心房，但在房室结处发生递减阻滞（红色✕标记），希氏束、浦肯野与心室肌均保持 -90 mV 静息，出现长间歇！', mechanical: '只有左右心房空收缩一次，左右心室未搏动（发生漏搏）；房室结借此长间歇得以恢复。' }
    ];

    return buildAVBlockCycle({
      rhythmId: 'av-block-2-1',
      hr: Math.round((atrialHR * 2) / 3), // Ventricular effective rate
      dur,
      pBeats: [
        { pStart: p1, pDur, conducted: true, pr: pr1 },
        { pStart: p2, pDur, conducted: true, pr: pr2 },
        { pStart: p3, pDur, conducted: false, blockSite: 'av' }
      ],
      vBeats: [
        { qrsStart: q1, qrsDur, stDur, tDur },
        { qrsStart: q2, qrsDur, stDur, tDur }
      ],
      intervals: { rr: '文氏长短', pr: `${pr1}→${pr2}↗`, qrs: qrsDur, qt: qrsDur + stDur + tDur, qtc: '3:2文氏' },
      channels,
      segments,
      jumpTargets: [
        { id: 'b1', label: `第1搏(PR ${pr1})`, startMs: p1, endMs: q1 + qrsDur, color: '#fb923c' },
        { id: 'b2', label: `第2搏(PR ${pr2})`, startMs: p2, endMs: q2 + qrsDur, color: '#f472b6' },
        { id: 'drop', label: '第3搏脱落✕', startMs: p3, endMs: dur, color: '#f43f5e' }
      ],
      staticBlocks: []
    });
  }

  // ===========================================================================
  // 3. SECOND-DEGREE AV BLOCK MOBITZ II (二度 II 型房室阻滞 3:2)
  // ===========================================================================
  function computeMobitzII(hrInput) {
    const atrialHR = M.clamp(Math.round(hrInput || 75), 60, 95);
    const pp = Math.round(60000 / atrialHR);
    const dur = pp * 3;

    const pDur = 88;
    const pr = 165; // Strictly CONSTANT PR before dropped beat!
    const qrsDur = 104;
    const stDur = 92;
    const tDur = 148;

    const p1 = 55;
    const p2 = p1 + pp;
    const p3 = p1 + pp * 2;
    const q1 = p1 + pr;
    const q2 = p2 + pr;

    const channels = H.cloneChannels({
      his: {
        ecgLink: 'PR 恒定不变，但希浦系突发全或无阻滞脱落！',
        ionMechanism: '病灶常位于房室结以下（希氏束内或双侧束支），呈“全或无”传导特性：下传时 PR 恒定不变（希氏束内阻滞 QRS 可接近正常，双束支水平常伴宽 QRS），突发受阻时第 3 搏完全脱落，进展为三度阻滞风险高。'
      }
    });

    const segments = [
      { id: 'm1', groupId: 'm1', label: '第1搏 (固定PR)', shortLabel: `P1·PR${pr}`, startMs: 0, endMs: p2, color: '#38bdf8', title: `二度 II 型第 1 搏 · PR 固定 ${pr} ms`, electrical: 'P波经房室结与希氏束正常下传，PR 间期恒定。', mechanical: '房室顺序收缩射血。' },
      { id: 'm2', groupId: 'm2', label: '第2搏 (同PR)', shortLabel: `P2·PR${pr}`, startMs: p2, endMs: p3, color: '#a78bfa', title: `二度 II 型第 2 搏 · PR 仍严格恒定 ${pr} ms`, electrical: '与文氏不同，脱落前 PR 间期丝毫未延长，极具隐蔽性与高危性。', mechanical: '心室再次正常搏动。' },
      { id: 'm3_drop', groupId: 'drop', label: '第3搏突发阻滞!', shortLabel: 'P3 希氏束阻滞✕', startMs: p3, endMs: dur, color: '#f43f5e', title: '二度 II 型突发漏搏 · 希浦系全或无阻滞！', electrical: '第 3 个窦性 P波顺利通过心房与房室结，却在希氏束突发阻滞（红色✕标记），心室完全无 QRS 波群！', mechanical: '左右心室突发一次停搏漏跳，临床易致阿-斯综合征晕厥，常需起搏器保护。' }
    ];

    return buildAVBlockCycle({
      rhythmId: 'av-block-2-2',
      hr: Math.round((atrialHR * 2) / 3),
      dur,
      pBeats: [
        { pStart: p1, pDur, conducted: true, pr },
        { pStart: p2, pDur, conducted: true, pr },
        { pStart: p3, pDur, conducted: false, blockSite: 'his' }
      ],
      vBeats: [
        { qrsStart: q1, qrsDur, stDur, tDur },
        { qrsStart: q2, qrsDur, stDur, tDur }
      ],
      intervals: { rr: '突发漏搏', pr: `恒${pr}ms`, qrs: qrsDur, qt: qrsDur + stDur + tDur, qtc: '3:2莫氏' },
      channels,
      segments,
      jumpTargets: [
        { id: 'm1', label: `第1搏(PR ${pr})`, startMs: p1, endMs: q1 + qrsDur, color: '#38bdf8' },
        { id: 'm2', label: `第2搏(同PR)`, startMs: p2, endMs: q2 + qrsDur, color: '#a78bfa' },
        { id: 'drop', label: '希氏束突发脱落✕', startMs: p3, endMs: dur, color: '#f43f5e' }
      ],
      staticBlocks: []
    });
  }

  // ===========================================================================
  // 4. THIRD-DEGREE (COMPLETE) AV BLOCK (三度完全性房室传导阻滞)
  // ===========================================================================
  function computeAVBlock3(hrInput) {
    const ventHR = M.clamp(Math.round(hrInput || 38), 30, 48); // Slow ventricular escape rate
    const vRR = Math.round(60000 / ventHR);
    const dur = vRR * 2; // 2 slow independent ventricular escape beats (~3150 ms)
    const atrialPP = Math.round(dur / 4); // 4 fast completely independent sinus P waves (~75 BPM!)
    const atrialHR = Math.round(60000 / atrialPP);

    const pDur = 88;
    const pBeats = [0, 1, 2, 3].map((k) => ({
      pStart: Math.round(k * atrialPP + 65),
      pDur,
      conducted: false,
      blockSite: 'av'
    }));

    // 2 slow independent wide ventricular escape beats completely out-of-phase with P waves!
    const vQrsDur = 138;
    const vStDur = 90;
    const vTDur = 185;
    const v1 = Math.round(vRR * 0.28);
    const v2 = Math.round(vRR * 1.28);

    const vBeats = [
      { qrsStart: v1, qrsDur: vQrsDur, stDur: vStDur, tDur: vTDur, isWideEscape: true },
      { qrsStart: v2, qrsDur: vQrsDur, stDur: vStDur, tDur: vTDur, isWideEscape: true }
    ];

    const channels = H.cloneChannels({
      av: {
        ecgLink: '完全阻滞 ✕：所有心房冲动均无法下传心室',
        ionMechanism: '房室交界区电传导完全中断，形成绝对电屏障，窦房结与心室彻底失联。'
      },
      his: {
        ecgLink: '前向传导中断（低位室性逸搏不经希氏束下传）',
        ionMechanism: '窦性心房冲动在阻滞灶受阻无法进入希氏束；此处演示低位心室肌逸搏心律，故希氏束与束支不主导前向激动。'
      },
      purkinje: {
        ecgLink: '未主导此次宽 QRS 室性逸搏',
        ionMechanism: '低位心室异位起搏点直接经普通心室肌缓慢跨室扩布（未走希浦高速网），因此形成宽大畸形 QRS（138 ms）。'
      },
      ventricle: {
        ecgLink: `低位室性逸搏 (${ventHR} BPM) · 宽大负向 QRS + 反向直立 T波`,
        ionMechanism: '左室心尖侧壁低位起搏点以 30~48 次/分自主发放逸搏激动（向量背离 II 导联呈宽大负向 QRS、伴反向直立 T波），与 P波毫无关联，呈完全性“房室分离”！'
      }
    });

    const segments = [
      { id: 'p1_alone', groupId: 'p_alone', label: '独立窦性P波', shortLabel: '独立P1', startMs: 0, endMs: v1, color: '#fb923c', title: `完全房室分离 · 独立心房搏动 (房率 ${atrialHR} BPM)`, electrical: '窦房结按自己节奏触发 P波与左右心房收缩，但在房室结处被彻底阻断（红色✕），无法触发心室。', mechanical: '仅右/左心房收缩，心室仍在漫长等待自身逸搏。' },
      { id: 'v1_esc', groupId: 'escape', label: '室性逸搏1', shortLabel: '室性逸搏1', startMs: v1, endMs: v1 + vQrsDur + vStDur + vTDur, color: '#f43f5e', title: `低位室性逸搏 (室率 ${ventHR} BPM) · 宽大畸形 QRS`, electrical: '左室心尖侧壁低位起搏点自主发放冲动（不经希浦系统前向下传），II 导联呈宽大负向主波 QRS 与反向直立 T波，与前方 P波无任何固定 PR 关系。', mechanical: '左右心室缓慢而独立地收缩射血，心排血量明显偏低。' },
      { id: 'dissoc_mid', groupId: 'p_alone', label: '独立P波穿行', shortLabel: '独立P2/P3', startMs: v1 + vQrsDur + vStDur + vTDur, endMs: v2, color: '#f472b6', title: 'P-P 规则、R-R 规则，但两者毫无关联！', electrical: '可见连续的独立 P波按自身恒定周期规律出现，却完全无法驱动心室。', mechanical: '在心脏模型中直观呈现“心房跳心房的，心室跳心室的”房室分离奇观！' },
      { id: 'v2_esc', groupId: 'escape', label: '室性逸搏2', shortLabel: '室性逸搏2', startMs: v2, endMs: dur, color: '#f43f5e', title: '下一次独立室性逸搏', electrical: '心室以缓慢稳定的逸搏周期（R-R 恒定）维持最低限度泵血，属危急心律失常。', mechanical: '若偶遇心房与心室恰好同时收缩，可见剧烈大炮音与颈静脉搏动。' }
    ];

    return buildAVBlockCycle({
      rhythmId: 'av-block-3',
      hr: ventHR,
      dur,
      pBeats,
      vBeats,
      intervals: { rr: vRR, pr: '完全分离', qrs: vQrsDur, qt: vQrsDur + vStDur + vTDur, qtc: `房${atrialHR}/室${ventHR}` },
      channels,
      segments,
      jumpTargets: [
        { id: 'p_alone', label: '独立P波(受阻)', startMs: pBeats[0].pStart, endMs: pBeats[0].pStart + 180, color: '#fb923c' },
        { id: 'escape', label: '低位室性逸搏', startMs: v1, endMs: v1 + vQrsDur + 40, color: '#f43f5e' },
        { id: 'p_mid', label: '游离P3(无QRS)', startMs: pBeats[2].pStart, endMs: pBeats[2].pStart + 180, color: '#f472b6' }
      ],
      staticBlocks: ['av']
    });
  }

  CardioSim.RhythmRegistry.register({
    id: 'av-block-1',
    name: '一度房室传导阻滞',
    englishName: '1st-Degree AV Block',
    group: '房室传导阻滞',
    category: 'warning',
    badge: '传导延迟',
    defaultHR: 70,
    hrRange: { min: 55, max: 92 },
    description: '每个窦性 P波均能 1:1 下传心室，但房室结延搁显著加重，PR 间期固定超过 200 ms。',
    computeCycle: computeAVBlock1
  });

  CardioSim.RhythmRegistry.register({
    id: 'av-block-2-1',
    name: '二度 I 型房室阻滞（文氏）',
    englishName: 'Mobitz I (Wenckebach)',
    group: '房室传导阻滞',
    category: 'abnormal',
    badge: '文氏递减',
    defaultHR: 75,
    hrRange: { min: 60, max: 95 },
    description: 'PR 间期逐搏进行性延长，直至某一 P波在房室结阻滞而发生 QRS 脱落，随后周而复始。',
    computeCycle: computeMobitzI
  });

  CardioSim.RhythmRegistry.register({
    id: 'av-block-2-2',
    name: '二度 II 型房室阻滞（莫氏）',
    englishName: 'Mobitz II AV Block',
    group: '房室传导阻滞',
    category: 'abnormal',
    badge: '高危阻滞',
    defaultHR: 75,
    hrRange: { min: 60, max: 95 },
    description: '下传心搏的 PR 间期严格恒定不变，但希浦系统突发“全或无”阻滞导致 QRS 突然脱落。',
    computeCycle: computeMobitzII
  });

  CardioSim.RhythmRegistry.register({
    id: 'av-block-3',
    name: '三度（完全性）房室阻滞',
    englishName: '3rd-Degree AV Block',
    group: '房室传导阻滞',
    category: 'critical',
    badge: '危急 · 房室分离',
    defaultHR: 38,
    hrRange: { min: 30, max: 48 },
    description: '房室传导完全中断，心房按窦性频率跳动，心室靠低位缓慢逸搏维持，呈现完全房室分离！',
    computeCycle: computeAVBlock3
  });
})(window);
