/**
 * CardioSim - Ventricular Arrhythmias
 * 1. 室性早搏 (PVC) — Normal sinus beat -> premature wide bizarre LV ectopic beat -> full compensatory pause -> normal beat
 * 2. 室性心动过速 (Monomorphic VT) — Rapid continuous wide-QRS ventricular tachycardia with AV dissociation
 * 3. 心室颤动 (VF) — Chaotic lethal fibrillation waves, zero effective ventricular contraction/ejection
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});
  const M = CardioSim.Math;
  const H = CardioSim.RhythmHelpers;

  // ===========================================================================
  // 1. PREMATURE VENTRICULAR CONTRACTION (室性早搏 PVC + 完全代偿间歇)
  // ===========================================================================
  function computePVCCycle(hrInput) {
    const hr = M.clamp(Math.round(hrInput || 75), 55, 95);
    const rr = Math.round(60000 / hr);
    const dur = rr * 3; // Beat 1 (Sinus) -> PVC + Blocked Sinus P2 -> Compensatory Pause -> Beat 3 (Sinus)

    const pDur = 88;
    const pr = 162;
    const qrsDur = 88;
    const stDur = 100;
    const tDur = 152;

    // 3 regular sinus P waves marching steadily (P2 hits refractory ventricles!)
    const p1 = 60;
    const p2 = p1 + rr;
    const p3 = p1 + rr * 2;

    const q1 = p1 + pr;
    const q3 = p3 + pr;

    // Premature Ventricular Contraction arrives early (coupling interval ~0.62 * RR after Q1!)
    const pvcStart = Math.round(q1 + rr * 0.6);
    const pvcQrsDur = 148;
    const pvcTDur = 188;

    const saOnsets = [p1 - 20, p2 - 20, p3 - 20].map((x) => M.wrapTime(x, dur));
    const raOnsets = [p1, p2, p3];
    const laOnsets = [p1 + 24, p2 + 24, p3 + 24];

    const avEvents = [
      { onset: p1 + 42, ampScale: 1.0, upstrokeDur: 68, repolDur: 128 },
      // P2 arrives while AV junction/ventricles are refractory from PVC!
      { onset: p2 + 42, ampScale: 0.45, upstrokeDur: 50, repolDur: 78 },
      { onset: p3 + 42, ampScale: 1.0, upstrokeDur: 68, repolDur: 128 }
    ];

    const hisOnsets = [q1 - 22, q3 - 22].map((x) => M.wrapTime(x, dur));
    // Purkinje fast network drives normal sinus beats (Q1 & Q3); ectopic LV PVC spreads slowly via working myocardium!
    const purkOnsets = [q1 - 2, q3 - 2].map((x) => M.wrapTime(x, dur));
    // During PVC, LV fires FIRST (ectopic focus!) and RV follows ~54 ms later via slow myocardial spread
    const lvOnsets = [q1 + 11, pvcStart + 4, q3 + 11];
    const rvOnsets = [q1 + 15, pvcStart + 58, q3 + 15];
    const sepOnsets = [q1 + 2, pvcStart + 28, q3 + 2];

    const channels = H.cloneChannels({
      ventricle: {
        name: '心室肌（室早对比）',
        cellType: '实线左室(异位先发) / 虚线右室(慢传滞后)',
        ecgLink: '提前宽大畸形 QRS（无相关P波）+ 反向直立 T波 + 完全代偿间歇',
        ionMechanism: '左室心尖侧壁异位起搏点提前自主除极（无窦性 P波引导），冲动向上向右跨室缓慢扩布（背离 II 导联轴），形成宽大负向畸形 QRS 与反向高大直立 T波；随后的窦性 P2 落入不应期形成完全代偿间歇。'
      }
    });

    const segments = [
      { id: 'sinus1', groupId: 'sinus1', label: '正常窦搏1', shortLabel: '窦搏1', startMs: 0, endMs: pvcStart, color: '#34d399', title: '第 1 搏 · 正常窦性心搏', electrical: '窦房结正常起搏，经房室结与希浦系统形成标准 P-QRS-T 波形。', mechanical: '四腔室按正常生理时序依次收缩。' },
      { id: 'pvc', groupId: 'pvc', label: '室性早搏(PVC)', shortLabel: 'PVC宽大畸形!', startMs: pvcStart, endMs: pvcStart + pvcQrsDur + pvcTDur, color: '#f43f5e', title: '室性早搏 (PVC) · 左室异位灶提前抢发（无相关 P波）', electrical: '左室心尖侧壁异位兴奋灶（红色星芒）提前自主除极，未走希浦高速通路而是经普通心肌向右上慢传至右室：II 导联产生宽大负向畸形 QRS（148 ms）及与主波方向相反的高大直立 T波！', mechanical: '左室提前低效抢跳（舒张充盈不足导致每搏量下降，常感“心脏咯噔一下”），右室滞后跟进。' },
      { id: 'pause', groupId: 'pause', label: '完全代偿间歇', shortLabel: '完全代偿间歇', startMs: pvcStart + pvcQrsDur + pvcTDur, endMs: p3, color: '#a78bfa', title: '完全代偿间歇（窦性 P2 落入不应期受阻）', electrical: '原本按时到来的第 2 个窦性 P波遭遇室早后心室不应期而未能下传，但未重整窦房结周期，故前、后两正常 R波间距恰好等于 2 倍正常 RR！', mechanical: '长间歇使心室高度充盈，紧随其后的正常窦搏收缩力增强（患者常感停顿后猛跳一下）。' },
      { id: 'sinus3', groupId: 'sinus3', label: '恢复窦搏', shortLabel: '恢复窦搏', startMs: p3, endMs: dur, color: '#38bdf8', title: '恢复正常窦性心搏（代偿后强搏）', electrical: '窦房结按原有节律准时发放第 3 搏，经正常传导系统激动双心室。', mechanical: '经过长代偿间歇充分充盈，双心室恢复有力同步射血。' }
    ];

    function sampleECG(tMs) {
      const t = M.wrapTime(tMs, dur);
      let mv = 0;
      // 3 regular sinus P waves (P2 partially buried in PVC T-wave)
      mv += H.pWaveAt(t, p1, pDur, dur, 0.155);
      mv += H.pWaveAt(t, p2, pDur, dur, 0.14);
      mv += H.pWaveAt(t, p3, pDur, dur, 0.155);
      // Normal Beat 1 & Beat 3
      mv += H.narrowQRSAt(t, q1, qrsDur, dur, 1);
      mv += H.tWaveAt(t, q1 + qrsDur + stDur, tDur, dur, 0.31);
      mv += H.narrowQRSAt(t, q3, qrsDur, dur, 1.06);
      mv += H.tWaveAt(t, q3 + qrsDur + stDur, tDur, dur, 0.32);
      // Wide bizarre LV apical-lateral PVC: vector moves superior-rightward away from Lead II (+60°) -> deep negative wide QRS + discordant upright T wave!
      mv += H.wideEctopicBeatAt(t, pvcStart, pvcQrsDur, pvcTDur, dur, -1);
      return { mv };
    }

    const vBase = { rest: -90, peak: 30, notch: 16, dome: 16, plateauEnd: 1, upstrokeDur: 3, phase1Dur: 10, phase2Dur: 165, phase3Dur: 135 };
    const atrBase = { rest: -85, peak: 20, notch: 8, plateauEnd: -16, upstrokeDur: 4, phase1Dur: 12, phase2Dur: 82, phase3Dur: 84 };

    function sampleAP(channelId, tMs) {
      const t = M.wrapTime(tMs, dur);
      if (channelId === 'sa') return H.evalMultiSlowAP(t, dur, saOnsets, { isPacemaker: true, upstrokeDur: 50, repolDur: 118, mdp: -60, threshold: -40, peak: 10, phase4Power: 1.45 });
      if (channelId === 'atrium') return H.evalMultiFastAP(t, dur, raOnsets, atrBase);
      if (channelId === 'av') return H.evalMultiSlowAP(t, dur, avEvents, { isPacemaker: false, upstrokeDur: 68, repolDur: 124, mdp: -62, threshold: -54, peak: 5, phase4Power: 1.6 });
      if (channelId === 'his') return H.evalMultiFastAP(t, dur, hisOnsets, Object.assign({}, vBase, { peak: 32, notch: 12 }));
      if (channelId === 'purkinje') return H.evalMultiFastAP(t, dur, purkOnsets, Object.assign({}, vBase, { peak: 35, notch: 4, dome: 9 }));
      const lv = H.evalMultiFastAP(t, dur, lvOnsets, vBase);
      const rv = H.evalMultiFastAP(t, dur, rvOnsets, vBase);
      return Object.assign({}, lv, { secondaryMv: rv.mv, secondaryNorm: rv.norm, secondaryPhase: rv.phase });
    }

    function sampleHeartState(tMs) {
      const t = M.wrapTime(tMs, dur);
      const saAP = sampleAP('sa', t);
      const avAP = sampleAP('av', t);
      const raAP = H.evalMultiFastAP(t, dur, raOnsets, atrBase);
      const laAP = H.evalMultiFastAP(t, dur, laOnsets, atrBase);
      const lvAP = H.evalMultiFastAP(t, dur, lvOnsets, vBase);
      const rvAP = H.evalMultiFastAP(t, dur, rvOnsets, vBase);
      const sepAP = H.evalMultiFastAP(t, dur, sepOnsets, vBase);

      const raCont = H.evalMultiContraction(t, dur, raOnsets.map((p) => ({ start: p + 28, peak: p + pDur + 8, end: p + pDur + 84 })));
      const laCont = H.evalMultiContraction(t, dur, laOnsets.map((p) => ({ start: p + 28, peak: p + pDur + 8, end: p + pDur + 84 })));

      // PVC contraction is weaker (poor preload), post-pause beat is stronger!
      const lvCont = H.evalMultiContraction(t, dur, [
        { start: q1 + 30, peak: q1 + qrsDur + stDur + 24, end: q1 + qrsDur + stDur + tDur + 36, amp: 1.0 },
        { start: pvcStart + 26, peak: pvcStart + pvcQrsDur + 45, end: pvcStart + pvcQrsDur + pvcTDur + 20, amp: 0.68 },
        { start: q3 + 30, peak: q3 + qrsDur + stDur + 24, end: q3 + qrsDur + stDur + tDur + 38, amp: 1.12 }
      ]);
      const rvCont = H.evalMultiContraction(t, dur, [
        { start: q1 + 34, peak: q1 + qrsDur + stDur + 20, end: q1 + qrsDur + stDur + tDur + 32, amp: 1.0 },
        { start: pvcStart + 76, peak: pvcStart + pvcQrsDur + 82, end: pvcStart + pvcQrsDur + pvcTDur + 42, amp: 0.65 },
        { start: q3 + 34, peak: q3 + qrsDur + stDur + 20, end: q3 + qrsDur + stDur + tDur + 34, amp: 1.12 }
      ]);

      const tricuspid = M.clamp((1 - M.smoothstep(0.06, 0.24, rvCont)) * (0.72 + 0.28 * raCont), 0, 1);
      const mitral = M.clamp((1 - M.smoothstep(0.06, 0.24, lvCont)) * (0.72 + 0.28 * laCont), 0, 1);
      const pulmonary = M.smoothstep(0.28, 0.64, rvCont);
      const aortic = M.smoothstep(0.3, 0.66, lvCont);

      const isPvcWindow = M.elapsedSince(t, pvcStart - 25, dur) < pvcQrsDur + 120;

      return {
        pathology: { blocks: [], kentBundle: false, ectopicFocus: isPvcWindow ? 'lv-ectopic' : null },
        nodes: {
          saNode: { intensity: M.clamp((saAP.mv + 44) / 54, 0, 1), mv: saAP.mv, phase: saAP.phase },
          avNode: { intensity: M.clamp((avAP.mv + 54) / 59, 0, 1), mv: avAP.mv, phase: avAP.phase }
        },
        pathways: {
          internodal: H.evalMultiWave(t, dur, raOnsets.map((p) => ({ start: p - 6, end: p + 48, tail: 42 }))),
          bachmann: H.evalMultiWave(t, dur, raOnsets.map((p) => ({ start: p - 2, end: p + 60, tail: 42 }))),
          hisBundle: H.evalMultiWave(t, dur, [q1, q3].map((q) => ({ start: q - 22, end: q - 4, tail: 34 }))),
          leftBundle: H.evalMultiWave(t, dur, [q1, q3].map((q) => ({ start: q - 12, end: q + 14, tail: 40 }))),
          rightBundle: H.evalMultiWave(t, dur, [q1, q3].map((q) => ({ start: q - 10, end: q + 16, tail: 40 }))),
          purkinjeLeft: H.evalMultiWave(t, dur, [q1, q3].map((q) => ({ start: q - 2, end: q + 62, tail: 48 }))),
          purkinjeRight: H.evalMultiWave(t, dur, [q1, q3].map((q) => ({ start: q, end: q + 66, tail: 48 })))
        },
        chambers: {
          ra: {
            intensity: M.clamp((raAP.mv + 78) / 98, 0, 1), surge: 0.25,
            depolSweep: H.evalMultiSweep(t, dur, raOnsets, 56, 220), repolSweep: H.evalMultiSweep(t, dur, raOnsets.map((x) => x + 96), 88, 120),
            mv: raAP.mv, phase: raAP.phase, contraction: raCont, filling: (1 - raCont) * 0.35, fibrillation: 0,
            status: H.getChamberStatus(raAP, raCont, 0.2, 0)
          },
          la: {
            intensity: M.clamp((laAP.mv + 78) / 98, 0, 1), surge: 0.25,
            depolSweep: H.evalMultiSweep(t, dur, laOnsets, 58, 220), repolSweep: H.evalMultiSweep(t, dur, laOnsets.map((x) => x + 96), 88, 120),
            mv: laAP.mv, phase: laAP.phase, contraction: laCont, filling: (1 - laCont) * 0.35, fibrillation: 0,
            status: H.getChamberStatus(laAP, laCont, 0.2, 0)
          },
          rv: {
            intensity: M.clamp((rvAP.mv + 83) / 113, 0, 1), surge: isPvcWindow ? 0.35 : 0.25,
            depolSweep: H.evalMultiSweep(t, dur, rvOnsets, 76, 360), repolSweep: H.evalMultiSweep(t, dur, [q1 + qrsDur + stDur, pvcStart + pvcQrsDur + 20, q3 + qrsDur + stDur], 150, 180),
            mv: rvAP.mv, phase: rvAP.phase, contraction: rvCont, filling: (1 - rvCont) * 0.45, fibrillation: 0,
            status: H.getChamberStatus(rvAP, rvCont, (1 - rvCont) * 0.45, 0)
          },
          lv: {
            intensity: M.clamp((lvAP.mv + 83) / 113, 0, 1), surge: isPvcWindow ? 0.45 : 0.25,
            depolSweep: H.evalMultiSweep(t, dur, lvOnsets, 72, 360), repolSweep: H.evalMultiSweep(t, dur, [q1 + qrsDur + stDur, pvcStart + pvcQrsDur + 12, q3 + qrsDur + stDur], 150, 180),
            mv: lvAP.mv, phase: lvAP.phase, contraction: lvCont, filling: (1 - lvCont) * 0.45, fibrillation: 0,
            status: H.getChamberStatus(lvAP, lvCont, (1 - lvCont) * 0.45, 0)
          },
          septum: {
            intensity: M.clamp((sepAP.mv + 83) / 113, 0, 1), surge: 0.3,
            depolSweep: H.evalMultiSweep(t, dur, sepOnsets, 48, 340),
            mv: sepAP.mv, phase: sepAP.phase, contraction: (rvCont + lvCont) * 0.5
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

    return {
      rhythmId: 'pvc',
      hr,
      durationMs: dur,
      intervals: { rr, pr: `${pr}/无P`, qrs: `${qrsDur}/${pvcQrsDur}ms`, qt: qrsDur + stDur + tDur, qtc: '完全代偿' },
      milestones: { saOnset: p1 - 20, pStart: p1, pEnd: p1 + pDur, qrsStart: pvcStart, qrsEnd: pvcStart + pvcQrsDur, stEnd: pvcStart + pvcQrsDur + 20, tStart: pvcStart + pvcQrsDur + 20, tEnd: pvcStart + pvcQrsDur + pvcTDur },
      segments,
      jumpTargets: [
        { id: 'sinus1', label: '正常窦搏', startMs: p1, endMs: q1 + qrsDur, color: '#34d399' },
        { id: 'pvc', label: '室性早搏(PVC)', startMs: pvcStart, endMs: pvcStart + pvcQrsDur + 40, color: '#f43f5e' },
        { id: 'pause', label: '代偿间歇', startMs: pvcStart + pvcQrsDur + pvcTDur, endMs: p3, color: '#a78bfa' },
        { id: 'sinus3', label: '恢复窦搏', startMs: p3, endMs: q3 + qrsDur, color: '#38bdf8' }
      ],
      channels,
      sampleECG,
      sampleAP,
      sampleHeartState,
      getSegmentAt
    };
  }

  // ===========================================================================
  // 2. MONOMORPHIC VENTRICULAR TACHYCARDIA (室性心动过速 VT)
  // ===========================================================================
  function computeVTCycle(hrInput) {
    const hr = M.clamp(Math.round(hrInput || 170), 150, 210);
    const vRR = Math.round(60000 / hr);
    const dur = vRR * 4; // 4 continuous rapid wide-QRS ventricular beats (~1412 ms)

    const vQrsDur = Math.round(vRR * 0.44); // Broad wide QRS ~150 ms
    const vTDur = Math.round(vRR * 0.48);
    const vtOnsets = [0, 1, 2, 3].map((k) => Math.round(k * vRR + 35));

    // Independent slower sinus atria (AV dissociation!) ~75-85 BPM
    const pOnsets = [Math.round(dur * 0.14), Math.round(dur * 0.64)];

    const channels = H.cloneChannels({
      sa: { ecgLink: '仍按慢速独立起搏（房室分离）', ionMechanism: '窦房结仍以正常偏慢节律独立发放冲动激动心房，但无法下传已被高频室速占据的心室。' },
      his: { ecgLink: '未主导传导（心室异位折返旁路控制）', ionMechanism: '室性心动过速由心室肌内部折返环直接驱动，正常希浦前向传导不再主导心室激动。' },
      purkinje: { ecgLink: '未主导传导（心肌逐格缓慢扩布致 QRS 增宽）', ionMechanism: '冲动绕开希浦高速传导网，直接沿心室工作心肌扩布，因此体表形成连续宽大畸形 QRS（>140 ms）。' },
      ventricle: {
        name: '心室肌（室速折返）',
        cellType: '左室折返先发(实线) / 右室跟进(虚线)',
        ecgLink: '连续宽大负向 QRS (>140ms) + 反向直立 T波 · 150~210 次/分',
        ionMechanism: '左室心尖侧壁瘢痕/缺血区折返环以极高频率驱动全心室连续除极（单个心肌细胞仍为快 Na⁺ 0期，但跨室心肌慢传形成宽大负向畸形 QRS 与反向 T波），极易恶化为室颤！'
      }
    });

    const segments = [
      { id: 'vt1', groupId: 'vt', label: '连续宽QRS室速', shortLabel: '宽QRS室速1', startMs: 0, endMs: vtOnsets[1], color: '#f43f5e', title: `单形性室性心动过速 (${hr} BPM) · 危急宽 QRS`, electrical: '左室心尖侧壁异位折返环（红色星芒）高速发放连续宽大畸形 QRS（II 导联主波向下、无正常希浦传导），继发 T波与主波方向相反呈高大直立。', mechanical: '心室高速浅表搏动且失去房室协调，心输出量骤降，易诱发低血压休克或阿-斯发作！' },
      { id: 'vt2', groupId: 'dissoc', label: '伴房室分离', shortLabel: '房室分离', startMs: vtOnsets[1], endMs: vtOnsets[2], color: '#fb923c', title: '室速典型特征 · 房室分离（心房慢跳、心室急跳）', electrical: '可见左右心房独立以慢频除极收缩，与高速狂奔的心室完全脱节——房室分离是鉴别室速与室上速伴差传的金标准。', mechanical: '房室瓣在心室急跳期间难以充分开放充盈。' },
      { id: 'vt3', groupId: 'vt', label: '连续宽QRS', shortLabel: '宽QRS室速3', startMs: vtOnsets[2], endMs: vtOnsets[3], color: '#f43f5e', title: '持续单形性宽大畸形波群', electrical: '每个宽大 QRS 形态一致（单形性室速），连续快速循环。', mechanical: '灌注严重不足，需紧急复律或药物终止。' },
      { id: 'vt4', groupId: 'vt', label: '连续宽QRS', shortLabel: '宽QRS室速4', startMs: vtOnsets[3], endMs: dur, color: '#f43f5e', title: '持续室性心动过速', electrical: '心室肌几乎无静息期，刚完成复极立即被下一折返波再次除极。', mechanical: '射血分数显著降低，随时有演变为室颤的风险。' }
    ];

    function sampleECG(tMs) {
      const t = M.wrapTime(tMs, dur);
      let mv = 0;
      pOnsets.forEach((p) => { mv += H.pWaveAt(t, p, 82, dur, 0.12); });
      // Lower-lateral LV VT focus -> predominantly negative wide QRS in Lead II + discordant upright T wave
      vtOnsets.forEach((o) => { mv += H.wideEctopicBeatAt(t, o, vQrsDur, vTDur, dur, -1); });
      return { mv };
    }

    const vBase = { rest: -88, peak: 26, notch: 10, dome: 12, plateauEnd: -4, upstrokeDur: 4, phase1Dur: 10, phase2Dur: Math.round(vRR * 0.34), phase3Dur: Math.round(vRR * 0.34) };
    const atrBase = { rest: -85, peak: 20, notch: 8, plateauEnd: -16, upstrokeDur: 4, phase1Dur: 12, phase2Dur: 80, phase3Dur: 82 };

    const lvOnsets = vtOnsets;
    const rvOnsets = vtOnsets.map((o) => M.wrapTime(o + 46, dur));

    function sampleAP(channelId, tMs) {
      const t = M.wrapTime(tMs, dur);
      if (channelId === 'sa') return H.evalMultiSlowAP(t, dur, pOnsets.map((p) => M.wrapTime(p - 20, dur)), { isPacemaker: true, upstrokeDur: 50, repolDur: 118, mdp: -60, threshold: -40, peak: 10, phase4Power: 1.45 });
      if (channelId === 'atrium') return H.evalMultiFastAP(t, dur, pOnsets, atrBase);
      if (channelId === 'av') return H.evalMultiSlowAP(t, dur, pOnsets.map((p) => ({ onset: p + 40, ampScale: 0.45, upstrokeDur: 46, repolDur: 78 })), { isPacemaker: false, upstrokeDur: 46, repolDur: 78, mdp: -62, threshold: -54, peak: 5, phase4Power: 1.6 });
      if (channelId === 'his') return { mv: -90, norm: 0, phase: '4', phaseLabel: '未主导传导', isDepolarizing: false, isActive: false };
      if (channelId === 'purkinje') return { mv: -90, norm: 0, phase: '4', phaseLabel: '未主导传导', isDepolarizing: false, isActive: false };
      const lv = H.evalMultiFastAP(t, dur, lvOnsets, vBase);
      const rv = H.evalMultiFastAP(t, dur, rvOnsets, vBase);
      return Object.assign({}, lv, { secondaryMv: rv.mv, secondaryNorm: rv.norm, secondaryPhase: rv.phase });
    }

    function sampleHeartState(tMs) {
      const t = M.wrapTime(tMs, dur);
      const saAP = sampleAP('sa', t);
      const avAP = sampleAP('av', t);
      const raAP = H.evalMultiFastAP(t, dur, pOnsets, atrBase);
      const laAP = H.evalMultiFastAP(t, dur, pOnsets.map((p) => p + 24), atrBase);
      const lvAP = H.evalMultiFastAP(t, dur, lvOnsets, vBase);
      const rvAP = H.evalMultiFastAP(t, dur, rvOnsets, vBase);

      const raCont = H.evalMultiContraction(t, dur, pOnsets.map((p) => ({ start: p + 26, peak: p + 90, end: p + 165 })));
      const laCont = H.evalMultiContraction(t, dur, pOnsets.map((p) => ({ start: p + 48, peak: p + 112, end: p + 185 })));
      // Rapid shallow ventricular contraction (reduced stroke volume!)
      const lvCont = H.evalMultiContraction(t, dur, lvOnsets.map((o) => ({ start: o + 24, peak: o + vQrsDur + 26, end: o + vRR - 18, amp: 0.58 })));
      const rvCont = H.evalMultiContraction(t, dur, rvOnsets.map((o) => ({ start: o + 24, peak: o + vQrsDur + 20, end: o + vRR - 18, amp: 0.54 })));

      const tricuspid = 1 - M.smoothstep(0.08, 0.28, rvCont);
      const mitral = 1 - M.smoothstep(0.08, 0.28, lvCont);
      const pulmonary = M.smoothstep(0.28, 0.65, rvCont) * 0.65;
      const aortic = M.smoothstep(0.28, 0.65, lvCont) * 0.65;

      return {
        pathology: { blocks: [], kentBundle: false, ectopicFocus: 'lv-ectopic' },
        nodes: {
          saNode: { intensity: M.clamp((saAP.mv + 44) / 54, 0, 1), mv: saAP.mv, phase: saAP.phase },
          avNode: { intensity: M.clamp((avAP.mv + 54) / 59, 0, 1), mv: avAP.mv, phase: avAP.phase }
        },
        pathways: {
          internodal: H.evalMultiWave(t, dur, pOnsets.map((p) => ({ start: p - 6, end: p + 48, tail: 40 }))),
          bachmann: H.evalMultiWave(t, dur, pOnsets.map((p) => ({ start: p, end: p + 60, tail: 40 }))),
          hisBundle: { head: 0, tail: 0, intensity: 0 },
          leftBundle: { head: 0, tail: 0, intensity: 0 },
          rightBundle: { head: 0, tail: 0, intensity: 0 },
          purkinjeLeft: { head: 0, tail: 0, intensity: 0 },
          purkinjeRight: { head: 0, tail: 0, intensity: 0 }
        },
        chambers: {
          ra: { intensity: M.clamp((raAP.mv + 78) / 98, 0, 1), surge: 0.22, depolSweep: H.evalMultiSweep(t, dur, pOnsets, 56, 200), repolSweep: 0, mv: raAP.mv, phase: raAP.phase, contraction: raCont, filling: 0.2, fibrillation: 0, status: H.getChamberStatus(raAP, raCont, 0.2, 0) },
          la: { intensity: M.clamp((laAP.mv + 78) / 98, 0, 1), surge: 0.22, depolSweep: H.evalMultiSweep(t, dur, pOnsets.map((p) => p + 24), 56, 200), repolSweep: 0, mv: laAP.mv, phase: laAP.phase, contraction: laCont, filling: 0.2, fibrillation: 0, status: H.getChamberStatus(laAP, laCont, 0.2, 0) },
          rv: { intensity: M.clamp((rvAP.mv + 82) / 108, 0, 1), surge: 0.35, depolSweep: H.evalMultiSweep(t, dur, rvOnsets, vQrsDur * 0.7, vRR * 0.85), repolSweep: 0, mv: rvAP.mv, phase: rvAP.phase, contraction: rvCont, filling: 0.1, fibrillation: 0.14, status: H.getChamberStatus(rvAP, rvCont, 0.1, 0) },
          lv: { intensity: M.clamp((lvAP.mv + 82) / 108, 0, 1), surge: 0.42, depolSweep: H.evalMultiSweep(t, dur, lvOnsets, vQrsDur * 0.65, vRR * 0.85), repolSweep: 0, mv: lvAP.mv, phase: lvAP.phase, contraction: lvCont, filling: 0.1, fibrillation: 0.14, status: H.getChamberStatus(lvAP, lvCont, 0.1, 0) },
          septum: { intensity: M.clamp((lvAP.mv + 82) / 108, 0, 1), surge: 0.35, depolSweep: 1, mv: lvAP.mv, phase: lvAP.phase, contraction: (rvCont + lvCont) * 0.5 }
        },
        valves: { tricuspid, mitral, pulmonary, aortic },
        vessels: { paPulse: pulmonary * rvCont * 0.55, aortaPulse: aortic * lvCont * 0.55, svcFlow: 0.3, ivcFlow: 0.3, pvFlow: 0.3 }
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
      rhythmId: 'vt',
      hr,
      durationMs: dur,
      intervals: { rr: vRR, pr: '房室分离', qrs: vQrsDur, qt: vRR - 25, qtc: '危急室速' },
      milestones: { saOnset: pOnsets[0] - 20, pStart: pOnsets[0], pEnd: pOnsets[0] + 82, qrsStart: vtOnsets[0], qrsEnd: vtOnsets[0] + vQrsDur, stEnd: vtOnsets[0] + vQrsDur + 20, tStart: vtOnsets[0] + vQrsDur + 20, tEnd: vtOnsets[1] },
      segments,
      jumpTargets: [
        { id: 'vt', label: '宽QRS室速', startMs: vtOnsets[0], endMs: vtOnsets[0] + vQrsDur, color: '#f43f5e' },
        { id: 'dissoc', label: '独立P波分离', startMs: pOnsets[0], endMs: pOnsets[0] + 120, color: '#fb923c' }
      ],
      channels,
      sampleECG,
      sampleAP,
      sampleHeartState,
      getSegmentAt
    };
  }

  // ===========================================================================
  // 3. VENTRICULAR FIBRILLATION (心室颤动 VF — 危急心脏骤停!)
  // ===========================================================================
  function computeVFCycle() {
    const dur = 2000;

    const channels = H.cloneChannels({
      sa: { ecgLink: '完全丧失有效驱动作用', ionMechanism: '全身循环骤停导致急性心肌缺血缺氧，正常传导级联彻底失效。' },
      ventricle: {
        name: '心室肌（紊乱颤动）',
        cellType: '多灶混沌微折返 · 无有效机械收缩',
        ecgLink: 'P-QRS-T 完全消失，呈振幅频率极不规则颤动波',
        ionMechanism: '左右心室肌分裂为无数各自为政的混沌微折返涡旋，跨膜电位高频杂乱起伏，心室无法协同收缩，心排血量瞬间归零！'
      }
    });

    const segments = [
      { id: 'vf_coarse', groupId: 'vf1', label: '粗大型室颤波', shortLabel: '粗大室颤波', startMs: 0, endMs: 1050, color: '#ef4444', title: '心室颤动 (VF) · 粗颤期 — 心脏骤停！', electrical: 'P波、QRS波群、T波全部消失，代之以形态、振幅与频率完全紊乱的连续起伏波（250~500 次/分）。', mechanical: '左右心室呈无序虫蠕样高频颤动，有效射血完全归零（无动脉搏动），需立即电除颤与 CPR！' },
      { id: 'vf_fine', groupId: 'vf2', label: '细小型室颤波', shortLabel: '细小室颤波', startMs: 1050, endMs: dur, color: '#dc2626', title: '心室颤动 (VF) · 能量衰减波段', electrical: '随着心肌缺氧加重，室颤波幅渐趋低平杂乱，若不立即电除颤将迅速演变为心室停搏（直线）。', mechanical: '主、肺动脉均无血流射出，脑与冠脉灌注中断。' }
    ];

    function sampleECG(tMs) {
      const t = M.wrapTime(tMs, dur);
      const w = (2 * Math.PI * t) / dur;
      // Smooth envelope shifting between coarse VF (first half) and finer chaotic VF (second half)
      const env = 0.65 + 0.35 * Math.cos(w);
      const mv =
        env *
        (0.42 * Math.sin(w * 9 + 0.3) +
          0.31 * Math.cos(w * 14 + 1.5) +
          0.24 * Math.sin(w * 19 + 2.8) +
          0.16 * Math.sin(w * 27 + 0.9) +
          0.1 * Math.cos(w * 37 + 2.1));
      return { mv };
    }

    function sampleAP(channelId, tMs) {
      const t = M.wrapTime(tMs, dur);
      const w = (2 * Math.PI * t) / dur;
      if (channelId === 'sa') return { mv: -56 + 3 * Math.sin(w * 7), norm: 0.1, phase: '4', phaseLabel: '缺血抑制', isDepolarizing: false, isActive: false };
      if (channelId === 'atrium') return { mv: -76 + 6 * Math.sin(w * 11 + 1), norm: 0.12, phase: '4', phaseLabel: '无效微颤', isDepolarizing: false, isActive: false };
      if (channelId === 'av') return { mv: -58 + 5 * Math.cos(w * 13), norm: 0.12, phase: '4', phaseLabel: '紊乱侵入', isDepolarizing: false, isActive: false };
      if (channelId === 'his' || channelId === 'purkinje') {
        const mv = -55 + 24 * Math.sin(w * 15 + (channelId === 'his' ? 0.5 : 2.1)) + 12 * Math.cos(w * 23);
        return { mv, norm: M.clamp((mv + 90) / 120, 0, 1), phase: '0', phaseLabel: '混沌激荡', isDepolarizing: true, isActive: true };
      }
      // Chaotic ventricular APs (Endo vs Epi completely out of phase!)
      const mv1 = -40 + 36 * Math.sin(w * 11 + 0.4) + 18 * Math.cos(w * 19 + 1.3);
      const mv2 = -42 + 34 * Math.cos(w * 13 + 2.2) + 18 * Math.sin(w * 21 + 0.6);
      return {
        mv: mv1,
        secondaryMv: mv2,
        norm: M.clamp((mv1 + 90) / 120, 0, 1),
        secondaryNorm: M.clamp((mv2 + 90) / 120, 0, 1),
        phase: '0',
        phaseLabel: '混沌室颤',
        isDepolarizing: true,
        isActive: true
      };
    }

    function sampleHeartState(tMs) {
      const t = M.wrapTime(tMs, dur);
      const w = (2 * Math.PI * t) / dur;
      const vAP = sampleAP('ventricle', t);
      const lvGlow = 0.48 + 0.42 * Math.sin(w * 15 + 0.4);
      const rvGlow = 0.48 + 0.42 * Math.cos(w * 17 + 1.9);

      return {
        pathology: { blocks: [], kentBundle: false, ectopicFocus: 'vfib' },
        nodes: { saNode: { intensity: 0.08, mv: -56, phase: '4' }, avNode: { intensity: 0.15, mv: -58, phase: '4' } },
        pathways: {
          internodal: { head: 0, tail: 0, intensity: 0 },
          bachmann: { head: 0, tail: 0, intensity: 0 },
          hisBundle: { head: 0, tail: 0, intensity: 0 },
          leftBundle: { head: 0, tail: 0, intensity: 0 },
          rightBundle: { head: 0, tail: 0, intensity: 0 },
          purkinjeLeft: { head: 0, tail: 0, intensity: 0 },
          purkinjeRight: { head: 0, tail: 0, intensity: 0 }
        },
        chambers: {
          ra: { intensity: 0.12, surge: 0, depolSweep: 1, repolSweep: 0, mv: -76, phase: '4', contraction: 0, filling: 0.1, fibrillation: 0.25, status: { text: '无效微颤', kind: 'rest' } },
          la: { intensity: 0.12, surge: 0, depolSweep: 1, repolSweep: 0, mv: -76, phase: '4', contraction: 0, filling: 0.1, fibrillation: 0.25, status: { text: '无效微颤', kind: 'rest' } },
          rv: { intensity: rvGlow, surge: 0.35, depolSweep: 1, repolSweep: 0, mv: vAP.secondaryMv, phase: '0', contraction: 0, filling: 0, fibrillation: 1.0, status: { text: '混沌室颤', kind: 'fib' } },
          lv: { intensity: lvGlow, surge: 0.35, depolSweep: 1, repolSweep: 0, mv: vAP.mv, phase: '0', contraction: 0, filling: 0, fibrillation: 1.0, status: { text: '混沌室颤', kind: 'fib' } },
          septum: { intensity: (lvGlow + rvGlow) * 0.5, surge: 0.3, depolSweep: 1, mv: vAP.mv, phase: '0', contraction: 0 }
        },
        // Zero effective valve opening / ejection!
        valves: { tricuspid: 0.2, mitral: 0.2, pulmonary: 0, aortic: 0 },
        vessels: { paPulse: 0, aortaPulse: 0, svcFlow: 0.08, ivcFlow: 0.08, pvFlow: 0.08 }
      };
    }

    function getSegmentAt(tMs) {
      const t = M.wrapTime(tMs, dur);
      return t < 1050 ? segments[0] : segments[1];
    }

    return {
      rhythmId: 'vf',
      hr: 0,
      hrLabel: '紊乱',
      durationMs: dur,
      intervals: { rr: '无法辨认', pr: '—', qrs: '消失', qt: '—', qtc: '心脏骤停' },
      milestones: { saOnset: 0, pStart: 0, pEnd: 0, qrsStart: 400, qrsEnd: 600, stEnd: 800, tStart: 800, tEnd: 1000 },
      segments,
      jumpTargets: [
        { id: 'vf1', label: '粗大室颤波', startMs: 0, endMs: 1050, color: '#ef4444' },
        { id: 'vf2', label: '细小衰减波', startMs: 1050, endMs: dur, color: '#dc2626' }
      ],
      channels,
      sampleECG,
      sampleAP,
      sampleHeartState,
      getSegmentAt
    };
  }

  CardioSim.RhythmRegistry.register({
    id: 'pvc',
    name: '室性早搏（室早 PVC）',
    englishName: 'Premature Ventricular Contraction',
    group: '室性心律失常',
    category: 'warning',
    badge: '异位早搏',
    defaultHR: 75,
    hrRange: { min: 55, max: 95 },
    description: '正常窦搏后左室心尖侧壁异位灶提前发放宽大畸形 QRS（无相关 P波、II 导联主波向下伴反向直立 T波），继以完全代偿间歇。',
    computeCycle: computePVCCycle
  });

  CardioSim.RhythmRegistry.register({
    id: 'vt',
    name: '室性心动过速（室速 VT）',
    englishName: 'Ventricular Tachycardia',
    group: '室性心律失常',
    category: 'critical',
    badge: '危急 · 室速',
    defaultHR: 170,
    hrRange: { min: 150, max: 210 },
    description: '心室异位折返环引发连续快速宽大畸形 QRS（150~210 次/分），伴典型房室分离，易恶化为室颤。',
    computeCycle: computeVTCycle
  });

  CardioSim.RhythmRegistry.register({
    id: 'vf',
    name: '心室颤动（室颤 VF）',
    englishName: 'Ventricular Fibrillation',
    group: '室性心律失常',
    category: 'critical',
    badge: '危急 · 心脏骤停',
    defaultHR: 0,
    hrRange: null, // Chaotic rhythm - no fixed HR slider
    description: 'P-QRS-T 完全消失代之以杂乱无章的颤动波；左右心室混沌高频颤动，有效排血瞬间归零！',
    computeCycle: computeVFCycle
  });
})(window);
