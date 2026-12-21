/**
 * CardioSim - Supraventricular Arrhythmias
 * 1. 心房颤动 (Atrial Fibrillation, AFib) — chaotic f-waves, irregularly irregular RR, atrial fibrillation shimmer
 * 2. 心房扑动 (Atrial Flutter, 3:1) — classic sawtooth F-waves (~300/min), regular 3:1 AV conduction
 * 3. 阵发性室上性心动过速 (PSVT / AVNRT) — AV nodal reentry, rapid regular narrow-QRS tachycardia
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});
  const M = CardioSim.Math;
  const H = CardioSim.RhythmHelpers;

  // ===========================================================================
  // 1. ATRIAL FIBRILLATION (心房颤动)
  // ===========================================================================
  function computeAFibCycle(hrInput) {
    const hr = M.clamp(Math.round(hrInput || 105), 70, 145);
    const meanRR = 60000 / hr;
    // 4 irregularly irregular beats spanning one showcase strip
    const ratios = [0.76, 1.26, 0.88, 1.1];
    const rrs = ratios.map((r) => Math.round(meanRR * r));
    const dur = rrs.reduce((a, b) => a + b, 0);

    const qrsDur = 86;
    const tDur = Math.round(M.clamp(142 * Math.sqrt(meanRR / 1000), 108, 152));
    const stDur = Math.round(M.clamp(90 * Math.sqrt(meanRR / 1000), 58, 108));

    // Ventricular QRS onset positions across the irregular strip
    const qrsStarts = [];
    let acc = 115;
    for (let i = 0; i < rrs.length; i++) {
      qrsStarts.push(acc);
      acc += rrs[i];
    }

    // Build AV node events: mix of blocked sub-threshold fibrillatory bombardments + conducted beats
    const avEvents = [];
    const blockInterval = 155;
    for (let t0 = 30; t0 < dur - 30; t0 += blockInterval) {
      const nearConducted = qrsStarts.some((q) => Math.abs(q - 95 - t0) < 95);
      if (!nearConducted) {
        avEvents.push({ onset: t0, ampScale: 0.42, upstrokeDur: 42, repolDur: 64 });
      }
    }
    qrsStarts.forEach((q) => {
      avEvents.push({ onset: M.wrapTime(q - 92, dur), ampScale: 1.0, upstrokeDur: 64, repolDur: 108 });
    });

    // Build irregular rapid atrial micro-reentry fibrillatory spikes (~380-460/min)
    const atrialFires = [];
    let afT = 18;
    let seed = 1;
    while (afT < dur - 45) {
      const jitter = Math.round(125 + 32 * Math.sin(seed * 2.3) + 18 * Math.cos(seed * 4.1));
      atrialFires.push({
        onset: afT,
        peak: 4 + 8 * Math.sin(seed * 1.7),
        phase2Dur: 24 + (seed % 3) * 8,
        phase3Dur: 36 + (seed % 2) * 10
      });
      afT += jitter;
      seed++;
    }

    const hisOnsets = qrsStarts.map((q) => M.wrapTime(q - 20, dur));
    const purkOnsets = qrsStarts.map((q) => M.wrapTime(q - 3, dur));
    const vEndoOnsets = qrsStarts.map((q) => M.wrapTime(q + 12, dur));
    const vEpiOnsets = qrsStarts.map((q) => M.wrapTime(q + 32, dur));
    const sepOnsets = qrsStarts.map((q) => M.wrapTime(q + 2, dur));
    const rvOnsets = qrsStarts.map((q) => M.wrapTime(q + 15, dur));
    const lvOnsets = qrsStarts.map((q) => M.wrapTime(q + 11, dur));

    const hisWaves = qrsStarts.map((q) => ({ start: M.wrapTime(q - 22, dur), end: M.wrapTime(q - 4, dur), tail: 30 }));
    const lbbWaves = qrsStarts.map((q) => ({ start: M.wrapTime(q - 12, dur), end: M.wrapTime(q + 14, dur), tail: 36 }));
    const rbbWaves = qrsStarts.map((q) => ({ start: M.wrapTime(q - 10, dur), end: M.wrapTime(q + 16, dur), tail: 36 }));
    const purkLWaves = qrsStarts.map((q) => ({ start: M.wrapTime(q - 2, dur), end: M.wrapTime(q + 60, dur), tail: 48 }));
    const purkRWaves = qrsStarts.map((q) => ({ start: M.wrapTime(q, dur), end: M.wrapTime(q + 64, dur), tail: 48 }));

    // Preceding RR interval for each beat determines diastolic filling (Frank-Starling preload -> variable stroke volume / 脉搏短绌!)
    const prevRRs = qrsStarts.map((_, idx) => rrs[(idx + rrs.length - 1) % rrs.length]);
    const beatAmps = prevRRs.map((prr) => M.clamp(0.42 + 0.56 * (prr / meanRR), 0.7, 1.14));

    const rvContSpecs = qrsStarts.map((q, idx) => ({
      start: M.wrapTime(q + 34, dur),
      peak: M.wrapTime(q + qrsDur + stDur + 14, dur),
      end: M.wrapTime(q + qrsDur + stDur + tDur + 26, dur),
      amp: beatAmps[idx]
    }));
    const lvContSpecs = qrsStarts.map((q, idx) => ({
      start: M.wrapTime(q + 30, dur),
      peak: M.wrapTime(q + qrsDur + stDur + 20, dur),
      end: M.wrapTime(q + qrsDur + stDur + tDur + 34, dur),
      amp: beatAmps[idx]
    }));

    const channels = H.cloneChannels({
      sa: {
        ecgLink: '被房颤高频折返波超速抑制',
        ionMechanism: '多发微折返波（350~600 次/分）持续侵入并超速抑制窦房结，窦房结丧失主导起搏功能。'
      },
      atrium: {
        ecgLink: 'P波消失，代之以不规则颤动 f波',
        ionMechanism: '左右心房内存在大量快速无序微折返小波，心房肌动作电位时程显著缩短且形态大小不一，心房失去有效机械收缩。'
      },
      av: {
        ecgLink: '随机隐匿传导滤波 → RR间期绝对不齐',
        ionMechanism: '房室结不应期对高频房颤波进行不规则“门控过滤”，仅少数冲动得以完整下传心室，导致典型“绝对不规则”心室率。'
      }
    });

    // Build clinical timeline segments across the multi-beat strip
    const segments = [];
    let cursor = 0;
    qrsStarts.forEach((q, idx) => {
      if (q > cursor) {
        segments.push({
          id: `fwave_${idx}`,
          groupId: 'fwave',
          label: 'f波基线',
          shortLabel: 'f波',
          startMs: cursor,
          endMs: q,
          color: '#fb923c',
          title: '房颤 f波 · 心房高频无序颤动（无 P波）',
          electrical:
            '窦性 P波完全消失，心房肌呈 350~600 次/分无序微折返颤动，体表基线呈细小不等的颤动波（f波）；房室结处于不应期阻挡多数冲动。',
          mechanical: '左右心房仅微弱颤动而无有效收缩（丧失约 20% 心房辅泵功能），左心耳易血流淤滞形成血栓。'
        });
      }
      const qEnd = q + qrsDur;
      const tEnd = Math.min(dur, qEnd + stDur + tDur);
      segments.push({
        id: `qrs_${idx}`,
        groupId: idx === 2 ? 'qrs_long' : 'qrs',
        label: `第${idx + 1}搏 QRS`,
        shortLabel: `QRS${idx + 1}`,
        startMs: q,
        endMs: qEnd,
        color: '#38bdf8',
        title: `房颤下传第 ${idx + 1} 搏（前 RR 间期：${prevRRs[idx]} ms${idx === 1 ? ' · 短间歇弱搏' : idx === 2 ? ' · 长间歇强搏' : ''}）`,
        electrical: '一次房颤冲动恰好越过房室结不应期，沿正常希浦系统快速下传，形成形态正常的窄 QRS 波群。',
        mechanical: '左右心室同步收缩，但因前次舒张充盈时间长短不一（Frank-Starling 机制），短 RR 后搏出量偏弱、长 RR 后搏出量增强（脉搏短绌）。'
      });
      segments.push({
        id: `stt_${idx}`,
        groupId: 't',
        label: 'ST-T',
        shortLabel: 'ST-T',
        startMs: qEnd,
        endMs: tEnd,
        color: '#34d399',
        title: 'ST-T 期 · 心室射血与复极（背景仍伴 f波）',
        electrical: '心室肌处于 2期平台与 3期复极，同时心房内部仍持续发生高频无序微折返电活动。',
        mechanical: '心室收缩射血并随后舒张，等待下一次随机下传的激动。'
      });
      cursor = tEnd;
    });
    if (cursor < dur) {
      segments.push({
        id: 'fwave_tail',
        groupId: 'fwave',
        label: 'f波基线',
        shortLabel: 'f波',
        startMs: cursor,
        endMs: dur,
        color: '#fb923c',
        title: '房颤 f波 · 绝对不齐的舒张间歇',
        electrical: 'RR 间期长短不一，长间歇期间体表可清晰看到杂乱无章的 f波。',
        mechanical: '心室完全依赖被动舒张充盈，缺乏心房末期收缩辅泵。'
      });
    }

    function fWaveNoise(t) {
      // Periodic multi-harmonic chaotic f-wave baseline (~380-480/min)
      const w = (2 * Math.PI * t) / dur;
      return (
        0.042 * Math.sin(w * 15 + 0.4) +
        0.032 * Math.sin(w * 23 + 1.9) +
        0.024 * Math.cos(w * 31 + 0.8) +
        0.018 * Math.sin(w * 43 + 2.7)
      );
    }

    function sampleECG(tMs) {
      const t = M.wrapTime(tMs, dur);
      let mv = fWaveNoise(t);
      for (let i = 0; i < qrsStarts.length; i++) {
        const q = qrsStarts[i];
        // Slight physiological amplitude variance matching preceding RR filling (beat 1 = shortest RR, beat 2 = longest RR)
        const ampScale = i === 2 ? 1.06 : i === 1 ? 0.93 : 1.0;
        mv += H.narrowQRSAt(t, q, qrsDur, dur, ampScale);
        mv += H.tWaveAt(t, q + qrsDur + stDur, tDur, dur, 0.27 * ampScale);
      }
      return { mv };
    }

    const vBase = {
      rest: -90,
      peak: 30,
      notch: 16,
      dome: 16,
      plateauEnd: 1,
      upstrokeDur: 3,
      phase1Dur: 10,
      phase2Dur: Math.max(46, stDur + 62),
      phase3Dur: Math.max(66, tDur - 18)
    };
    const vEpiBase = Object.assign({}, vBase, {
      notch: 8,
      dome: 14,
      plateauEnd: -2,
      phase2Dur: Math.max(34, stDur + 36),
      phase3Dur: Math.max(58, tDur - 34)
    });

    function sampleAP(channelId, tMs) {
      const t = M.wrapTime(tMs, dur);
      if (channelId === 'sa') {
        // Suppressed SA node with tiny electrotonic ripple
        const w = (2 * Math.PI * t) / dur;
        const mv = -57 + 2.5 * Math.sin(w * 17) + 1.5 * Math.cos(w * 29);
        return { mv, norm: 0.08, phase: '4', phaseLabel: '被超速抑制', isDepolarizing: false, isActive: false };
      }
      if (channelId === 'atrium') {
        const ap = H.evalMultiFastAP(t, dur, atrialFires, {
          rest: -74,
          peak: 8,
          notch: -4,
          plateauEnd: -28,
          upstrokeDur: 5,
          phase1Dur: 8,
          phase2Dur: 26,
          phase3Dur: 38
        });
        return Object.assign({}, ap, { phaseLabel: '高频微折返' });
      }
      if (channelId === 'av') {
        return H.evalMultiSlowAP(t, dur, avEvents, {
          isPacemaker: false,
          upstrokeDur: 60,
          repolDur: 104,
          mdp: -62,
          threshold: -52,
          peak: 5,
          phase4Power: 1.4
        });
      }
      if (channelId === 'his') {
        return H.evalMultiFastAP(t, dur, hisOnsets, Object.assign({}, vBase, { peak: 32, notch: 12 }));
      }
      if (channelId === 'purkinje') {
        return H.evalMultiFastAP(t, dur, purkOnsets, Object.assign({}, vBase, { peak: 35, notch: 4, dome: 9, phase2Dur: vBase.phase2Dur + 14 }));
      }
      const endo = H.evalMultiFastAP(t, dur, vEndoOnsets, vBase);
      const epi = H.evalMultiFastAP(t, dur, vEpiOnsets, vEpiBase);
      return Object.assign({}, endo, { secondaryMv: epi.mv, secondaryNorm: epi.norm, secondaryPhase: epi.phase });
    }

    function sampleHeartState(tMs) {
      const t = M.wrapTime(tMs, dur);
      const avAP = sampleAP('av', t);
      const atrAP = sampleAP('atrium', t);
      const rvAP = H.evalMultiFastAP(t, dur, rvOnsets, vBase);
      const lvAP = H.evalMultiFastAP(t, dur, lvOnsets, vBase);
      const sepAP = H.evalMultiFastAP(t, dur, sepOnsets, vBase);

      const rvCont = H.evalMultiContraction(t, dur, rvContSpecs);
      const lvCont = H.evalMultiContraction(t, dur, lvContSpecs);
      const rvFill = M.clamp((1 - rvCont) * 0.45, 0, 1);
      const lvFill = M.clamp((1 - lvCont) * 0.45, 0, 1);

      const tricuspid = 1 - M.smoothstep(0.06, 0.24, rvCont);
      const mitral = 1 - M.smoothstep(0.06, 0.24, lvCont);
      const pulmonary = M.smoothstep(0.28, 0.64, rvCont);
      const aortic = M.smoothstep(0.3, 0.66, lvCont);

      // Chaotic atrial highlight intensity shimmering continuously on RA & LA
      const w = (2 * Math.PI * t) / dur;
      const raShimmer = 0.45 + 0.35 * Math.sin(w * 21 + 0.3);
      const laShimmer = 0.45 + 0.35 * Math.cos(w * 25 + 1.4);

      return {
        pathology: { blocks: [], kentBundle: false, ectopicFocus: 'afib' },
        nodes: {
          saNode: { intensity: 0.08, mv: -57, phase: '4' },
          avNode: { intensity: M.clamp((avAP.mv + 54) / 59, 0, 1), mv: avAP.mv, phase: avAP.phase }
        },
        pathways: {
          internodal: { head: 0, tail: 0, intensity: 0 },
          bachmann: { head: 0, tail: 0, intensity: 0 },
          hisBundle: H.evalMultiWave(t, dur, hisWaves),
          leftBundle: H.evalMultiWave(t, dur, lbbWaves),
          rightBundle: H.evalMultiWave(t, dur, rbbWaves),
          purkinjeLeft: H.evalMultiWave(t, dur, purkLWaves),
          purkinjeRight: H.evalMultiWave(t, dur, purkRWaves)
        },
        chambers: {
          ra: {
            intensity: raShimmer,
            surge: 0.25,
            depolSweep: 1,
            repolSweep: 0,
            mv: atrAP.mv,
            phase: atrAP.phase,
            contraction: 0,
            filling: 0.15,
            fibrillation: 0.92,
            status: { text: '高频颤动', kind: 'fib' }
          },
          la: {
            intensity: laShimmer,
            surge: 0.25,
            depolSweep: 1,
            repolSweep: 0,
            mv: atrAP.mv - 4,
            phase: atrAP.phase,
            contraction: 0,
            filling: 0.15,
            fibrillation: 0.95,
            status: { text: '高频颤动', kind: 'fib' }
          },
          rv: {
            intensity: M.clamp((rvAP.mv + 83) / 113, 0, 1),
            surge: H.evalMultiWave(t, dur, purkRWaves).intensity,
            depolSweep: H.evalMultiSweep(t, dur, rvOnsets, qrsDur * 0.72, qrsDur + stDur + tDur + 20),
            repolSweep: H.evalMultiSweep(t, dur, qrsStarts.map((q) => q + qrsDur + stDur), tDur * 0.92, tDur + 30),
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
            depolSweep: H.evalMultiSweep(t, dur, lvOnsets, qrsDur * 0.72, qrsDur + stDur + tDur + 20),
            repolSweep: H.evalMultiSweep(t, dur, qrsStarts.map((q) => q + qrsDur + stDur), tDur * 0.95, tDur + 34),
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
            depolSweep: H.evalMultiSweep(t, dur, sepOnsets, qrsDur * 0.45, qrsDur + stDur + tDur),
            mv: sepAP.mv,
            phase: sepAP.phase,
            contraction: (rvCont + lvCont) * 0.5
          }
        },
        valves: { tricuspid, mitral, pulmonary, aortic },
        vessels: { paPulse: pulmonary * rvCont, aortaPulse: aortic * lvCont, svcFlow: 0.45, ivcFlow: 0.45, pvFlow: 0.45 }
      };
    }

    function getSegmentAt(tMs) {
      const t = M.wrapTime(tMs, dur);
      for (let i = 0; i < segments.length; i++) {
        if (t >= segments[i].startMs && t < segments[i].endMs) return segments[i];
      }
      return segments[segments.length - 1];
    }

    const jumpTargets = [
      { id: 'fwave', label: 'f波颤动基线', startMs: segments[0].startMs, endMs: segments[0].endMs, color: '#fb923c' },
      { id: 'qrs', label: '短RR弱搏', startMs: qrsStarts[1], endMs: qrsStarts[1] + qrsDur, color: '#38bdf8' },
      { id: 'qrs_long', label: '长RR强搏', startMs: qrsStarts[2], endMs: qrsStarts[2] + qrsDur, color: '#a78bfa' },
      { id: 't', label: 'ST-T复极', startMs: qrsStarts[2] + qrsDur, endMs: qrsStarts[2] + qrsDur + stDur + tDur, color: '#34d399' }
    ];

    return {
      rhythmId: 'atrial-fibrillation',
      hr,
      durationMs: dur,
      intervals: {
        rr: '绝对不齐',
        pr: '无P波',
        qrs: qrsDur,
        qt: qrsDur + stDur + tDur,
        qtc: Math.round((qrsDur + stDur + tDur) / Math.sqrt(meanRR / 1000))
      },
      milestones: { saOnset: 40, pStart: 40, pEnd: 110, qrsStart: qrsStarts[0], qrsEnd: qrsStarts[0] + qrsDur, stEnd: qrsStarts[0] + qrsDur + stDur, tStart: qrsStarts[0] + qrsDur + stDur, tEnd: qrsStarts[0] + qrsDur + stDur + tDur },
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
  // 2. ATRIAL FLUTTER 3:1 (心房扑动 3:1)
  // ===========================================================================
  function computeFlutterCycle(hrInput) {
    // Clamp ventricular HR to 85-112 BPM so 3:1 atrial flutter rate stays strictly within classic 255-336/min (250-350/min)!
    const hr = M.clamp(Math.round(hrInput || 100), 85, 112);
    const rr = Math.round(60000 / hr);
    const fPeriod = rr / 3; // e.g., 200 ms at 100 BPM (300/min atrial flutter rate!)
    const dur = rr * 2; // 2 ventricular beats = 6 classic sawtooth F-waves!

    const qrsDur = 86;
    const stDur = Math.round(M.clamp(82 * Math.sqrt(rr / 1000), 58, 98));
    const tDur = Math.round(M.clamp(132 * Math.sqrt(rr / 1000), 104, 146));

    const fOnsets = [];
    for (let k = 0; k < 6; k++) fOnsets.push(Math.round(k * fPeriod + 24));
    // Every 3rd F-wave conducts to ventricles!
    const qrsStarts = [Math.round(fPeriod * 1.15), Math.round(rr + fPeriod * 1.15)];

    const avEvents = fOnsets.map((fo, idx) => {
      const conducted = idx === 0 || idx === 3;
      return {
        onset: M.wrapTime(fo + 35, dur),
        ampScale: conducted ? 1.0 : 0.46,
        upstrokeDur: conducted ? 64 : 44,
        repolDur: conducted ? 102 : 68
      };
    });

    const hisOnsets = qrsStarts.map((q) => M.wrapTime(q - 20, dur));
    const purkOnsets = qrsStarts.map((q) => M.wrapTime(q - 3, dur));
    const vEndoOnsets = qrsStarts.map((q) => M.wrapTime(q + 12, dur));
    const vEpiOnsets = qrsStarts.map((q) => M.wrapTime(q + 32, dur));
    const rvOnsets = qrsStarts.map((q) => M.wrapTime(q + 15, dur));
    const lvOnsets = qrsStarts.map((q) => M.wrapTime(q + 11, dur));
    const sepOnsets = qrsStarts.map((q) => M.wrapTime(q + 2, dur));

    const channels = H.cloneChannels({
      sa: { ecgLink: '被右房大折返环超速抑制', ionMechanism: '右心房三尖瓣环逆钟向大折返环（约 300 次/分）主导节律，窦房结被超速抑制。' },
      atrium: { ecgLink: '形成规律锯齿状扑动 F波（~300次/分）', ionMechanism: '心房肌呈极快但高度规律的循环除极，体表 II 导联呈现典型连续锯齿状 F波（无等电位基线）。' },
      av: { ecgLink: '生理不应期呈 3:1 规律过滤下传', ionMechanism: '每 3 个心房扑动波中仅 1 个得以完整下传至希浦系统，其余 2 个遇房室结不应期受阻（临床 2:1 或 4:1 下传更常见，此处以 3:1 清晰展示连续锯齿 F波）。' }
    });

    const segments = [
      { id: 'f_1', groupId: 'f', label: '锯齿状 F波', shortLabel: 'F波', startMs: 0, endMs: qrsStarts[0], color: '#fb923c', title: `心房扑动 F波（房率 ${hr * 3} 次/分）`, electrical: '右心房大折返环以约 300 次/分规律循环激动，体表呈连续锯齿状扑动 F波。', mechanical: '心房高速规律微幅波动，排血效率下降。' },
      { id: 'qrs_1', groupId: 'qrs', label: '3:1 下传 QRS', shortLabel: 'QRS1', startMs: qrsStarts[0], endMs: qrsStarts[0] + qrsDur, color: '#38bdf8', title: '3:1 规律下传 · 窄 QRS 波群', electrical: '第 1 个扑动冲动越过房室结，经希浦系统快速激动心室形成正常窄 QRS。', mechanical: '心室规律收缩射血。' },
      { id: 'f_block', groupId: 'block', label: '房室阻滞 F波', shortLabel: '2个受阻F波', startMs: qrsStarts[0] + qrsDur, endMs: qrsStarts[1], color: '#f472b6', title: '房室结 3:1 生理过滤（2 个 F波受阻）', electrical: '后续 2 个心房扑动波抵达房室结时正值不应期，未能下传心室，仅见典型锯齿状 F波。', mechanical: '心室舒张充盈，保护心室率不至于高达 300 次/分。' },
      { id: 'qrs_2', groupId: 'qrs', label: '下一次 3:1 QRS', shortLabel: 'QRS2', startMs: qrsStarts[1], endMs: qrsStarts[1] + qrsDur, color: '#38bdf8', title: '周期性 3:1 规律下传 QRS', electrical: 'RR 间期规则整齐，每 3 个锯齿 F波固定下传 1 次心室搏动。', mechanical: '心室再次规律收缩向主、肺动脉射血。' },
      { id: 'f_tail', groupId: 'f', label: '锯齿状 F波', shortLabel: 'F波', startMs: qrsStarts[1] + qrsDur, endMs: dur, color: '#fb923c', title: '持续大折返 F波', electrical: '无平坦等电位基线，锯齿状扑动波周而复始。', mechanical: '心室转入舒张期。' }
    ];

    function sawtoothF(t) {
      // Classic Lead II negative-predominant sawtooth flutter wave
      const phase = ((t % fPeriod) + fPeriod) % fPeriod / fPeriod; // 0..1
      const down = -0.24 * Math.exp(-Math.pow((phase - 0.28) / 0.16, 2));
      const up = 0.11 * Math.exp(-Math.pow((phase - 0.76) / 0.22, 2));
      return down + up - 0.03;
    }

    function sampleECG(tMs) {
      const t = M.wrapTime(tMs, dur);
      let mv = sawtoothF(t);
      qrsStarts.forEach((q) => {
        mv += H.narrowQRSAt(t, q, qrsDur, dur, 1);
        mv += H.tWaveAt(t, q + qrsDur + stDur, tDur, dur, 0.22);
      });
      return { mv };
    }

    const vBase = { rest: -90, peak: 30, notch: 16, dome: 16, plateauEnd: 1, upstrokeDur: 3, phase1Dur: 10, phase2Dur: Math.max(46, stDur + 56), phase3Dur: Math.max(66, tDur - 18) };
    const vEpiBase = Object.assign({}, vBase, { notch: 8, dome: 14, plateauEnd: -2, phase2Dur: Math.max(34, stDur + 32), phase3Dur: Math.max(58, tDur - 34) });

    function sampleAP(channelId, tMs) {
      const t = M.wrapTime(tMs, dur);
      if (channelId === 'sa') {
        return { mv: -58, norm: 0.05, phase: '4', phaseLabel: '被折返抑制', isDepolarizing: false, isActive: false };
      }
      if (channelId === 'atrium') {
        return H.evalMultiFastAP(t, dur, fOnsets, {
          rest: -80, peak: 14, notch: 2, plateauEnd: -22, upstrokeDur: 4, phase1Dur: 10, phase2Dur: Math.round(fPeriod * 0.28), phase3Dur: Math.round(fPeriod * 0.34)
        });
      }
      if (channelId === 'av') {
        return H.evalMultiSlowAP(t, dur, avEvents, { isPacemaker: false, upstrokeDur: 58, repolDur: 96, mdp: -62, threshold: -52, peak: 5, phase4Power: 1.5 });
      }
      if (channelId === 'his') return H.evalMultiFastAP(t, dur, hisOnsets, Object.assign({}, vBase, { peak: 32, notch: 12 }));
      if (channelId === 'purkinje') return H.evalMultiFastAP(t, dur, purkOnsets, Object.assign({}, vBase, { peak: 35, notch: 4, dome: 9 }));
      const endo = H.evalMultiFastAP(t, dur, vEndoOnsets, vBase);
      const epi = H.evalMultiFastAP(t, dur, vEpiOnsets, vEpiBase);
      return Object.assign({}, endo, { secondaryMv: epi.mv, secondaryNorm: epi.norm, secondaryPhase: epi.phase });
    }

    function sampleHeartState(tMs) {
      const t = M.wrapTime(tMs, dur);
      const avAP = sampleAP('av', t);
      const raAP = sampleAP('atrium', t);
      const laAP = H.evalMultiFastAP(t, dur, fOnsets.map((x) => M.wrapTime(x + 28, dur)), {
        rest: -80, peak: 14, notch: 2, plateauEnd: -22, upstrokeDur: 4, phase1Dur: 10, phase2Dur: Math.round(fPeriod * 0.28), phase3Dur: Math.round(fPeriod * 0.34)
      });
      const rvAP = H.evalMultiFastAP(t, dur, rvOnsets, vBase);
      const lvAP = H.evalMultiFastAP(t, dur, lvOnsets, vBase);
      const sepAP = H.evalMultiFastAP(t, dur, sepOnsets, vBase);

      const raCont = H.evalMultiContraction(t, dur, fOnsets.map((f) => ({ start: f + 18, peak: f + 68, end: f + 130, amp: 0.36 })));
      const laCont = H.evalMultiContraction(t, dur, fOnsets.map((f) => ({ start: f + 42, peak: f + 92, end: f + 154, amp: 0.36 })));
      const rvCont = H.evalMultiContraction(t, dur, qrsStarts.map((q) => ({ start: q + 32, peak: q + qrsDur + stDur + 14, end: q + qrsDur + stDur + tDur + 22 })));
      const lvCont = H.evalMultiContraction(t, dur, qrsStarts.map((q) => ({ start: q + 28, peak: q + qrsDur + stDur + 18, end: q + qrsDur + stDur + tDur + 28 })));

      const tricuspid = 1 - M.smoothstep(0.06, 0.24, rvCont);
      const mitral = 1 - M.smoothstep(0.06, 0.24, lvCont);
      const pulmonary = M.smoothstep(0.28, 0.64, rvCont);
      const aortic = M.smoothstep(0.3, 0.66, lvCont);

      return {
        pathology: { blocks: [], kentBundle: false, ectopicFocus: 'ra-flutter' },
        nodes: {
          saNode: { intensity: 0.08, mv: -58, phase: '4' },
          avNode: { intensity: M.clamp((avAP.mv + 54) / 59, 0, 1), mv: avAP.mv, phase: avAP.phase }
        },
        pathways: {
          internodal: H.evalMultiWave(t, dur, fOnsets.map((f) => ({ start: f, end: f + 85, tail: 45 }))),
          bachmann: H.evalMultiWave(t, dur, fOnsets.map((f) => ({ start: f + 12, end: f + 95, tail: 45 }))),
          hisBundle: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q - 22, end: q - 4, tail: 30 }))),
          leftBundle: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q - 12, end: q + 14, tail: 36 }))),
          rightBundle: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q - 10, end: q + 16, tail: 36 }))),
          purkinjeLeft: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q - 2, end: q + 60, tail: 46 }))),
          purkinjeRight: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q, end: q + 64, tail: 46 })))
        },
        chambers: {
          ra: {
            intensity: M.clamp((raAP.mv + 74) / 88, 0, 1),
            surge: 0.25,
            depolSweep: H.evalMultiSweep(t, dur, fOnsets, fPeriod * 0.45, fPeriod * 0.85),
            repolSweep: 0,
            mv: raAP.mv,
            phase: raAP.phase,
            contraction: raCont,
            filling: 0.1,
            fibrillation: 0.22,
            status: { text: '快速扑动', kind: 'plateau' }
          },
          la: {
            intensity: M.clamp((laAP.mv + 74) / 88, 0, 1),
            surge: 0.22,
            depolSweep: H.evalMultiSweep(t, dur, fOnsets.map((x) => x + 28), fPeriod * 0.45, fPeriod * 0.85),
            repolSweep: 0,
            mv: laAP.mv,
            phase: laAP.phase,
            contraction: laCont,
            filling: 0.1,
            fibrillation: 0.2,
            status: { text: '快速扑动', kind: 'plateau' }
          },
          rv: {
            intensity: M.clamp((rvAP.mv + 83) / 113, 0, 1),
            surge: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q, end: q + 64, tail: 40 }))).intensity,
            depolSweep: H.evalMultiSweep(t, dur, rvOnsets, qrsDur * 0.72, qrsDur + stDur + tDur + 20),
            repolSweep: H.evalMultiSweep(t, dur, qrsStarts.map((q) => q + qrsDur + stDur), tDur * 0.92, tDur + 30),
            mv: rvAP.mv,
            phase: rvAP.phase,
            contraction: rvCont,
            filling: (1 - rvCont) * 0.45,
            fibrillation: 0,
            status: H.getChamberStatus(rvAP, rvCont, (1 - rvCont) * 0.45, 0)
          },
          lv: {
            intensity: M.clamp((lvAP.mv + 83) / 113, 0, 1),
            surge: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q - 2, end: q + 60, tail: 40 }))).intensity,
            depolSweep: H.evalMultiSweep(t, dur, lvOnsets, qrsDur * 0.72, qrsDur + stDur + tDur + 20),
            repolSweep: H.evalMultiSweep(t, dur, qrsStarts.map((q) => q + qrsDur + stDur), tDur * 0.95, tDur + 34),
            mv: lvAP.mv,
            phase: lvAP.phase,
            contraction: lvCont,
            filling: (1 - lvCont) * 0.45,
            fibrillation: 0,
            status: H.getChamberStatus(lvAP, lvCont, (1 - lvCont) * 0.45, 0)
          },
          septum: {
            intensity: M.clamp((sepAP.mv + 83) / 113, 0, 1),
            surge: 0.3,
            depolSweep: H.evalMultiSweep(t, dur, sepOnsets, qrsDur * 0.45, qrsDur + stDur + tDur),
            mv: sepAP.mv,
            phase: sepAP.phase,
            contraction: (rvCont + lvCont) * 0.5
          }
        },
        valves: { tricuspid, mitral, pulmonary, aortic },
        vessels: { paPulse: pulmonary * rvCont, aortaPulse: aortic * lvCont, svcFlow: 0.45, ivcFlow: 0.45, pvFlow: 0.45 }
      };
    }

    function getSegmentAt(tMs) {
      const t = M.wrapTime(tMs, dur);
      for (let i = 0; i < segments.length; i++) {
        if (t >= segments[i].startMs && t < segments[i].endMs) return segments[i];
      }
      return segments[segments.length - 1];
    }

    return {
      rhythmId: 'atrial-flutter',
      hr,
      durationMs: dur,
      intervals: { rr, pr: '3:1 房扑', qrs: qrsDur, qt: qrsDur + stDur + tDur, qtc: Math.round((qrsDur + stDur + tDur) / Math.sqrt(rr / 1000)) },
      milestones: { saOnset: 24, pStart: 24, pEnd: 120, qrsStart: qrsStarts[0], qrsEnd: qrsStarts[0] + qrsDur, stEnd: qrsStarts[0] + qrsDur + stDur, tStart: qrsStarts[0] + qrsDur + stDur, tEnd: qrsStarts[0] + qrsDur + stDur + tDur },
      segments,
      jumpTargets: [
        { id: 'f', label: '锯齿F波', startMs: 0, endMs: qrsStarts[0], color: '#fb923c' },
        { id: 'qrs', label: '3:1下传QRS', startMs: qrsStarts[0], endMs: qrsStarts[0] + qrsDur, color: '#38bdf8' },
        { id: 'block', label: '受阻F波', startMs: qrsStarts[0] + qrsDur, endMs: qrsStarts[1], color: '#f472b6' }
      ],
      channels,
      sampleECG,
      sampleAP,
      sampleHeartState,
      getSegmentAt
    };
  }

  // ===========================================================================
  // 3. PAROXYSMAL SUPRAVENTRICULAR TACHYCARDIA (阵发性室上速 PSVT / AVNRT)
  // ===========================================================================
  function computePSVTCycle(hrInput) {
    const hr = M.clamp(Math.round(hrInput || 175), 150, 210);
    const rr = Math.round(60000 / hr);
    const dur = rr * 2; // Show 2 consecutive rapid beats so high rate is unmistakably vivid

    const qrsDur = 76;
    const stDur = Math.round(rr * 0.16);
    const tDur = Math.round(rr * 0.36);

    const qrsStarts = [Math.round(rr * 0.24), Math.round(rr * 1.24)];
    const avOnsets = qrsStarts.map((q) => M.wrapTime(q - 48, dur));
    // Retrograde atrial activation occurs ALMOST SIMULTANEOUSLY with QRS (pseudo-S / buried P')!
    const retroAtriaOnsets = qrsStarts.map((q) => M.wrapTime(q + 38, dur));

    const channels = H.cloneChannels({
      sa: { ecgLink: '被房室结高频折返抑制', ionMechanism: '房室结双径路折返频率高达 150~210 次/分，完全压制窦房结自律性。' },
      av: { ecgLink: '慢径下传 + 快径逆传构成折返环核心', ionMechanism: '典型房室结折返性心动过速（AVNRT）：冲动在房室结慢径与快径间高速循环折返，同步向下激动心室并向上逆传心房。' },
      atrium: { ecgLink: '逆行 P\'波埋藏于 QRS 终末部', ionMechanism: '心房自房室结逆向激动，除极几乎与心室 QRS 同步发生，故体表常看不到清晰正向 P波（仅见 QRS 终末伪 S波）。' }
    });

    const segments = [
      { id: 'reentry_1', groupId: 'reentry', label: 'AVN 折返', shortLabel: '折返', startMs: 0, endMs: qrsStarts[0], color: '#f472b6', title: '房室结折返环 · 极速前向传导', electrical: '电冲动在房室结快慢双径路内高频折返，迅速驱动希浦系统（无正常窦性 P波）。', mechanical: '舒张期极短，心室充盈受限。' },
      { id: 'qrs_1', groupId: 'qrs', label: '极速窄QRS', shortLabel: 'QRS+逆P\'', startMs: qrsStarts[0], endMs: qrsStarts[0] + qrsDur + 22, color: '#38bdf8', title: `阵发性室上速 (${hr} BPM) · 窄QRS与逆行心房激动`, electrical: '希浦系统正常下传产生窄 QRS，同时房室结快径逆传使心房在 QRS 末期几乎同步除极（P\'波埋藏于 QRS 终末）。', mechanical: '心房与心室几乎同时收缩，房室瓣已关闭导致血液向颈静脉轻微反流（“蛙征”）。' },
      { id: 't_1', groupId: 't', label: '快速T波', shortLabel: 'T波', startMs: qrsStarts[0] + qrsDur + 22, endMs: qrsStarts[1], color: '#34d399', title: '极短 ST-T 复极期', electrical: '心动过速使平台期与复极期大幅紧缩，T波刚结束下一次折返冲动即刻到达。', mechanical: '每搏量下降，患者常感突发突止的剧烈心悸。' },
      { id: 'qrs_2', groupId: 'qrs', label: '连续窄QRS', shortLabel: 'QRS2', startMs: qrsStarts[1], endMs: qrsStarts[1] + qrsDur + 22, color: '#38bdf8', title: '高度规整的快速窄 QRS 节律', electrical: 'RR 间期绝对齐整（典型突发突止室上速特征）。', mechanical: '高频快速搏动。' },
      { id: 't_2', groupId: 't', label: '快速T波', shortLabel: 'T波', startMs: qrsStarts[1] + qrsDur + 22, endMs: dur, color: '#34d399', title: '极速复极并进入下一折返周期', electrical: '房室结折返环持续维持高频电激动。', mechanical: '舒张期极短。' }
    ];

    function sampleECG(tMs) {
      const t = M.wrapTime(tMs, dur);
      let mv = 0;
      qrsStarts.forEach((q) => {
        mv += H.narrowQRSAt(t, q, qrsDur, dur, 0.96);
        // Subtle retrograde pseudo-S notch right at end of QRS
        mv += M.periodicAsymGaussian(t, q + qrsDur + 8, -0.14, 10, 12, dur);
        mv += H.tWaveAt(t, q + qrsDur + stDur, tDur, dur, 0.22);
      });
      return { mv };
    }

    const vBase = { rest: -90, peak: 28, notch: 14, dome: 14, plateauEnd: 0, upstrokeDur: 3, phase1Dur: 8, phase2Dur: Math.max(36, stDur + 36), phase3Dur: Math.max(54, tDur - 14) };
    const vEpiBase = Object.assign({}, vBase, { notch: 6, dome: 12, plateauEnd: -3, phase2Dur: Math.max(26, stDur + 22), phase3Dur: Math.max(46, tDur - 24) });

    function sampleAP(channelId, tMs) {
      const t = M.wrapTime(tMs, dur);
      if (channelId === 'sa') return { mv: -58, norm: 0.05, phase: '4', phaseLabel: '被超速抑制', isDepolarizing: false, isActive: false };
      if (channelId === 'av') {
        return H.evalMultiSlowAP(t, dur, avOnsets.map((o) => ({ onset: o, upstrokeDur: 48, repolDur: 86 })), {
          isPacemaker: false, upstrokeDur: 48, repolDur: 86, mdp: -60, threshold: -50, peak: 8, phase4Power: 1.2
        });
      }
      if (channelId === 'atrium') {
        return H.evalMultiFastAP(t, dur, retroAtriaOnsets, {
          rest: -84, peak: 18, notch: 6, plateauEnd: -18, upstrokeDur: 4, phase1Dur: 8, phase2Dur: 44, phase3Dur: 54
        });
      }
      if (channelId === 'his') return H.evalMultiFastAP(t, dur, qrsStarts.map((q) => M.wrapTime(q - 18, dur)), Object.assign({}, vBase, { peak: 30 }));
      if (channelId === 'purkinje') return H.evalMultiFastAP(t, dur, qrsStarts.map((q) => M.wrapTime(q - 2, dur)), Object.assign({}, vBase, { peak: 34, notch: 4, dome: 8 }));
      const endo = H.evalMultiFastAP(t, dur, qrsStarts.map((q) => M.wrapTime(q + 10, dur)), vBase);
      const epi = H.evalMultiFastAP(t, dur, qrsStarts.map((q) => M.wrapTime(q + 26, dur)), vEpiBase);
      return Object.assign({}, endo, { secondaryMv: epi.mv, secondaryNorm: epi.norm, secondaryPhase: epi.phase });
    }

    function sampleHeartState(tMs) {
      const t = M.wrapTime(tMs, dur);
      const avAP = sampleAP('av', t);
      const atrAP = sampleAP('atrium', t);
      const rvAP = H.evalMultiFastAP(t, dur, qrsStarts.map((q) => q + 13), vBase);
      const lvAP = H.evalMultiFastAP(t, dur, qrsStarts.map((q) => q + 10), vBase);
      const sepAP = H.evalMultiFastAP(t, dur, qrsStarts.map((q) => q + 2), vBase);

      const aCont = H.evalMultiContraction(t, dur, retroAtriaOnsets.map((o) => ({ start: o + 18, peak: o + 58, end: o + 115, amp: 0.72 })));
      const rvCont = H.evalMultiContraction(t, dur, qrsStarts.map((q) => ({ start: q + 22, peak: q + qrsDur + stDur + 12, end: q + qrsDur + stDur + tDur + 12, amp: 0.85 })));
      const lvCont = H.evalMultiContraction(t, dur, qrsStarts.map((q) => ({ start: q + 20, peak: q + qrsDur + stDur + 14, end: q + qrsDur + stDur + tDur + 16, amp: 0.85 })));

      const tricuspid = 1 - M.smoothstep(0.08, 0.25, rvCont);
      const mitral = 1 - M.smoothstep(0.08, 0.25, lvCont);
      const pulmonary = M.smoothstep(0.28, 0.62, rvCont);
      const aortic = M.smoothstep(0.28, 0.64, lvCont);

      return {
        pathology: { blocks: [], kentBundle: false, ectopicFocus: 'av-reentry' },
        nodes: {
          saNode: { intensity: 0.08, mv: -58, phase: '4' },
          avNode: { intensity: M.clamp(0.4 + ((avAP.mv + 52) / 60) * 0.6, 0, 1), mv: avAP.mv, phase: avAP.phase }
        },
        pathways: {
          // Retrograde atrial activation sweeps UPWARD from AV node back toward SA node / atria!
          internodal: Object.assign({}, H.evalMultiWave(t, dur, retroAtriaOnsets.map((o) => ({ start: o - 12, end: o + 34, tail: 26 }))), { reverse: true }),
          bachmann: H.evalMultiWave(t, dur, retroAtriaOnsets.map((o) => ({ start: o - 4, end: o + 40, tail: 26 }))),
          hisBundle: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q - 18, end: q - 2, tail: 26 }))),
          leftBundle: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q - 10, end: q + 12, tail: 30 }))),
          rightBundle: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q - 8, end: q + 14, tail: 30 }))),
          purkinjeLeft: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q - 2, end: q + 52, tail: 36 }))),
          purkinjeRight: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q, end: q + 54, tail: 36 })))
        },
        chambers: {
          ra: {
            intensity: M.clamp((atrAP.mv + 76) / 94, 0, 1),
            surge: 0.28,
            depolSweep: H.evalMultiSweep(t, dur, retroAtriaOnsets, 44, 125),
            repolSweep: 0,
            mv: atrAP.mv,
            phase: atrAP.phase,
            contraction: aCont,
            filling: 0.1,
            fibrillation: 0,
            status: H.getChamberStatus(atrAP, aCont, 0.1, 0)
          },
          la: {
            intensity: M.clamp((atrAP.mv + 76) / 94, 0, 1),
            surge: 0.28,
            depolSweep: H.evalMultiSweep(t, dur, retroAtriaOnsets, 48, 125),
            repolSweep: 0,
            mv: atrAP.mv,
            phase: atrAP.phase,
            contraction: aCont,
            filling: 0.1,
            fibrillation: 0,
            status: H.getChamberStatus(atrAP, aCont, 0.1, 0)
          },
          rv: {
            intensity: M.clamp((rvAP.mv + 83) / 111, 0, 1),
            surge: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q, end: q + 54, tail: 32 }))).intensity,
            depolSweep: H.evalMultiSweep(t, dur, qrsStarts.map((q) => q + 10), qrsDur * 0.72, rr * 0.8),
            repolSweep: H.evalMultiSweep(t, dur, qrsStarts.map((q) => q + qrsDur + stDur), tDur * 0.9, tDur + 20),
            mv: rvAP.mv,
            phase: rvAP.phase,
            contraction: rvCont,
            filling: (1 - rvCont) * 0.25,
            fibrillation: 0,
            status: H.getChamberStatus(rvAP, rvCont, 0.2, 0)
          },
          lv: {
            intensity: M.clamp((lvAP.mv + 83) / 111, 0, 1),
            surge: H.evalMultiWave(t, dur, qrsStarts.map((q) => ({ start: q - 2, end: q + 52, tail: 32 }))).intensity,
            depolSweep: H.evalMultiSweep(t, dur, qrsStarts.map((q) => q + 8), qrsDur * 0.72, rr * 0.8),
            repolSweep: H.evalMultiSweep(t, dur, qrsStarts.map((q) => q + qrsDur + stDur), tDur * 0.92, tDur + 22),
            mv: lvAP.mv,
            phase: lvAP.phase,
            contraction: lvCont,
            filling: (1 - lvCont) * 0.25,
            fibrillation: 0,
            status: H.getChamberStatus(lvAP, lvCont, 0.2, 0)
          },
          septum: {
            intensity: M.clamp((sepAP.mv + 83) / 111, 0, 1),
            surge: 0.3,
            depolSweep: H.evalMultiSweep(t, dur, qrsStarts.map((q) => q + 2), 36, rr * 0.75),
            mv: sepAP.mv,
            phase: sepAP.phase,
            contraction: (rvCont + lvCont) * 0.5
          }
        },
        valves: { tricuspid, mitral, pulmonary, aortic },
        vessels: { paPulse: pulmonary * rvCont, aortaPulse: aortic * lvCont, svcFlow: 0.4, ivcFlow: 0.4, pvFlow: 0.4 }
      };
    }

    function getSegmentAt(tMs) {
      const t = M.wrapTime(tMs, dur);
      for (let i = 0; i < segments.length; i++) {
        if (t >= segments[i].startMs && t < segments[i].endMs) return segments[i];
      }
      return segments[segments.length - 1];
    }

    return {
      rhythmId: 'psvt',
      hr,
      durationMs: dur,
      intervals: { rr, pr: '逆行隐匿', qrs: qrsDur, qt: qrsDur + stDur + tDur, qtc: Math.round((qrsDur + stDur + tDur) / Math.sqrt(rr / 1000)) },
      milestones: { saOnset: 0, pStart: retroAtriaOnsets[0], pEnd: retroAtriaOnsets[0] + 60, qrsStart: qrsStarts[0], qrsEnd: qrsStarts[0] + qrsDur, stEnd: qrsStarts[0] + qrsDur + stDur, tStart: qrsStarts[0] + qrsDur + stDur, tEnd: qrsStarts[0] + qrsDur + stDur + tDur },
      segments,
      jumpTargets: [
        { id: 'reentry', label: 'AVN折返', startMs: 0, endMs: qrsStarts[0], color: '#f472b6' },
        { id: 'qrs', label: '窄QRS+逆P\'', startMs: qrsStarts[0], endMs: qrsStarts[0] + qrsDur + 20, color: '#38bdf8' },
        { id: 't', label: '极速T波', startMs: qrsStarts[0] + qrsDur + 22, endMs: qrsStarts[1], color: '#34d399' }
      ],
      channels,
      sampleECG,
      sampleAP,
      sampleHeartState,
      getSegmentAt
    };
  }

  CardioSim.RhythmRegistry.register({
    id: 'atrial-fibrillation',
    name: '心房颤动（房颤）',
    englishName: 'Atrial Fibrillation',
    group: '房性 / 室上性心律失常',
    category: 'abnormal',
    badge: '房性紊乱',
    defaultHR: 105,
    hrRange: { min: 70, max: 145 },
    description: 'P波消失代之以不规则颤动 f波，RR 间期绝对不等；左右心房呈高频无序颤动而丧失有效收缩。',
    computeCycle: computeAFibCycle
  });

  CardioSim.RhythmRegistry.register({
    id: 'atrial-flutter',
    name: '心房扑动（3:1）',
    englishName: 'Atrial Flutter 3:1',
    group: '房性 / 室上性心律失常',
    category: 'abnormal',
    badge: '大折返心律',
    defaultHR: 100,
    hrRange: { min: 85, max: 112 },
    description: '右心房大折返环产生 255~336 次/分规律锯齿状 F波，房室结以 3:1 比例规律下传心室（临床 2:1/4:1 更常见，此处取 3:1 便于观察 F波）。',
    computeCycle: computeFlutterCycle
  });

  CardioSim.RhythmRegistry.register({
    id: 'psvt',
    name: '阵发性室上速（PSVT）',
    englishName: 'AVNRT / PSVT',
    group: '房性 / 室上性心律失常',
    category: 'abnormal',
    badge: '快速室上速',
    defaultHR: 175,
    hrRange: { min: 150, max: 210 },
    description: '房室结双径路微折返引发 150~210 次/分齐整窄 QRS 心动过速，逆行 P\'波常埋藏于 QRS 终末。',
    computeCycle: computePSVTCycle
  });
})(window);
