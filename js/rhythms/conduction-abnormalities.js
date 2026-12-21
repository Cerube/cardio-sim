/**
 * CardioSim - Bundle Branch Blocks & Pre-excitation (WPW)
 * Showcases our independent 4-chamber animation engine at its finest:
 * 1. 完全性右束支传导阻滞 (Complete RBBB) — LV fires & contracts first, RV visibly delayed (+60 ms)
 * 2. 完全性左束支传导阻滞 (Complete LBBB) — RV fires & contracts first, LV visibly delayed (+66 ms)
 * 3. 预激综合征 (WPW Syndrome) — Visible Kent accessory pathway bypassing AV node, short PR + Delta波 (δ波)
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});
  const M = CardioSim.Math;
  const H = CardioSim.RhythmHelpers;

  // ===========================================================================
  // 1 & 2. COMPLETE RBBB & COMPLETE LBBB
  // ===========================================================================
  function computeBundleBlockCycle(side, hrInput) {
    const isRBBB = side === 'rbbb';
    const hr = M.clamp(Math.round(hrInput || 72), 55, 100);
    const rr = Math.round(60000 / hr);
    const sqrtRR = Math.sqrt(rr / 1000);

    const pStart = 66;
    const pDur = 90;
    const pEnd = pStart + pDur;
    const prInterval = 162;
    const qrsStart = pStart + prInterval;
    const qrsDur = isRBBB ? 142 : 150; // Wide QRS >= 120 ms!
    const qrsEnd = qrsStart + qrsDur;

    const qtInterval = Math.min(Math.round(448 * sqrtRR), rr - qrsStart - 60);
    const tEnd = qrsStart + qtInterval;
    const tDur = Math.round(qtInterval * 0.42);
    const stEnd = Math.max(qrsEnd + 28, tEnd - tDur);
    const tStart = stEnd;

    const saOnset = pStart - 22;
    const raOnset = pStart;
    const laOnset = pStart + pDur * 0.28;
    const avOnset = pStart + pDur * 0.48;
    const hisOnset = qrsStart - 22;
    const bundleOnset = qrsStart - 12;
    const purkinjeOnset = qrsStart - 2;

    // Key mechanical & electrical dyssynchrony between RV and LV!
    const delayMs = isRBBB ? 58 : 66;
    const lvOnset = isRBBB ? qrsStart + 10 : qrsStart + 10 + delayMs;
    const rvOnset = isRBBB ? qrsStart + 10 + delayMs : qrsStart + 10;
    const sepOnset = isRBBB ? qrsStart + 3 : qrsStart + 18;

    const vPhase2 = Math.max(52, stEnd - qrsStart - 24);
    const vPhase3 = Math.max(68, tDur - 14);

    const apConfigs = {
      sa: { type: 'slow', isPacemaker: true, onset: saOnset, upstrokeDur: 50, repolDur: 118, mdp: -60, threshold: -40, peak: 10, phase4Power: 1.45 },
      atrium: { type: 'fast', onset: raOnset + 4, rest: -85, peak: 20, notch: 8, plateauEnd: -16, upstrokeDur: 4, phase1Dur: 12, phase2Dur: 84, phase3Dur: 86 },
      av: { type: 'slow', isPacemaker: false, onset: avOnset, upstrokeDur: 68, repolDur: 130, mdp: -62, threshold: -54, peak: 5, phase4Power: 1.6 },
      his: { type: 'fast', onset: hisOnset, rest: -90, peak: 32, notch: 12, plateauEnd: -2, upstrokeDur: 3, phase1Dur: 12, phase2Dur: vPhase2, phase3Dur: vPhase3 },
      purkinje: { type: 'fast', onset: purkinjeOnset, rest: -90, peak: 35, notch: 4, dome: 9, plateauEnd: -4, upstrokeDur: 2.5, phase1Dur: 14, phase2Dur: vPhase2 + 16, phase3Dur: vPhase3 + 8 },
      raMuscle: { type: 'fast', onset: raOnset, rest: -85, peak: 20, notch: 8, plateauEnd: -16, upstrokeDur: 4, phase1Dur: 12, phase2Dur: 82, phase3Dur: 84 },
      laMuscle: { type: 'fast', onset: laOnset, rest: -85, peak: 20, notch: 8, plateauEnd: -16, upstrokeDur: 4, phase1Dur: 12, phase2Dur: 82, phase3Dur: 84 },
      septumMuscle: { type: 'fast', onset: sepOnset, rest: -90, peak: 30, notch: 16, dome: 16, plateauEnd: 2, upstrokeDur: 3, phase1Dur: 10, phase2Dur: vPhase2, phase3Dur: vPhase3 },
      // Individual ventricular myocytes retain fast Na+ Phase 0 upstroke (~3.5 ms); QRS widening reflects delayed cell-to-cell spatial spread!
      rvMuscle: { type: 'fast', onset: rvOnset, rest: -90, peak: 28, notch: 12, dome: 14, plateauEnd: -1, upstrokeDur: isRBBB ? 3.5 : 3, phase1Dur: 12, phase2Dur: vPhase2 - (isRBBB ? 10 : 0), phase3Dur: vPhase3 },
      lvMuscle: { type: 'fast', onset: lvOnset, rest: -90, peak: 30, notch: 14, dome: 15, plateauEnd: 1, upstrokeDur: isRBBB ? 3 : 3.5, phase1Dur: 12, phase2Dur: vPhase2 - (isRBBB ? 0 : 12), phase3Dur: vPhase3 }
    };

    const channels = H.cloneChannels({
      his: {
        ecgLink: isRBBB ? '右束支阻滞 ✕：左束支正常下传，右室靠心肌慢传' : '左束支阻滞 ✕：右束支先下传，左室靠心肌慢传',
        ionMechanism: isRBBB
          ? '右束支传导中断（心脏模型红色 ✕ 处），兴奋只能经左束支先激动室间隔与左室，再跨越心肌缓慢传至右心室。'
          : '左束支传导中断（红色 ✕ 处），兴奋先沿右束支激动右心室，再逆常向经室间隔由右向左缓慢扩布至左心室。'
      },
      ventricle: {
        name: '左右心室肌对比',
        cellType: isRBBB ? '实线左室(先) / 虚线右室(延迟+58ms)' : '实线右室(先) / 虚线左室(延迟+66ms)',
        ecgLink: isRBBB ? '宽QRS(粗钝S波) · 左右室激动失同步' : '宽大顿挫R波 + 继发ST-T倒置 · 左室显著延迟',
        ionMechanism: isRBBB
          ? '单个工作心肌细胞的 0期快 Na⁺ 除极速度本身并未变慢，但右室无法走希浦高速网而经细胞间缓慢扩布，导致虚线所示右室肌整体启动延迟约 58 ms，II 导联终末呈宽钝 S波（V1 导联典型呈 rsR\' 型）。'
          : '单个左室心肌细胞仍保持陡峭 0期快 Na⁺ 除极，但兴奋需跨室间隔经心肌细胞间缓慢扩布至左室（虚线延迟约 66 ms），改写除极顺序形成宽大顿挫 R波及继发 ST-T 反向（经典诊断常结合 V5/V6 导联）。'
      }
    });

    const midQrs = qrsStart + Math.round(qrsDur * 0.44);
    const segments = [
      { id: 'tp_pre', groupId: 'tp', label: 'TP段', shortLabel: 'TP', startMs: 0, endMs: pStart, color: '#64748b', title: 'TP段 · 舒张末期', electrical: '窦房结正常自律起搏。', mechanical: '四腔室静息舒张。' },
      { id: 'p', groupId: 'p', label: 'P波', shortLabel: 'P波', startMs: pStart, endMs: pEnd, color: '#fb923c', title: 'P波 · 正常窦性心房除极', electrical: '心房传导完全正常，右房略早于左房除极。', mechanical: '左右心房依次正常收缩。' },
      { id: 'pr', groupId: 'pr', label: 'PR段', shortLabel: 'PR段', startMs: pEnd, endMs: qrsStart, color: '#f472b6', title: 'PR段 · 房室结正常延搁', electrical: '兴奋顺利通过房室结抵达希氏束分叉处。', mechanical: '双心室舒张充盈。' },
      {
        id: 'qrs_early',
        groupId: 'qrs_1',
        label: isRBBB ? '左室先除极' : '右室先除极',
        shortLabel: isRBBB ? 'LV先发' : 'RV先发',
        startMs: qrsStart,
        endMs: midQrs,
        color: '#38bdf8',
        title: isRBBB ? 'QRS 前半段 · 左束支正常，左心室率先除极' : 'QRS 前半段 · 右束支正常，右心室率先除极',
        electrical: isRBBB
          ? '右束支阻滞（红色 ✕），冲动沿正常左束支瞬间激动室间隔与左心室，形成初始正常的 qR 波。'
          : '左束支阻滞（红色 ✕），冲动沿右束支率先激动右心室（正常室间隔 Q波消失）。',
        mechanical: isRBBB ? '左心室率先启动收缩，右心室尚未收到信号！' : '右心室率先启动收缩，左心室仍处于等待状态！'
      },
      {
        id: 'qrs_late',
        groupId: 'qrs_2',
        label: isRBBB ? '右室延迟除极' : '左室延迟除极',
        shortLabel: isRBBB ? 'RV延迟(宽S)' : 'LV延迟(宽R)',
        startMs: midQrs,
        endMs: qrsEnd,
        color: '#f43f5e',
        title: isRBBB ? `QRS 后半段 · 右心室延迟 +${delayMs} ms 缓慢除极（宽钝 S波）` : `QRS 后半段 · 左心室延迟 +${delayMs} ms 缓慢除极（宽顿挫 R波）`,
        electrical: isRBBB
          ? '电激动跨心肌缓慢扩散至右心室，使 QRS 时限显著增宽至 142 ms，II 导联终末呈宽大粗钝 S波（12 导联中 V1 典型呈 rsR\' M型波）！'
          : '电激动由右向左缓慢爬过肥厚左室壁，使 QRS 时限增宽至 150 ms，单导联 II 近似呈现左室侧壁导联的宽大顿挫切迹 R波！',
        mechanical: isRBBB
          ? '右心室滞后于左室收缩射血，肺动脉瓣关闭延迟（临床闻及第二心音宽分裂）！'
          : '左心室明显滞后于右室收缩，出现心室机械失同步（严重者可致心衰，CRT 心脏再同步治疗靶点）。'
      },
      { id: 'st', groupId: 'st', label: 'ST段', shortLabel: 'ST段', startMs: qrsEnd, endMs: stEnd, color: '#a78bfa', title: isRBBB ? 'ST段 · 平台期' : 'ST段 · 继发性 ST 下移', electrical: isRBBB ? '双心室进入平台期，右室略有滞后。' : '由于左室除极严重异常，伴随典型的继发性 ST 段轻度压低。', mechanical: '双心室失同步射血。' },
      { id: 't', groupId: 't', label: 'T波', shortLabel: 'T波', startMs: tStart, endMs: tEnd, color: '#34d399', title: isRBBB ? 'T波 · 心室复极' : 'T波 · 继发性 T波倒置（与宽R波反向）', electrical: isRBBB ? '左右心室相继完成 3期复极。' : '左束支阻滞因除极顺序逆转，引发继发性 T波与主波 QRS 方向相反（倒置 T波）。', mechanical: '射血结束，半月瓣先后关闭。' },
      { id: 'tp', groupId: 'tp', label: 'TP段', shortLabel: 'TP', startMs: tEnd, endMs: rr, color: '#64748b', title: 'TP段 · 全心舒张', electrical: '工作心肌静息，等待下一次窦性起搏。', mechanical: '双心室舒张充盈。' }
    ];

    function evalKey(key, tMs) {
      const cfg = apConfigs[key];
      return cfg.type === 'slow' ? M.evalSlowResponseAP(tMs, rr, cfg) : M.evalFastResponseAP(tMs, rr, cfg);
    }

    function sampleECG(tMs) {
      const t = M.wrapTime(tMs, rr);
      let mv = H.pWaveAt(t, pStart, pDur, rr, 0.155);
      if (isRBBB) {
        // RBBB Lead II: normal crisp qR + broad, slurred terminal S wave!
        mv += M.periodicAsymGaussian(t, qrsStart + 12, -0.11, 6, 6, rr);
        mv += M.periodicAsymGaussian(t, qrsStart + 38, 1.15, 11, 13, rr);
        mv += M.periodicAsymGaussian(t, qrsStart + 92, -0.52, 22, 26, rr); // Broad slurred S!
        mv += H.tWaveAt(t, tStart, tDur, rr, 0.24);
      } else {
        // LBBB Lead II: NO Q wave, broad M-notched tall R wave + discordant ST depression & inverted T!
        mv += M.periodicAsymGaussian(t, qrsStart + 46, 0.92, 20, 22, rr);
        mv += M.periodicAsymGaussian(t, qrsStart + 100, 1.06, 22, 22, rr);
        // Subtle discordant ST slope + negative T wave
        mv += M.periodicAsymGaussian(t, qrsEnd + (stEnd - qrsEnd) * 0.5, -0.1, 32, 34, rr);
        mv += H.tWaveAt(t, tStart, tDur, rr, -0.34);
      }
      return { mv };
    }

    function sampleAP(channelId, tMs) {
      if (channelId === 'ventricle') {
        // Show the lead ventricle solid & delayed ventricle dashed so the dyssynchrony is CRYSTAL CLEAR!
        const lead = evalKey(isRBBB ? 'lvMuscle' : 'rvMuscle', tMs);
        const lag = evalKey(isRBBB ? 'rvMuscle' : 'lvMuscle', tMs);
        return Object.assign({}, lead, { secondaryMv: lag.mv, secondaryNorm: lag.norm, secondaryPhase: lag.phase });
      }
      return evalKey(channelId, tMs);
    }

    function evalSweep(t, onset, durW, win) {
      const dt = M.elapsedSince(t, onset, rr);
      return dt >= win ? 0 : M.clamp(dt / Math.max(1, durW), 0, 1);
    }

    function sampleHeartState(tMs) {
      const t = M.wrapTime(tMs, rr);
      const saAP = evalKey('sa', t);
      const avAP = evalKey('av', t);
      const raAP = evalKey('raMuscle', t);
      const laAP = evalKey('laMuscle', t);
      const sepAP = evalKey('septumMuscle', t);
      const rvAP = evalKey('rvMuscle', t);
      const lvAP = evalKey('lvMuscle', t);

      const raCont = M.evalContraction(t, rr, raOnset + 28, pEnd + 6, qrsStart + 18);
      const laCont = M.evalContraction(t, rr, laOnset + 26, pEnd + 30, qrsStart + 40);

      // Distinct mechanical contraction curves showing VISIBLE RV vs LV mechanical lag!
      const rvCont = M.evalContraction(t, rr, rvOnset + 22, stEnd + (isRBBB ? 46 : 8), Math.min(rr - 8, tEnd + (isRBBB ? 54 : 14)));
      const lvCont = M.evalContraction(t, rr, lvOnset + 22, stEnd + (isRBBB ? 10 : 52), Math.min(rr - 6, tEnd + (isRBBB ? 16 : 60)));

      const rvFill = M.clamp(M.evalContraction(t, rr, raOnset + 46, pEnd + 28, rvOnset + 24) * 0.9, 0, 1);
      const lvFill = M.clamp(M.evalContraction(t, rr, laOnset + 42, pEnd + 48, lvOnset + 24) * 0.92, 0, 1);

      const tricuspid = M.clamp((1 - M.smoothstep(0.06, 0.24, rvCont)) * (0.7 + 0.3 * raCont), 0, 1);
      const mitral = M.clamp((1 - M.smoothstep(0.06, 0.24, lvCont)) * (0.7 + 0.3 * laCont), 0, 1);
      const pulmonary = M.smoothstep(0.28, 0.64, rvCont);
      const aortic = M.smoothstep(0.3, 0.66, lvCont);

      // Blocked bundle branch stops partway at the block site; unblocked side conducts fully!
      const lbbWave = isRBBB
        ? M.evalConductionWave(t, rr, bundleOnset, purkinjeOnset + 16, 42)
        : M.evalConductionWave(t, rr, bundleOnset, bundleOnset + 12, 18); // stops early at LBB block!
      const rbbWave = isRBBB
        ? M.evalConductionWave(t, rr, bundleOnset, bundleOnset + 12, 18) // stops early at RBB block!
        : M.evalConductionWave(t, rr, bundleOnset, purkinjeOnset + 16, 42);

      // Truncate head of blocked bundle branch at ~32% where the red X sits
      if (isRBBB) rbbWave.head = Math.min(rbbWave.head, 0.34);
      else lbbWave.head = Math.min(lbbWave.head, 0.34);

      const purkLWave = isRBBB
        ? M.evalConductionWave(t, rr, purkinjeOnset, qrsStart + 62, 52)
        : { head: 0, tail: 0, intensity: 0 };
      const purkRWave = isRBBB
        ? { head: 0, tail: 0, intensity: 0 }
        : M.evalConductionWave(t, rr, purkinjeOnset, qrsStart + 62, 52);

      return {
        pathology: { blocks: [isRBBB ? 'rbb' : 'lbb'], kentBundle: false, ectopicFocus: null },
        nodes: {
          saNode: { intensity: M.clamp((saAP.mv + 44) / 54, 0, 1), mv: saAP.mv, phase: saAP.phase },
          avNode: { intensity: M.clamp((avAP.mv + 54) / 59, 0, 1), mv: avAP.mv, phase: avAP.phase }
        },
        pathways: {
          internodal: M.evalConductionWave(t, rr, saOnset + 14, avOnset + 10, 44),
          bachmann: M.evalConductionWave(t, rr, saOnset + 18, laOnset + 34, 44),
          hisBundle: M.evalConductionWave(t, rr, hisOnset, bundleOnset + 8, 36),
          leftBundle: lbbWave,
          rightBundle: rbbWave,
          purkinjeLeft: purkLWave,
          purkinjeRight: purkRWave
        },
        chambers: {
          ra: {
            intensity: M.clamp((raAP.mv + 78) / 98, 0, 1),
            surge: M.evalConductionWave(t, rr, raOnset, raOnset + 34, 24).intensity,
            depolSweep: evalSweep(t, raOnset, pDur * 0.62, pDur + 180),
            repolSweep: evalSweep(t, raOnset + 96, 90, 120),
            mv: raAP.mv, phase: raAP.phase, contraction: raCont, filling: (1 - raCont) * 0.35, fibrillation: 0,
            status: H.getChamberStatus(raAP, raCont, (1 - raCont) * 0.35, 0)
          },
          la: {
            intensity: M.clamp((laAP.mv + 78) / 98, 0, 1),
            surge: M.evalConductionWave(t, rr, laOnset, laOnset + 34, 24).intensity,
            depolSweep: evalSweep(t, laOnset, pDur * 0.65, pDur + 180),
            repolSweep: evalSweep(t, laOnset + 96, 90, 120),
            mv: laAP.mv, phase: laAP.phase, contraction: laCont, filling: (1 - laCont) * 0.35, fibrillation: 0,
            status: H.getChamberStatus(laAP, laCont, (1 - laCont) * 0.35, 0)
          },
          rv: {
            intensity: M.clamp((rvAP.mv + 83) / 111, 0, 1),
            surge: M.evalConductionWave(t, rr, rvOnset, rvOnset + (isRBBB ? 70 : 52), 28).intensity,
            depolSweep: evalSweep(t, rvOnset, isRBBB ? 76 : 54, qtInterval + 35),
            repolSweep: evalSweep(t, tStart + (isRBBB ? 18 : -8), tDur * 0.92, tDur + 40),
            mv: rvAP.mv, phase: rvAP.phase, contraction: rvCont, filling: rvFill, fibrillation: 0,
            status: H.getChamberStatus(rvAP, rvCont, rvFill, 0)
          },
          lv: {
            intensity: M.clamp((lvAP.mv + 83) / 113, 0, 1),
            surge: M.evalConductionWave(t, rr, lvOnset, lvOnset + (isRBBB ? 52 : 76), 28).intensity,
            depolSweep: evalSweep(t, lvOnset, isRBBB ? 54 : 80, qtInterval + 35),
            repolSweep: evalSweep(t, tStart + (isRBBB ? -8 : 22), tDur * 0.94, tDur + 44),
            mv: lvAP.mv, phase: lvAP.phase, contraction: lvCont, filling: lvFill, fibrillation: 0,
            status: H.getChamberStatus(lvAP, lvCont, lvFill, 0)
          },
          septum: {
            intensity: M.clamp((sepAP.mv + 83) / 113, 0, 1),
            surge: M.evalConductionWave(t, rr, sepOnset, sepOnset + 36, 22).intensity,
            depolSweep: evalSweep(t, sepOnset, 44, qtInterval + 25),
            mv: sepAP.mv, phase: sepAP.phase, contraction: (rvCont + lvCont) * 0.5
          }
        },
        valves: { tricuspid, mitral, pulmonary, aortic },
        vessels: { paPulse: pulmonary * rvCont, aortaPulse: aortic * lvCont, svcFlow: 0.5, ivcFlow: 0.5, pvFlow: 0.5 }
      };
    }

    function getSegmentAt(tMs) {
      const t = M.wrapTime(tMs, rr);
      for (let i = 0; i < segments.length; i++) {
        if (t >= segments[i].startMs && t < segments[i].endMs) return segments[i];
      }
      return segments[segments.length - 1];
    }

    return {
      rhythmId: side,
      hr,
      durationMs: rr,
      intervals: { rr, pr: prInterval, qrs: qrsDur, qt: qtInterval, qtc: Math.round(qtInterval / sqrtRR) },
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

  // ===========================================================================
  // 3. WPW PRE-EXCITATION SYNDROME (预激综合征 · Kent 旁路)
  // ===========================================================================
  function computeWPWCycle(hrInput) {
    const hr = M.clamp(Math.round(hrInput || 75), 60, 105);
    const rr = Math.round(60000 / hr);
    const sqrtRR = Math.sqrt(rr / 1000);

    const pStart = 68;
    const pDur = 86;
    const pEnd = pStart + pDur;
    // Classic WPW short PR interval (<120 ms)!
    const prInterval = 98;
    const deltaStart = pStart + prInterval; // ~166 ms — starts almost right at P end!
    const deltaDur = 46;
    const qrsFusionStart = deltaStart + deltaDur; // Normal AV->His->Purkinje arrives here!
    const qrsDur = 128; // Delta + fused QRS
    const qrsEnd = deltaStart + qrsDur;

    const qtInterval = Math.round(416 * sqrtRR);
    const tEnd = deltaStart + qtInterval;
    const tDur = Math.round(qtInterval * 0.43);
    const stEnd = Math.max(qrsEnd + 30, tEnd - tDur);
    const tStart = stEnd;

    const saOnset = pStart - 22;
    const raOnset = pStart;
    const laOnset = pStart + 24;
    const avOnset = pStart + 44;
    const hisOnset = qrsFusionStart - 20;
    const purkOnset = qrsFusionStart - 4;

    const vPhase2 = Math.max(54, stEnd - qrsFusionStart + 16);
    const vPhase3 = Math.max(68, tDur - 14);

    const apConfigs = {
      sa: { type: 'slow', isPacemaker: true, onset: saOnset, upstrokeDur: 50, repolDur: 118, mdp: -60, threshold: -40, peak: 10, phase4Power: 1.45 },
      atrium: { type: 'fast', onset: raOnset + 4, rest: -85, peak: 20, notch: 8, plateauEnd: -16, upstrokeDur: 4, phase1Dur: 12, phase2Dur: 82, phase3Dur: 84 },
      av: { type: 'slow', isPacemaker: false, onset: avOnset, upstrokeDur: 68, repolDur: 126, mdp: -62, threshold: -54, peak: 5, phase4Power: 1.6 },
      his: { type: 'fast', onset: hisOnset, rest: -90, peak: 32, notch: 12, plateauEnd: -2, upstrokeDur: 3, phase1Dur: 12, phase2Dur: vPhase2, phase3Dur: vPhase3 },
      purkinje: { type: 'fast', onset: purkOnset, rest: -90, peak: 35, notch: 4, dome: 9, plateauEnd: -4, upstrokeDur: 2.5, phase1Dur: 14, phase2Dur: vPhase2 + 12, phase3Dur: vPhase3 + 6 },
      raMuscle: { type: 'fast', onset: raOnset, rest: -85, peak: 20, notch: 8, plateauEnd: -16, upstrokeDur: 4, phase1Dur: 12, phase2Dur: 80, phase3Dur: 82 },
      laMuscle: { type: 'fast', onset: laOnset, rest: -85, peak: 20, notch: 8, plateauEnd: -16, upstrokeDur: 4, phase1Dur: 12, phase2Dur: 80, phase3Dur: 82 },
      // Pre-excited LV base fires EARLY via Kent bundle; single-cell Phase 0 stays fast Na+ (~3.5 ms), while slurred ECG Delta wave comes from slow myocardial cell-to-cell spread!
      lvPreExcited: { type: 'fast', onset: deltaStart, rest: -90, peak: 28, notch: 14, dome: 15, plateauEnd: 1, upstrokeDur: 3.5, phase1Dur: 12, phase2Dur: vPhase2 + 34, phase3Dur: vPhase3 },
      rvMuscle: { type: 'fast', onset: qrsFusionStart + 10, rest: -90, peak: 30, notch: 14, dome: 15, plateauEnd: 0, upstrokeDur: 3, phase1Dur: 11, phase2Dur: vPhase2, phase3Dur: vPhase3 },
      septumMuscle: { type: 'fast', onset: qrsFusionStart + 2, rest: -90, peak: 30, notch: 16, dome: 16, plateauEnd: 2, upstrokeDur: 3, phase1Dur: 10, phase2Dur: vPhase2, phase3Dur: vPhase3 }
    };

    const channels = H.cloneChannels({
      av: {
        ecgLink: '仍正常延搁，但已被左侧 Kent 旁路“抄近道”绕过！',
        ionMechanism: '房室结本身传导正常，但由于存在先天性房室附加旁路（Kent 束，紫色通路），冲动绕过房室结延搁提前激活左心室基底！'
      },
      ventricle: {
        name: '心室肌（旁路预激）',
        cellType: '实线左室预激(δ波) / 虚线正常希浦激动',
        ecgLink: 'PR<120ms + 起始粗钝 δ波 + 宽大融合 QRS',
        ionMechanism: '实线展示经 Kent 旁路提前启动的左室预激部位（单细胞 0期仍为快 Na⁺ 除极，但未走希浦网只能沿普通心肌逐格缓慢扩布，故体表 QRS 起始画出斜坡状 δ波）；随后虚线所示正常希浦冲动追上并融合完成全心室除极。'
      }
    });

    const segments = [
      { id: 'tp_pre', groupId: 'tp', label: 'TP段', shortLabel: 'TP', startMs: 0, endMs: pStart, color: '#64748b', title: 'TP段 · 舒张末期', electrical: '窦房结正常起搏。', mechanical: '全心舒张。' },
      { id: 'p', groupId: 'p', label: 'P波', shortLabel: 'P波', startMs: pStart, endMs: pEnd, color: '#fb923c', title: 'P波 · 心房除极并兵分两路', electrical: '冲动同时抵达房室结与左侧房室 Kent 旁路（紫色通路）——旁路毫无延搁！', mechanical: '左右心房正常除极。' },
      { id: 'delta', groupId: 'delta', label: '旁路 δ波', shortLabel: 'δ波(预激)', startMs: deltaStart, endMs: qrsFusionStart, color: '#c084fc', title: `WPW 核心特征 · 短 PR (${prInterval}ms) + 旁路预激 Delta 波 (δ波)`, electrical: '冲动经紫色 Kent 旁路抢先绕过房室结，缓慢预激左室侧壁心肌，在 QRS 起始画出典型斜坡状粗钝 δ波！此时正常冲动仍在房室结延搁中。', mechanical: '左室基底提前局部激动。' },
      { id: 'qrs_fuse', groupId: 'qrs', label: '融合QRS', shortLabel: '融合QRS', startMs: qrsFusionStart, endMs: qrsEnd, color: '#38bdf8', title: '双路融合 · 宽大融合 QRS 波群', electrical: '房室结延搁结束，正常希浦系高速波追上预激波并融合，共同完成双心室除极，QRS 总时限增宽至 128 ms。', mechanical: '左右心室随即强力收缩射血。' },
      { id: 'st', groupId: 'st', label: 'ST段', shortLabel: 'ST段', startMs: qrsEnd, endMs: stEnd, color: '#a78bfa', title: 'ST段 · 继发性轻微改变', electrical: '因初始预激改变除极顺序，伴轻度继发性 ST-T 变化。', mechanical: '心室收缩射血。' },
      { id: 't', groupId: 't', label: 'T波', shortLabel: 'T波', startMs: tStart, endMs: tEnd, color: '#34d399', title: 'T波 · 继发性低平/轻度倒置 T波', electrical: '心室复极顺序随之改变，T波呈低平或轻度反向。', mechanical: '射血结束，半月瓣关闭。' },
      { id: 'tp', groupId: 'tp', label: 'TP段', shortLabel: 'TP', startMs: tEnd, endMs: rr, color: '#64748b', title: 'TP段 · 静息舒张（易发折返性室上速）', electrical: '静息恢复；临床上 Kent 旁路与房室结极易构成大折返环诱发阵发性心动过速。', mechanical: '被动充盈。' }
    ];

    function evalKey(key, tMs) {
      const cfg = apConfigs[key];
      return cfg.type === 'slow' ? M.evalSlowResponseAP(tMs, rr, cfg) : M.evalFastResponseAP(tMs, rr, cfg);
    }

    function sampleECG(tMs) {
      const t = M.wrapTime(tMs, rr);
      const p = H.pWaveAt(t, pStart, pDur, rr, 0.155);
      // Iconic slurred ascending Delta wave seamlessly merging into R peak!
      const delta = M.periodicAsymGaussian(t, deltaStart + deltaDur * 0.72, 0.44, deltaDur * 0.42, 18, rr);
      const rMain = M.periodicAsymGaussian(t, qrsFusionStart + 28, 1.18, 18, 14, rr);
      const s = M.periodicAsymGaussian(t, qrsFusionStart + 62, -0.18, 10, 12, rr);
      const tWave = H.tWaveAt(t, tStart, tDur, rr, -0.16); // Classic secondary mild T inversion
      return { mv: p + delta + rMain + s + tWave };
    }

    function sampleAP(channelId, tMs) {
      if (channelId === 'ventricle') {
        const pre = evalKey('lvPreExcited', tMs);
        const normV = evalKey('rvMuscle', tMs);
        return Object.assign({}, pre, { secondaryMv: normV.mv, secondaryNorm: normV.norm, secondaryPhase: normV.phase });
      }
      return evalKey(channelId, tMs);
    }

    function evalSweep(t, onset, durW, win) {
      const dt = M.elapsedSince(t, onset, rr);
      return dt >= win ? 0 : M.clamp(dt / Math.max(1, durW), 0, 1);
    }

    function sampleHeartState(tMs) {
      const t = M.wrapTime(tMs, rr);
      const saAP = evalKey('sa', t);
      const avAP = evalKey('av', t);
      const raAP = evalKey('raMuscle', t);
      const laAP = evalKey('laMuscle', t);
      const sepAP = evalKey('septumMuscle', t);
      const rvAP = evalKey('rvMuscle', t);
      const lvAP = evalKey('lvPreExcited', t);

      const raCont = M.evalContraction(t, rr, raOnset + 28, pEnd + 6, qrsFusionStart + 14);
      const laCont = M.evalContraction(t, rr, laOnset + 24, pEnd + 24, qrsFusionStart + 32);
      const lvCont = M.evalContraction(t, rr, deltaStart + 38, stEnd + 20, tEnd + 36);
      const rvCont = M.evalContraction(t, rr, qrsFusionStart + 28, stEnd + 24, tEnd + 38);

      const tricuspid = M.clamp((1 - M.smoothstep(0.06, 0.24, rvCont)) * (0.72 + 0.28 * raCont), 0, 1);
      const mitral = M.clamp((1 - M.smoothstep(0.06, 0.24, lvCont)) * (0.72 + 0.28 * laCont), 0, 1);
      const pulmonary = M.smoothstep(0.28, 0.64, rvCont);
      const aortic = M.smoothstep(0.3, 0.66, lvCont);

      return {
        pathology: { blocks: [], kentBundle: true, ectopicFocus: null },
        nodes: {
          saNode: { intensity: M.clamp((saAP.mv + 44) / 54, 0, 1), mv: saAP.mv, phase: saAP.phase },
          avNode: { intensity: M.clamp((avAP.mv + 54) / 59, 0, 1), mv: avAP.mv, phase: avAP.phase }
        },
        pathways: {
          internodal: M.evalConductionWave(t, rr, saOnset + 14, avOnset + 10, 44),
          bachmann: M.evalConductionWave(t, rr, saOnset + 18, laOnset + 40, 44),
          kentBundle: M.evalConductionWave(t, rr, laOnset + 28, deltaStart + 28, 42),
          hisBundle: M.evalConductionWave(t, rr, hisOnset, qrsFusionStart, 36),
          leftBundle: M.evalConductionWave(t, rr, hisOnset + 10, qrsFusionStart + 18, 40),
          rightBundle: M.evalConductionWave(t, rr, hisOnset + 12, qrsFusionStart + 20, 40),
          purkinjeLeft: M.evalConductionWave(t, rr, purkOnset, qrsEnd - 12, 48),
          purkinjeRight: M.evalConductionWave(t, rr, purkOnset + 2, qrsEnd - 8, 48)
        },
        chambers: {
          ra: {
            intensity: M.clamp((raAP.mv + 78) / 98, 0, 1), surge: M.evalConductionWave(t, rr, raOnset, raOnset + 32, 22).intensity,
            depolSweep: evalSweep(t, raOnset, 56, 220), repolSweep: evalSweep(t, raOnset + 94, 88, 120),
            mv: raAP.mv, phase: raAP.phase, contraction: raCont, filling: (1 - raCont) * 0.35, fibrillation: 0,
            status: H.getChamberStatus(raAP, raCont, (1 - raCont) * 0.35, 0)
          },
          la: {
            intensity: M.clamp((laAP.mv + 78) / 98, 0, 1), surge: M.evalConductionWave(t, rr, laOnset, laOnset + 32, 22).intensity,
            depolSweep: evalSweep(t, laOnset, 58, 220), repolSweep: evalSweep(t, laOnset + 94, 88, 120),
            mv: laAP.mv, phase: laAP.phase, contraction: laCont, filling: (1 - laCont) * 0.35, fibrillation: 0,
            status: H.getChamberStatus(laAP, laCont, (1 - laCont) * 0.35, 0)
          },
          rv: {
            intensity: M.clamp((rvAP.mv + 83) / 113, 0, 1), surge: M.evalConductionWave(t, rr, purkOnset, qrsEnd, 28).intensity,
            depolSweep: evalSweep(t, qrsFusionStart + 6, 56, qtInterval + 25), repolSweep: evalSweep(t, tStart, tDur * 0.92, tDur + 35),
            mv: rvAP.mv, phase: rvAP.phase, contraction: rvCont, filling: (1 - rvCont) * 0.45, fibrillation: 0,
            status: H.getChamberStatus(rvAP, rvCont, (1 - rvCont) * 0.45, 0)
          },
          lv: {
            intensity: M.clamp((lvAP.mv + 83) / 111, 0, 1), surge: M.evalConductionWave(t, rr, deltaStart, qrsEnd, 30).intensity,
            depolSweep: evalSweep(t, deltaStart, qrsDur * 0.78, qtInterval + 35), repolSweep: evalSweep(t, tStart - 4, tDur * 0.94, tDur + 38),
            mv: lvAP.mv, phase: lvAP.phase, contraction: lvCont, filling: (1 - lvCont) * 0.45, fibrillation: 0,
            status: H.getChamberStatus(lvAP, lvCont, (1 - lvCont) * 0.45, 0)
          },
          septum: {
            intensity: M.clamp((sepAP.mv + 83) / 113, 0, 1), surge: 0.3,
            depolSweep: evalSweep(t, qrsFusionStart + 2, 42, qtInterval + 20),
            mv: sepAP.mv, phase: sepAP.phase, contraction: (rvCont + lvCont) * 0.5
          }
        },
        valves: { tricuspid, mitral, pulmonary, aortic },
        vessels: { paPulse: pulmonary * rvCont, aortaPulse: aortic * lvCont, svcFlow: 0.5, ivcFlow: 0.5, pvFlow: 0.5 }
      };
    }

    function getSegmentAt(tMs) {
      const t = M.wrapTime(tMs, rr);
      for (let i = 0; i < segments.length; i++) {
        if (t >= segments[i].startMs && t < segments[i].endMs) return segments[i];
      }
      return segments[segments.length - 1];
    }

    return {
      rhythmId: 'wpw',
      hr,
      durationMs: rr,
      intervals: { rr, pr: prInterval, qrs: qrsDur, qt: qtInterval, qtc: Math.round(qtInterval / sqrtRR) },
      milestones: { saOnset, pStart, pEnd, qrsStart: deltaStart, qrsEnd, stEnd, tStart, tEnd },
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
    id: 'rbbb',
    name: '完全性右束支传导阻滞（RBBB）',
    englishName: 'Complete RBBB',
    group: '束支阻滞与预激旁路',
    category: 'warning',
    badge: '右束支阻滞',
    defaultHR: 72,
    hrRange: { min: 55, max: 100 },
    description: '右束支传导中断，左室正常先除极收缩，右室经心肌慢传显著延迟（宽钝 S波，QRS ≥120 ms）。',
    computeCycle: (hr) => computeBundleBlockCycle('rbbb', hr)
  });

  CardioSim.RhythmRegistry.register({
    id: 'lbbb',
    name: '完全性左束支传导阻滞（LBBB）',
    englishName: 'Complete LBBB',
    group: '束支阻滞与预激旁路',
    category: 'abnormal',
    badge: '左束支阻滞',
    defaultHR: 72,
    hrRange: { min: 55, max: 100 },
    description: '左束支传导中断，右室率先除极收缩，左室显著滞后并形成宽大顿挫 R波与继发 ST-T 倒置。',
    computeCycle: (hr) => computeBundleBlockCycle('lbbb', hr)
  });

  CardioSim.RhythmRegistry.register({
    id: 'wpw',
    name: '预激综合征（WPW · Kent旁路）',
    englishName: 'WPW Syndrome',
    group: '束支阻滞与预激旁路',
    category: 'warning',
    badge: '旁路预激',
    defaultHR: 75,
    hrRange: { min: 60, max: 105 },
    description: '先天性 Kent 旁路绕过房室结提前预激心室，呈现典型短 PR (<120 ms)、起始 δ波与宽大融合 QRS。',
    computeCycle: computeWPWCycle
  });
})(window);
