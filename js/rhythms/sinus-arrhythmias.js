/**
 * CardioSim - Sinus Arrhythmias (窦性心动过速 / 窦性心动过缓)
 * Demonstrates how altering SA Node Phase 4 automaticity slope changes
 * TP diastolic interval, physiological QT/PR scaling, and cardiac cycle dynamics.
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});
  const M = CardioSim.Math;
  const H = CardioSim.RhythmHelpers;

  function buildSinusVariantCycle(rhythmId, hrInput, hrMin, hrMax, mode) {
    const hr = M.clamp(Math.round(hrInput), hrMin, hrMax);
    const rr = 60000 / hr;
    const sqrtRR = Math.sqrt(rr / 1000);
    const isTachy = mode === 'tachy';

    // Physiological interval scaling across wide heart rates (38 - 155 BPM)
    const pStart = Math.round(M.clamp(rr * (isTachy ? 0.058 : 0.095), 22, 115));
    const pDur = Math.round(M.clamp(92 - (hr - 75) * 0.18, 72, 102));
    const pEnd = pStart + pDur;

    const prInterval = Math.round(M.clamp(162 - (hr - 75) * 0.45, 122, 192));
    const qrsStart = pStart + prInterval;
    const qrsDur = Math.round(M.clamp(90 - (hr - 75) * 0.08, 80, 96));
    const qrsEnd = qrsStart + qrsDur;

    const qtInterval = Math.min(Math.round(402 * sqrtRR), Math.round(rr - pStart - prInterval - (isTachy ? 14 : 120)));
    const tEnd = qrsStart + qtInterval;
    const tDur = Math.round(qtInterval * 0.44);
    const stEnd = Math.max(qrsEnd + 24, tEnd - tDur);
    const stDur = stEnd - qrsEnd;
    const tStart = stEnd;

    const saOnset = Math.max(12, pStart - 20);
    const raOnset = pStart;
    const laOnset = pStart + pDur * 0.28;
    const avArrival = pStart + pDur * 0.46;
    const avOnset = avArrival + 4;
    const hisOnset = qrsStart - 22;
    const bundleOnset = qrsStart - 13;
    const purkinjeOnset = qrsStart - 2;
    const vEndoOnset = qrsStart + qrsDur * 0.14;
    const vEpiOnset = qrsStart + qrsDur * 0.38;

    const vEndoPhase2 = Math.max(36, stEnd - vEndoOnset + 10);
    const vEndoPhase3 = Math.max(58, tEnd - (vEndoOnset + vEndoPhase2 + 12));
    const vEpiPhase2 = Math.max(26, stEnd - vEpiOnset - 12);
    const vEpiPhase3 = Math.max(48, tEnd - 34 - (vEpiOnset + vEpiPhase2 + 12));

    const apConfigs = {
      sa: {
        type: 'slow',
        isPacemaker: true,
        onset: saOnset,
        upstrokeDur: isTachy ? 38 : 56,
        repolDur: isTachy ? 88 : 132,
        mdp: isTachy ? -58 : -66,
        threshold: -40,
        peak: 10,
        phase4Power: isTachy ? 1.15 : 1.75
      },
      atrium: {
        type: 'fast',
        onset: raOnset + 4,
        rest: -85,
        peak: 20,
        notch: 8,
        plateauEnd: -16,
        upstrokeDur: 4,
        phase1Dur: 10,
        phase2Dur: isTachy ? 56 : 96,
        phase3Dur: isTachy ? 62 : 100
      },
      av: {
        type: 'slow',
        isPacemaker: false,
        onset: avOnset,
        upstrokeDur: isTachy ? 52 : 76,
        repolDur: isTachy ? 92 : 148,
        mdp: -62,
        threshold: -54,
        peak: 5,
        phase4Power: 1.6
      },
      his: {
        type: 'fast',
        onset: hisOnset,
        rest: -90,
        peak: 32,
        notch: 12,
        plateauEnd: -2,
        upstrokeDur: 3,
        phase1Dur: 10,
        phase2Dur: Math.round(vEndoPhase2 * 0.96),
        phase3Dur: Math.round(vEndoPhase3 * 0.96)
      },
      purkinje: {
        type: 'fast',
        onset: purkinjeOnset,
        rest: -90,
        peak: 35,
        notch: 4,
        dome: 9,
        plateauEnd: -4,
        upstrokeDur: 2.5,
        phase1Dur: 12,
        phase2Dur: Math.round(vEndoPhase2 * 1.08),
        phase3Dur: Math.round(vEndoPhase3 * 1.04)
      },
      ventricleEndo: {
        type: 'fast',
        onset: vEndoOnset,
        rest: -90,
        peak: 30,
        notch: 17,
        dome: 17,
        plateauEnd: 2,
        upstrokeDur: 3,
        phase1Dur: 10,
        phase2Dur: Math.round(vEndoPhase2),
        phase3Dur: Math.round(vEndoPhase3)
      },
      ventricleEpi: {
        type: 'fast',
        onset: vEpiOnset,
        rest: -90,
        peak: 30,
        notch: 8,
        dome: 15,
        plateauEnd: -2,
        upstrokeDur: 3,
        phase1Dur: 11,
        phase2Dur: Math.round(vEpiPhase2),
        phase3Dur: Math.round(vEpiPhase3)
      },
      raMuscle: {
        type: 'fast',
        onset: raOnset,
        rest: -85,
        peak: 20,
        notch: 8,
        plateauEnd: -16,
        upstrokeDur: 4,
        phase1Dur: 10,
        phase2Dur: isTachy ? 54 : 92,
        phase3Dur: isTachy ? 58 : 94
      },
      laMuscle: {
        type: 'fast',
        onset: laOnset,
        rest: -85,
        peak: 20,
        notch: 8,
        plateauEnd: -16,
        upstrokeDur: 4,
        phase1Dur: 10,
        phase2Dur: isTachy ? 54 : 92,
        phase3Dur: isTachy ? 58 : 94
      },
      septumMuscle: {
        type: 'fast',
        onset: qrsStart + 2,
        rest: -90,
        peak: 30,
        notch: 16,
        dome: 16,
        plateauEnd: 2,
        upstrokeDur: 3,
        phase1Dur: 10,
        phase2Dur: Math.round(vEndoPhase2 * 0.96),
        phase3Dur: Math.round(vEndoPhase3 * 0.96)
      },
      rvMuscle: {
        type: 'fast',
        onset: qrsStart + qrsDur * 0.17,
        rest: -90,
        peak: 30,
        notch: 14,
        dome: 15,
        plateauEnd: 0,
        upstrokeDur: 3,
        phase1Dur: 10,
        phase2Dur: Math.round(vEndoPhase2 * 0.94),
        phase3Dur: Math.round(vEndoPhase3 * 0.95)
      },
      lvMuscle: {
        type: 'fast',
        onset: qrsStart + qrsDur * 0.13,
        rest: -90,
        peak: 30,
        notch: 15,
        dome: 16,
        plateauEnd: 1,
        upstrokeDur: 3,
        phase1Dur: 10,
        phase2Dur: Math.round(vEndoPhase2 * 0.99),
        phase3Dur: Math.round(vEndoPhase3 * 0.99)
      }
    };

    const channels = H.cloneChannels({
      sa: {
        ecgLink: isTachy
          ? '4期斜率陡增，高频触发窦性激动'
          : '4期自动除极显著变缓，发放频率 <60 次/分',
        ionMechanism: isTachy
          ? '交感神经兴奋或儿茶酚胺升高使 If 与 Ca²⁺ 内流增强，4期自动除极斜率显著增大，快速抵达阈电位引发窦速。'
          : '迷走神经张力增高（乙酰胆碱开放 K⁺ 通道、抑制 If 电流），使 4期自动除极斜率平坦、最大舒张电位负值增大，引发窦缓。'
      }
    });

    const segments = [
      {
        id: 'tp_pre',
        groupId: 'tp',
        label: 'TP段',
        shortLabel: 'TP',
        startMs: 0,
        endMs: pStart,
        color: '#64748b',
        title: isTachy ? '极短舒张末期 · 窦房结快速起搏' : '延长舒张末期 · 窦房结缓慢爬升',
        electrical: isTachy
          ? '窦房结 4期自动除极斜率陡峭，舒张期极短即迅速再次达到阈电位。'
          : '窦房结 4期自动除极速度明显减慢，经过漫长静息后才达到阈电位触发下一次搏动。',
        mechanical: isTachy ? '舒张充盈时间被大幅压缩。' : '心室舒张充盈时间非常充裕。'
      },
      {
        id: 'p',
        groupId: 'p',
        label: 'P波',
        shortLabel: 'P波',
        startMs: pStart,
        endMs: pEnd,
        color: '#fb923c',
        title: 'P波 · 窦性心房除极（形态正常）',
        electrical: isTachy
          ? '仍由窦房结发起，P波规律出现且正向，但频率超过 100 次/分，易紧贴前一心搏 T波尾部。'
          : '仍由窦房结规律发起，P波形态正常，只是节律明显偏慢（< 60 次/分）。',
        mechanical: '右心房先于左心房快速收缩，辅助心室末期充盈。'
      },
      {
        id: 'pr',
        groupId: 'pr',
        label: 'PR段',
        shortLabel: 'PR段',
        startMs: pEnd,
        endMs: qrsStart,
        color: '#f472b6',
        title: 'PR段 · 房室结正常下传',
        electrical: isTachy
          ? '交感兴奋加快房室结传导，PR 间期呈生理性略缩短，但仍保持 1:1 正常房室传导。'
          : '迷走张力使房室结传导略缓，PR 间期处于正常高值，仍保持 1:1 房室传导。',
        mechanical: '房室顺序协调，心室完成舒张末充盈。'
      },
      {
        id: 'qrs',
        groupId: 'qrs',
        label: 'QRS波群',
        shortLabel: 'QRS',
        startMs: qrsStart,
        endMs: qrsEnd,
        color: '#38bdf8',
        title: 'QRS波群 · 正常窄 QRS 心室除极',
        electrical: '兴奋沿正常希浦系统快速同步传遍左右心室，QRS 波群窄而尖锐（时限正常）。',
        mechanical: '左右心室随即进入强力等容收缩，房室瓣关闭。'
      },
      {
        id: 'st',
        groupId: 'st',
        label: 'ST段',
        shortLabel: 'ST段',
        startMs: qrsEnd,
        endMs: stEnd,
        color: '#a78bfa',
        title: 'ST段 · 心室肌平台期',
        electrical: isTachy
          ? '高心率下心室动作电位 2期平台相应缩短，ST 段紧凑平直。'
          : '低心率下心室动作电位 2期平台相对充分，ST 段平稳。',
        mechanical: '半月瓣开放，左右心室分别向肺动脉与主动脉射血。'
      },
      {
        id: 't',
        groupId: 't',
        label: 'T波',
        shortLabel: 'T波',
        startMs: tStart,
        endMs: tEnd,
        color: '#34d399',
        title: 'T波 · 心室快速复极',
        electrical: '心室肌进入 3期复极，QT 间期随心率按 Bazett 关系动态缩放。',
        mechanical: '射血结束，半月瓣关闭，心室进入舒张。'
      },
      {
        id: 'tp',
        groupId: 'tp',
        label: 'TP段',
        shortLabel: 'TP段',
        startMs: tEnd,
        endMs: rr,
        color: '#64748b',
        title: isTachy ? 'TP段显著缩短（窦速特征）' : 'TP段显著延长（窦缓特征）',
        electrical: isTachy
          ? 'TP 静息段明显缩短（心动过速时主要牺牲舒张期），T波刚落即准备迎来下一个 P波。'
          : 'TP 静息段大幅拉长，全心电静止时间延长，窦房结 4期缓慢爬升。',
        mechanical: isTachy
          ? '舒张期缩短若过甚会减少冠脉灌注与每搏输出量。'
          : '长舒张期使静脉回流充盈充分（常见于运动员或迷走张力增高者）。'
      }
    ];

    function evalAPByKey(key, tMs) {
      const cfg = apConfigs[key];
      if (!cfg) return { mv: -90, norm: 0, phase: '4', phaseLabel: '4期 静息期', isDepolarizing: false, isActive: false };
      return cfg.type === 'slow' ? M.evalSlowResponseAP(tMs, rr, cfg) : M.evalFastResponseAP(tMs, rr, cfg);
    }

    function sampleECG(tMs) {
      const t = M.wrapTime(tMs, rr);
      const mv =
        H.pWaveAt(t, pStart, pDur, rr, isTachy ? 0.17 : 0.145) +
        H.narrowQRSAt(t, qrsStart, qrsDur, rr, 1) +
        H.tWaveAt(t, tStart, tDur, rr, isTachy ? 0.28 : 0.34);
      return { mv };
    }

    function sampleAP(channelId, tMs) {
      if (channelId === 'ventricle') {
        const endo = evalAPByKey('ventricleEndo', tMs);
        const epi = evalAPByKey('ventricleEpi', tMs);
        return Object.assign({}, endo, { secondaryMv: epi.mv, secondaryNorm: epi.norm, secondaryPhase: epi.phase });
      }
      return evalAPByKey(channelId, tMs);
    }

    function getSegmentAt(tMs) {
      const t = M.wrapTime(tMs, rr);
      for (let i = 0; i < segments.length; i++) {
        if (t >= segments[i].startMs && t < segments[i].endMs) return segments[i];
      }
      return segments[segments.length - 1];
    }

    function evalSweep(t, onset, dur, win) {
      const dt = M.elapsedSince(t, onset, rr);
      return dt >= win ? 0 : M.clamp(dt / Math.max(1, dur), 0, 1);
    }

    function sampleHeartState(tMs) {
      const t = M.wrapTime(tMs, rr);
      const saAP = evalAPByKey('sa', t);
      const avAP = evalAPByKey('av', t);
      const raAP = evalAPByKey('raMuscle', t);
      const laAP = evalAPByKey('laMuscle', t);
      const hisAP = evalAPByKey('his', t);
      const purkAP = evalAPByKey('purkinje', t);
      const septumAP = evalAPByKey('septumMuscle', t);
      const rvAP = evalAPByKey('rvMuscle', t);
      const lvAP = evalAPByKey('lvMuscle', t);

      const internodal = M.evalConductionWave(t, rr, saOnset + 12, avArrival + 6, isTachy ? 34 : 50);
      const bachmann = M.evalConductionWave(t, rr, saOnset + 16, laOnset + 30, isTachy ? 34 : 50);
      const hisBundle = M.evalConductionWave(t, rr, hisOnset, bundleOnset + 8, 32);
      const leftBundle = M.evalConductionWave(t, rr, bundleOnset, purkinjeOnset + 14, 38);
      const rightBundle = M.evalConductionWave(t, rr, bundleOnset + 2, purkinjeOnset + 16, 38);
      const purkinjeLeft = M.evalConductionWave(t, rr, purkinjeOnset, qrsStart + qrsDur * 0.72, 48);
      const purkinjeRight = M.evalConductionWave(t, rr, purkinjeOnset + 2, qrsStart + qrsDur * 0.75, 48);

      const raContraction = M.evalContraction(t, rr, raOnset + 24, pEnd + 6, qrsStart + 14);
      const laContraction = M.evalContraction(t, rr, laOnset + 22, pEnd + 24, qrsStart + 32);
      const raFilling = M.evalContraction(t, rr, qrsEnd + 10, tStart + 38, rr - 14) * 0.6;
      const laFilling = M.evalContraction(t, rr, qrsEnd + 18, tStart + 48, rr - 8) * 0.6;

      const rvOnset = apConfigs.rvMuscle.onset;
      const lvOnset = apConfigs.lvMuscle.onset;
      const rvContraction = M.evalContraction(t, rr, rvOnset + 20, stEnd + 16, Math.min(rr - 8, tEnd + 28));
      const lvContraction = M.evalContraction(t, rr, lvOnset + 18, stEnd + 20, Math.min(rr - 6, tEnd + 34));
      const rvFilling = M.clamp(M.evalContraction(t, rr, raOnset + 40, pEnd + 22, qrsStart + 28) * 0.85, 0, 1);
      const lvFilling = M.clamp(M.evalContraction(t, rr, laOnset + 36, pEnd + 38, qrsStart + 36) * 0.85, 0, 1);

      const tricuspid = M.clamp((1 - M.smoothstep(0.06, 0.24, rvContraction)) * (0.7 + 0.3 * raContraction), 0, 1);
      const mitral = M.clamp((1 - M.smoothstep(0.06, 0.24, lvContraction)) * (0.7 + 0.3 * laContraction), 0, 1);
      const pulmonary = M.smoothstep(0.28, 0.64, rvContraction);
      const aortic = M.smoothstep(0.3, 0.66, lvContraction);

      return {
        pathology: { blocks: [], kentBundle: false, ectopicFocus: null },
        nodes: {
          saNode: { intensity: M.clamp((saAP.mv + 44) / 54, 0, 1), mv: saAP.mv, phase: saAP.phase },
          avNode: { intensity: M.clamp((avAP.mv + 54) / 59, 0, 1), mv: avAP.mv, phase: avAP.phase }
        },
        pathways: { internodal, bachmann, hisBundle, leftBundle, rightBundle, purkinjeLeft, purkinjeRight },
        chambers: {
          ra: {
            intensity: M.clamp((raAP.mv + 78) / 98, 0, 1),
            surge: M.evalConductionWave(t, rr, raOnset, raOnset + 32, 22).intensity,
            depolSweep: evalSweep(t, raOnset, pDur * 0.62, pDur + 150),
            repolSweep: evalSweep(t, raOnset + (isTachy ? 68 : 100), isTachy ? 62 : 95, 110),
            mv: raAP.mv,
            phase: raAP.phase,
            contraction: raContraction,
            filling: raFilling,
            fibrillation: 0,
            status: H.getChamberStatus(raAP, raContraction, raFilling, 0)
          },
          la: {
            intensity: M.clamp((laAP.mv + 78) / 98, 0, 1),
            surge: M.evalConductionWave(t, rr, laOnset, laOnset + 32, 22).intensity,
            depolSweep: evalSweep(t, laOnset, pDur * 0.65, pDur + 150),
            repolSweep: evalSweep(t, laOnset + (isTachy ? 68 : 100), isTachy ? 62 : 95, 110),
            mv: laAP.mv,
            phase: laAP.phase,
            contraction: laContraction,
            filling: laFilling,
            fibrillation: 0,
            status: H.getChamberStatus(laAP, laContraction, laFilling, 0)
          },
          rv: {
            intensity: M.clamp((rvAP.mv + 83) / 113, 0, 1),
            surge: M.evalConductionWave(t, rr, rvOnset - 4, qrsEnd + 6, 26).intensity,
            depolSweep: evalSweep(t, rvOnset - 4, qrsDur * 0.72, qtInterval + 30),
            repolSweep: evalSweep(t, tStart - 4, tDur * 0.92, tDur + 30),
            mv: rvAP.mv,
            phase: rvAP.phase,
            contraction: rvContraction,
            filling: rvFilling,
            fibrillation: 0,
            status: H.getChamberStatus(rvAP, rvContraction, rvFilling, 0)
          },
          lv: {
            intensity: M.clamp((lvAP.mv + 83) / 113, 0, 1),
            surge: M.evalConductionWave(t, rr, lvOnset - 4, qrsEnd + 6, 26).intensity,
            depolSweep: evalSweep(t, lvOnset - 4, qrsDur * 0.72, qtInterval + 30),
            repolSweep: evalSweep(t, tStart - 6, tDur * 0.95, tDur + 34),
            mv: lvAP.mv,
            phase: lvAP.phase,
            contraction: lvContraction,
            filling: lvFilling,
            fibrillation: 0,
            status: H.getChamberStatus(lvAP, lvContraction, lvFilling, 0)
          },
          septum: {
            intensity: M.clamp((septumAP.mv + 83) / 113, 0, 1),
            surge: M.evalConductionWave(t, rr, qrsStart + 2, qrsStart + 32, 22).intensity,
            depolSweep: evalSweep(t, qrsStart + 2, qrsDur * 0.45, qtInterval + 25),
            mv: septumAP.mv,
            phase: septumAP.phase,
            contraction: (rvContraction + lvContraction) * 0.5
          }
        },
        valves: { tricuspid, mitral, pulmonary, aortic },
        vessels: {
          paPulse: pulmonary * rvContraction,
          aortaPulse: aortic * lvContraction,
          svcFlow: M.clamp(0.35 + raFilling * 0.65, 0, 1),
          ivcFlow: M.clamp(0.35 + raFilling * 0.65, 0, 1),
          pvFlow: M.clamp(0.35 + laFilling * 0.65, 0, 1)
        }
      };
    }

    return {
      rhythmId,
      hr,
      durationMs: rr,
      intervals: {
        rr: Math.round(rr),
        pDur,
        pr: prInterval,
        qrs: qrsDur,
        st: stDur,
        qt: qtInterval,
        qtc: Math.round(qtInterval / sqrtRR)
      },
      milestones: { saOnset, pStart, pEnd, qrsStart, qrsEnd, stEnd, tStart, tEnd },
      segments,
      jumpTargets: segments.filter((s) => s.id !== 'tp_pre'),
      channels,
      sampleECG,
      sampleAP,
      sampleHeartState,
      getSegmentAt
    };
  }

  CardioSim.RhythmRegistry.register({
    id: 'sinus-tachycardia',
    name: '窦性心动过速',
    englishName: 'Sinus Tachycardia',
    group: '窦性心律失常',
    category: 'warning',
    badge: '心率过速',
    defaultHR: 125,
    hrRange: { min: 105, max: 155 },
    description: '窦房结起搏频率 >100 次/分，传导路径与波群形态正常，主要表现为 TP 舒张段明显缩短。',
    computeCycle: (hr) => buildSinusVariantCycle('sinus-tachycardia', hr, 105, 155, 'tachy')
  });

  CardioSim.RhythmRegistry.register({
    id: 'sinus-bradycardia',
    name: '窦性心动过缓',
    englishName: 'Sinus Bradycardia',
    group: '窦性心律失常',
    category: 'warning',
    badge: '心率过缓',
    defaultHR: 48,
    hrRange: { min: 38, max: 58 },
    description: '窦房结起搏频率 <60 次/分，4期自动除极缓慢，TP 舒张段显著延长，房室传导保持 1:1。',
    computeCycle: (hr) => buildSinusVariantCycle('sinus-bradycardia', hr, 38, 58, 'brady')
  });
})(window);
