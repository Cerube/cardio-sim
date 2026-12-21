/**
 * CardioSim - Normal Sinus Rhythm (窦性心律) Physiological Model
 *
 * Implements medically accurate Lead II ECG morphology, regional transmembrane
 * action potentials (SA Node, Atrial Muscle, AV Node, His-Bundle Branches,
 * Purkinje Fibers, Ventricular Endo/Epi Myocardium), physiological HR scaling
 * (Bazett QT relation), conduction wavefront propagation, and chamber
 * excitation-contraction states.
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});
  const M = CardioSim.Math;

  const CHANNELS = [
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
        '4期由 If（Na⁺内流）与 T型 Ca²⁺ 通道共同触发自动除极；达阈电位（-40 mV）后由 L型 Ca²⁺ 缓慢内流产生0期，无明显平台期，3期由 K⁺ 外流复极。',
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
        '快 Na⁺ 通道开放引发陡峭0期除极（先右房后左房），对应心电图 P波；平台期较短，复极波（Ta波）常隐匿于 QRS 波群内。',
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
        '慢反应细胞（L型 Ca²⁺ 主导0期），传导速度仅 ~0.05 m/s，造成约 100 ms 的房室延搁（对应 PR段等电位线），确保心房充分排血充盈心室。',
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
        '兴奋越过房室结后经希氏束与左右束支沿室间隔高速下传（1.5~2 m/s），左侧间隔支率先激动室间隔中下部（形成 Q波）。',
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
        '心脏传导最快部位（2~4 m/s），具有显著1期切迹与最长动作电位时程（有效不应期最长），保证左右心室肌几乎同步除极。',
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
        '0期快 Na⁺ 内流形成 QRS波群；2期 Ca²⁺ 内流与 K⁺ 外流平衡形成平台期（对应等电位 ST段）；心外膜复极早于心内膜，形成正向 T波。',
      heartTargets: ['rv', 'lv', 'septum']
    }
  ];

  function computeCycle(hrInput) {
    const hr = M.clamp(Math.round(hrInput || 75), 60, 100);
    const rr = 60000 / hr; // ms (1000 ms at 60 bpm, 800 ms at 75 bpm, 600 ms at 100 bpm)
    const hrFrac = (hr - 60) / 40; // 0 at 60 bpm, 1 at 100 bpm
    const sqrtRR = Math.sqrt(rr / 1000);

    // Physiological interval scaling
    const pStart = Math.round(M.clamp(rr * 0.088, 52, 84)); // ~70 ms at 75 bpm
    const pDur = Math.round(M.lerp(94, 84, hrFrac));        // ~90 ms at 75 bpm
    const pEnd = pStart + pDur;                             // ~160 ms at 75 bpm

    const prInterval = Math.round(M.lerp(172, 146, hrFrac)); // ~162 ms at 75 bpm (normal 120-200)
    const qrsStart = pStart + prInterval;                    // ~232 ms at 75 bpm
    const qrsDur = Math.round(M.lerp(92, 86, hrFrac));       // ~90 ms at 75 bpm (normal 60-100)
    const qrsEnd = qrsStart + qrsDur;                        // ~322 ms at 75 bpm

    const qtcTarget = 404; // Normal QTc ~404 ms
    const qtInterval = Math.round(qtcTarget * sqrtRR);       // ~361 ms at 75 bpm
    const tEnd = qrsStart + qtInterval;                      // ~593 ms at 75 bpm
    const tDur = Math.round(qtInterval * 0.44);              // ~159 ms at 75 bpm
    const stEnd = Math.max(qrsEnd + 36, tEnd - tDur);        // ~434 ms at 75 bpm
    const stDur = stEnd - qrsEnd;
    const tStart = stEnd;

    // Key conduction timing milestones (ms)
    const saOnset = Math.max(18, pStart - 22);               // ~48 ms at 75 bpm (precedes P wave!)
    const raOnset = pStart;                                  // Right atrium starts depolarizing
    const laOnset = pStart + pDur * 0.28;                    // Left atrium follows via Bachmann's bundle
    const avArrival = pStart + pDur * 0.46;                  // Impulse enters AV node
    const avOnset = avArrival + 4;
    const hisOnset = qrsStart - 24;                          // Exits AV node -> enters His bundle
    const bundleOnset = qrsStart - 14;                       // Down LBB & RBB
    const purkinjeOnset = qrsStart - 2;                      // Purkinje subendocardial fan-out
    const vEndoOnset = qrsStart + qrsDur * 0.14;             // Endocardial ventricular myocytes fire
    const vEpiOnset = qrsStart + qrsDur * 0.38;              // Epicardial ventricular myocytes fire later

    // Build clinical ECG segment metadata
    const segments = [
      {
        id: 'tp_pre',
        groupId: 'tp',
        label: 'TP段（舒张末期）',
        shortLabel: 'TP',
        startMs: 0,
        endMs: pStart,
        color: '#64748b',
        title: 'TP段 · 舒张末期与窦房结起搏准备',
        electrical:
          '心房与心室肌均处于 4期静息电位，体表心电图呈等电位基线；与此同时，窦房结正进行 4期自动除极，并在 P波起点前约 20 ms 率先触发兴奋。',
        mechanical: '房室瓣开放，心室处于被动充盈末期。'
      },
      {
        id: 'p',
        groupId: 'p',
        label: 'P波',
        shortLabel: 'P波',
        startMs: pStart,
        endMs: pEnd,
        color: '#fb923c',
        title: 'P波 · 左右心房除极',
        electrical:
          '窦房结电冲动经结间束与房间束迅速扩布至心房肌（右房略早于左房），心房肌进入 0期快速除极（Na⁺ 内流），形成圆钝正向的 P波。',
        mechanical: '心房肌在除极后随即开始收缩，将剩余约 20% 血液泵入心室（心房辅泵作用）。'
      },
      {
        id: 'pr',
        groupId: 'pr',
        label: 'PR段',
        shortLabel: 'PR段',
        startMs: pEnd,
        endMs: qrsStart,
        color: '#f472b6',
        title: 'PR段 · 房室结延搁与希浦系统传导',
        electrical:
          '心房已完全除极，兴奋经房室结缓慢下传（生理性房室延搁），末期快速通过希氏束与左右束支；因组织量小，体表记录为等电位线。',
        mechanical: '心房收缩完成最后充盈，心室保持舒张等待激动，防止房室同时收缩。'
      },
      {
        id: 'qrs',
        groupId: 'qrs',
        label: 'QRS波群',
        shortLabel: 'QRS',
        startMs: qrsStart,
        endMs: qrsEnd,
        color: '#38bdf8',
        title: 'QRS波群 · 心室快速除极',
        electrical:
          '冲动经浦肯野纤维网瞬间传遍左右心室肌：先激动室间隔（Q波），继而心尖与游离壁大规模 0期除极（高耸 R波），最后基底部除极（S波）。',
        mechanical: '心室开始等容收缩，室内压骤升使二尖瓣、三尖瓣关闭（第一心音 S1）。'
      },
      {
        id: 'st',
        groupId: 'st',
        label: 'ST段',
        shortLabel: 'ST段',
        startMs: qrsEnd,
        endMs: stEnd,
        color: '#a78bfa',
        title: 'ST段 · 心室肌平台期（完全除极态）',
        electrical:
          '左右心室肌全部处于动作电位 2期平台期（Ca²⁺ 内流与 K⁺ 外流相平衡），心室各部之间无明显电位差，体表心电图呈平坦等电位线。',
        mechanical: '心室处于强力射血期，主动脉瓣与肺动脉瓣开放，血液分别射入主动脉与肺动脉。'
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
        electrical:
          '心室肌进入 3期快速复极（K⁺ 外流主导）。因心外膜动作电位时程较心内膜短，后除极的心外膜反而先复极，复极向量与除极同向，形成正向 T波。',
        mechanical: '心室射血减慢并结束，半月瓣关闭（第二心音 S2），心室转入等容舒张。'
      },
      {
        id: 'tp',
        groupId: 'tp',
        label: 'TP段',
        shortLabel: 'TP段',
        startMs: tEnd,
        endMs: rr,
        color: '#64748b',
        title: 'TP段 · 全心电静止与心室舒张充盈',
        electrical:
          '工作心肌全部恢复至 4期静息电位（-85 ~ -90 mV），体表心电图回到等电位基线；窦房结内部则悄然开始新一轮 4期自动除极。',
        mechanical: '全心舒张期，房室瓣开放，静脉血经腔静脉与肺静脉回流并快速充盈心室。'
      }
    ];

    // Action Potential configuration for each anatomical channel
    const vEndoPhase2 = Math.max(55, stEnd - vEndoOnset + 12);
    const vEndoPhase3 = Math.max(70, tEnd - (vEndoOnset + vEndoPhase2 + 12));
    const vEpiPhase2 = Math.max(40, stEnd - vEpiOnset - 14);
    const vEpiPhase3 = Math.max(60, tEnd - 40 - (vEpiOnset + vEpiPhase2 + 14));

    const apConfigs = {
      sa: {
        type: 'slow',
        isPacemaker: true,
        onset: saOnset,
        upstrokeDur: 50,
        repolDur: 118,
        mdp: -60,
        threshold: -40,
        peak: 10,
        phase4Power: 1.45
      },
      atrium: {
        type: 'fast',
        onset: raOnset + 4,
        rest: -85,
        peak: 20,
        notch: 8,
        plateauEnd: -16,
        upstrokeDur: 4,
        phase1Dur: 12,
        phase2Dur: Math.round(M.lerp(92, 72, hrFrac)),
        phase3Dur: Math.round(M.lerp(95, 76, hrFrac))
      },
      av: {
        type: 'slow',
        isPacemaker: false,
        onset: avOnset,
        upstrokeDur: Math.round(M.lerp(72, 60, hrFrac)),
        repolDur: Math.round(M.lerp(136, 114, hrFrac)),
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
        phase1Dur: 12,
        phase2Dur: Math.round(vEndoPhase2 * 0.98),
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
        phase1Dur: 14,
        phase2Dur: Math.round(vEndoPhase2 * 1.12),
        phase3Dur: Math.round(vEndoPhase3 * 1.05)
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
        phase1Dur: 12,
        phase2Dur: Math.round(vEpiPhase2),
        phase3Dur: Math.round(vEpiPhase3)
      },
      // Separate RA, LA, Septum, RV, LV myocardial AP configs for independent 4-chamber simulation
      raMuscle: {
        type: 'fast',
        onset: raOnset,
        rest: -85,
        peak: 20,
        notch: 8,
        plateauEnd: -16,
        upstrokeDur: 4,
        phase1Dur: 12,
        phase2Dur: Math.round(M.lerp(86, 68, hrFrac)),
        phase3Dur: Math.round(M.lerp(88, 72, hrFrac))
      },
      laMuscle: {
        type: 'fast',
        onset: laOnset,
        rest: -85,
        peak: 20,
        notch: 8,
        plateauEnd: -16,
        upstrokeDur: 4,
        phase1Dur: 12,
        phase2Dur: Math.round(M.lerp(86, 68, hrFrac)),
        phase3Dur: Math.round(M.lerp(88, 72, hrFrac))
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
        phase1Dur: 11,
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
        phase1Dur: 11,
        phase2Dur: Math.round(vEndoPhase2 * 0.99),
        phase3Dur: Math.round(vEndoPhase3 * 0.99)
      }
    };

    // ECG wave geometric centers & widths for crisp Lead II morphology
    const pCenter = pStart + pDur * 0.5;
    const pSigmaL = pDur * 0.21;
    const pSigmaR = pDur * 0.2;

    const qCenter = qrsStart + qrsDur * 0.14;
    const rCenter = qrsStart + qrsDur * 0.45;
    const sCenter = qrsStart + qrsDur * 0.77;

    const tCenter = tStart + tDur * 0.58; // Classic asymmetric T wave: gentler upslope, steeper downslope
    const tSigmaL = tDur * 0.25;
    const tSigmaR = tDur * 0.175;

    function sampleECG(tMs) {
      const t = M.wrapTime(tMs, rr);

      // P wave: smooth upright rounded dome (~ +0.15 mV)
      const pWave = M.periodicAsymGaussian(t, pCenter, 0.155, pSigmaL, pSigmaR, rr);

      // Q wave: sharp small negative septal deflection (~ -0.12 mV)
      const qWave = M.periodicAsymGaussian(t, qCenter, -0.135, qrsDur * 0.055, qrsDur * 0.06, rr);

      // R wave: tall narrow sharp ventricular depolarization spike (~ +1.26 mV)
      const rWave = M.periodicAsymGaussian(t, rCenter, 1.28, qrsDur * 0.092, qrsDur * 0.092, rr);

      // S wave: crisp negative terminal basal deflection (~ -0.23 mV)
      const sWave = M.periodicAsymGaussian(t, sCenter, -0.24, qrsDur * 0.068, qrsDur * 0.075, rr);

      // T wave: asymmetric upright ventricular repolarization dome (~ +0.32 mV)
      const tWave = M.periodicAsymGaussian(t, tCenter, 0.325, tSigmaL, tSigmaR, rr);

      // Suppress tiny Gaussian tails in strictly isoelectric windows so PR / ST / TP sit cleanly at 0 mV
      const mv = pWave + qWave + rWave + sWave + tWave;
      return { mv };
    }

    function evalAPByKey(key, tMs) {
      const cfg = apConfigs[key];
      if (!cfg) return { mv: -90, norm: 0, phase: '4', phaseLabel: '4期 静息期', isDepolarizing: false, isActive: false };
      if (cfg.type === 'slow') {
        return M.evalSlowResponseAP(tMs, rr, cfg);
      }
      return M.evalFastResponseAP(tMs, rr, cfg);
    }

    function sampleAP(channelId, tMs) {
      if (channelId === 'ventricle') {
        const endo = evalAPByKey('ventricleEndo', tMs);
        const epi = evalAPByKey('ventricleEpi', tMs);
        return {
          ...endo,
          secondaryMv: epi.mv,
          secondaryNorm: epi.norm,
          secondaryPhase: epi.phase
        };
      }
      return evalAPByKey(channelId, tMs);
    }

    function getSegmentAt(tMs) {
      const t = M.wrapTime(tMs, rr);
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (t >= seg.startMs && t < seg.endMs) {
          return seg;
        }
      }
      return segments[segments.length - 1];
    }

    function evalSweepProgress(t, onset, dur, activeWindow) {
      const dt = M.elapsedSince(t, onset, rr);
      if (dt >= activeWindow) return 0;
      return M.clamp(dt / Math.max(1, dur), 0, 1);
    }

    function getChamberStatus(ap, contraction, filling) {
      if (ap.phase === '0' || ap.phase === '1') return { text: '快速除极', kind: 'depol' };
      if (contraction > 0.35) return { text: '活跃收缩', kind: 'systole' };
      if (ap.phase === '2') return { text: '平台激动', kind: 'plateau' };
      if (ap.phase === '3') return { text: '复极舒张', kind: 'repol' };
      if (filling > 0.25) return { text: '被动充盈', kind: 'fill' };
      return { text: '静息舒张', kind: 'rest' };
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
      const vEndoAP = evalAPByKey('ventricleEndo', t);

      // Conduction pathway traveling impulses
      const internodal = M.evalConductionWave(t, rr, saOnset + 14, avArrival + 6, 46);
      const bachmann = M.evalConductionWave(t, rr, saOnset + 18, laOnset + 34, 46);
      const hisBundle = M.evalConductionWave(t, rr, hisOnset, bundleOnset + 8, 36);
      const leftBundle = M.evalConductionWave(t, rr, bundleOnset, purkinjeOnset + 16, 42);
      const rightBundle = M.evalConductionWave(t, rr, bundleOnset + 2, purkinjeOnset + 18, 42);
      const purkinjeLeft = M.evalConductionWave(t, rr, purkinjeOnset, qrsStart + qrsDur * 0.72, 55);
      const purkinjeRight = M.evalConductionWave(t, rr, purkinjeOnset + 2, qrsStart + qrsDur * 0.75, 55);

      // SA & AV nodal luminous glow intensities
      const saPulse = M.clamp((saAP.mv + 44) / 54, 0, 1);
      const avPulse = M.clamp((avAP.mv + 54) / 59, 0, 1);

      // =======================================================================
      // INDEPENDENT 4-CHAMBER ELECTRICAL + MECHANICAL SIMULATION
      // =======================================================================

      // 1. RIGHT ATRIUM (RA) — depolarizes & contracts FIRST
      const raIntensity = M.clamp((raAP.mv + 78) / 98, 0, 1);
      const raDepolSurge = M.evalConductionWave(t, rr, raOnset, raOnset + 36, 26).intensity;
      const raDepolSweep = evalSweepProgress(t, raOnset, pDur * 0.62, pDur + 195);
      const raRepolSweep = evalSweepProgress(t, raOnset + 98, 95, 130);
      const raContraction = M.evalContraction(t, rr, raOnset + 28, pEnd + 6, qrsStart + 18);
      const raFilling = M.evalContraction(t, rr, qrsEnd + 10, tStart + 50, rr - 20) * 0.65;

      // 2. LEFT ATRIUM (LA) — lags RA via Bachmann's bundle (~25 ms)
      const laIntensity = M.clamp((laAP.mv + 78) / 98, 0, 1);
      const laDepolSurge = M.evalConductionWave(t, rr, laOnset, laOnset + 36, 26).intensity;
      const laDepolSweep = evalSweepProgress(t, laOnset, pDur * 0.65, pDur + 195);
      const laRepolSweep = evalSweepProgress(t, laOnset + 98, 95, 130);
      const laContraction = M.evalContraction(t, rr, laOnset + 26, pEnd + 30, qrsStart + 40);
      const laFilling = M.evalContraction(t, rr, qrsEnd + 24, tStart + 64, rr - 10) * 0.65;

      // 3. INTERVENTRICULAR SEPTUM — leads ventricles at Q wave onset
      const septumIntensity = M.clamp((septumAP.mv + 83) / 113, 0, 1);
      const septumSurge = M.evalConductionWave(t, rr, qrsStart + 2, qrsStart + 34, 24).intensity;
      const septumSweep = evalSweepProgress(t, qrsStart + 2, qrsDur * 0.45, qtInterval + 30);

      // 4. RIGHT VENTRICLE (RV) — own timing, pulmonary outflow mechanics, filled by RA kick
      const rvOnset = apConfigs.rvMuscle.onset;
      const rvIntensity = M.clamp((rvAP.mv + 83) / 113, 0, 1);
      const rvDepolSurge = M.evalConductionWave(t, rr, rvOnset - 4, qrsEnd + 8, 30).intensity;
      const rvDepolSweep = evalSweepProgress(t, rvOnset - 4, qrsDur * 0.72, qtInterval + 40);
      const rvRepolSweep = evalSweepProgress(t, tStart - 4, tDur * 0.92, tDur + 40);
      const rvContraction = M.evalContraction(t, rr, rvOnset + 24, stEnd + 20, tEnd + 34);
      const rvKickFill = M.evalContraction(t, rr, raOnset + 46, pEnd + 28, qrsStart + 36);
      const rvPassiveFill = M.evalContraction(t, rr, tEnd + 18, Math.min(rr - 18, tEnd + 100), rr) * 0.55;
      const rvFilling = M.clamp(rvKickFill * 0.9 + rvPassiveFill, 0, 1);

      // 5. LEFT VENTRICLE (LV) — thick wall, stronger systolic squeeze & apical lift, filled by LA kick
      const lvOnset = apConfigs.lvMuscle.onset;
      const lvIntensity = M.clamp((lvAP.mv + 83) / 113, 0, 1);
      const lvDepolSurge = M.evalConductionWave(t, rr, lvOnset - 4, qrsEnd + 6, 30).intensity;
      const lvDepolSweep = evalSweepProgress(t, lvOnset - 4, qrsDur * 0.72, qtInterval + 40);
      const lvRepolSweep = evalSweepProgress(t, tStart - 8, tDur * 0.96, tDur + 45);
      const lvContraction = M.evalContraction(t, rr, lvOnset + 22, stEnd + 26, tEnd + 42);
      const lvKickFill = M.evalContraction(t, rr, laOnset + 42, pEnd + 48, qrsStart + 44);
      const lvPassiveFill = M.evalContraction(t, rr, tEnd + 24, Math.min(rr - 14, tEnd + 108), rr) * 0.55;
      const lvFilling = M.clamp(lvKickFill * 0.92 + lvPassiveFill, 0, 1);

      // 6. INDEPENDENT HEART VALVES (each driven by its exact adjacent chambers!)
      const tricuspidOpen = M.clamp((1 - M.smoothstep(0.06, 0.24, rvContraction)) * (0.7 + 0.3 * raContraction), 0, 1);
      const mitralOpen = M.clamp((1 - M.smoothstep(0.06, 0.24, lvContraction)) * (0.7 + 0.3 * laContraction), 0, 1);
      const pulmonaryOpen = M.smoothstep(0.28, 0.64, rvContraction);
      const aorticOpen = M.smoothstep(0.3, 0.66, lvContraction);

      // 7. GREAT VESSEL SYSTOLIC ELASTIC PULSE (driven by respective ventricular ejection)
      const paPulse = pulmonaryOpen * rvContraction;
      const aortaPulse = aorticOpen * lvContraction;

      return {
        nodes: {
          saNode: { intensity: saPulse, mv: saAP.mv, phase: saAP.phase },
          avNode: { intensity: avPulse, mv: avAP.mv, phase: avAP.phase }
        },
        pathways: {
          internodal,
          bachmann,
          hisBundle,
          leftBundle,
          rightBundle,
          purkinjeLeft,
          purkinjeRight
        },
        chambers: {
          ra: {
            intensity: raIntensity,
            surge: raDepolSurge,
            depolSweep: raDepolSweep,
            repolSweep: raRepolSweep,
            mv: raAP.mv,
            phase: raAP.phase,
            contraction: raContraction,
            filling: raFilling,
            fibrillation: 0,
            status: getChamberStatus(raAP, raContraction, raFilling)
          },
          la: {
            intensity: laIntensity,
            surge: laDepolSurge,
            depolSweep: laDepolSweep,
            repolSweep: laRepolSweep,
            mv: laAP.mv,
            phase: laAP.phase,
            contraction: laContraction,
            filling: laFilling,
            fibrillation: 0,
            status: getChamberStatus(laAP, laContraction, laFilling)
          },
          rv: {
            intensity: rvIntensity,
            surge: rvDepolSurge,
            depolSweep: rvDepolSweep,
            repolSweep: rvRepolSweep,
            mv: rvAP.mv,
            phase: rvAP.phase,
            contraction: rvContraction,
            filling: rvFilling,
            fibrillation: 0,
            status: getChamberStatus(rvAP, rvContraction, rvFilling)
          },
          lv: {
            intensity: lvIntensity,
            surge: lvDepolSurge,
            depolSweep: lvDepolSweep,
            repolSweep: lvRepolSweep,
            mv: lvAP.mv,
            phase: lvAP.phase,
            contraction: lvContraction,
            filling: lvFilling,
            fibrillation: 0,
            status: getChamberStatus(lvAP, lvContraction, lvFilling)
          },
          septum: {
            intensity: septumIntensity,
            surge: septumSurge,
            depolSweep: septumSweep,
            mv: septumAP.mv,
            phase: septumAP.phase,
            contraction: (rvContraction + lvContraction) * 0.5
          }
        },
        valves: {
          tricuspid: tricuspidOpen,
          mitral: mitralOpen,
          pulmonary: pulmonaryOpen,
          aortic: aorticOpen
        },
        vessels: {
          paPulse,
          aortaPulse,
          svcFlow: M.clamp(0.35 + raFilling * 0.65, 0, 1),
          ivcFlow: M.clamp(0.35 + raFilling * 0.65, 0, 1),
          pvFlow: M.clamp(0.35 + laFilling * 0.65, 0, 1)
        },
        apSummary: {
          sa: saAP,
          atrium: raAP,
          av: avAP,
          his: hisAP,
          purkinje: purkAP,
          ventricle: vEndoAP
        }
      };
    }

    // Jump targets for UI quick-jump wave pills (skip duplicate tp_pre, include clean P/PR/QRS/ST/T/TP)
    const jumpTargets = segments.filter((s) => s.id !== 'tp_pre');

    return {
      rhythmId: 'normal-sinus',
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
      milestones: {
        saOnset,
        pStart,
        pEnd,
        qrsStart,
        qrsEnd,
        stEnd,
        tStart,
        tEnd
      },
      segments,
      jumpTargets,
      channels: CHANNELS,
      sampleECG,
      sampleAP,
      sampleHeartState,
      getSegmentAt
    };
  }

  CardioSim.RhythmRegistry.register({
    id: 'normal-sinus',
    name: '窦性心律',
    englishName: 'Normal Sinus Rhythm',
    group: '正常心律',
    category: 'normal',
    badge: '正常心律',
    defaultHR: 75,
    hrRange: { min: 60, max: 100 },
    description:
      '由窦房结规律起搏（60~100 次/分），电冲动沿 窦房结 → 心房 → 房室结 → 希氏束 → 左右束支 → 浦肯野纤维 → 心室肌 顺序传导。',
    computeCycle
  });
})(window);
