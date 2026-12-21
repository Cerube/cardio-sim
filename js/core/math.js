/**
 * CardioSim - Core Mathematical & Electrophysiology Waveform Primitives
 * Provides reusable smooth wave functions, cyclic time utilities, and
 * biologically faithful Action Potential (AP) waveform synthesizers.
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    if (edge0 === edge1) return x < edge0 ? 0 : 1;
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function smootherstep(edge0, edge1, x) {
    if (edge0 === edge1) return x < edge0 ? 0 : 1;
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  /**
   * Wrap time t into [0, duration)
   */
  function wrapTime(t, duration) {
    if (duration <= 0) return 0;
    return ((t % duration) + duration) % duration;
  }

  /**
   * Elapsed time since eventStart in a periodic cycle of length duration.
   * Returns value in [0, duration).
   */
  function elapsedSince(t, eventStart, duration) {
    return wrapTime(t - eventStart, duration);
  }

  /**
   * Asymmetric Gaussian bump (different sigma for left & right sides).
   * Ideal for realistic P, Q, R, S, T ECG waves.
   */
  function asymGaussian(t, center, amp, sigmaLeft, sigmaRight) {
    const dt = t - center;
    const s = dt < 0 ? sigmaLeft : sigmaRight;
    if (s <= 0) return 0;
    const z = dt / s;
    return amp * Math.exp(-0.5 * z * z);
  }

  /**
   * Periodic asymmetric Gaussian evaluated with wrap-around neighbors (-1, 0, +1 cycles)
   * so wave tails remain seamless across cycle boundaries.
   */
  function periodicAsymGaussian(t, center, amp, sigmaLeft, sigmaRight, duration) {
    return (
      asymGaussian(t, center, amp, sigmaLeft, sigmaRight) +
      asymGaussian(t - duration, center, amp, sigmaLeft, sigmaRight) +
      asymGaussian(t + duration, center, amp, sigmaLeft, sigmaRight)
    );
  }

  /**
   * Synthesizes a textbook Slow-Response Pacemaker / Nodal Action Potential
   * (SA Node or AV Node).
   *
   * Phases:
   *  - Phase 0: Slow Ca2+ depolarization (threshold -> peak)
   *  - Phase 3: K+ repolarization (peak -> mdp)
   *  - Phase 4: Spontaneous diastolic depolarization (mdp -> threshold)
   */
  function evalSlowResponseAP(t, duration, cfg) {
    const dt = elapsedSince(t, cfg.onset, duration);
    const upDur = cfg.upstrokeDur;     // Phase 0 duration (ms)
    const repolDur = cfg.repolDur;     // Phase 3 duration (ms)
    const activeDur = upDur + repolDur;
    const mdp = cfg.mdp;               // Max diastolic potential, e.g. -60 mV
    const threshold = cfg.threshold;   // Threshold potential, e.g. -40 mV
    const peak = cfg.peak;             // Peak potential, e.g. +10 mV
    const slopePower = cfg.phase4Power || 1.35;

    let mv;
    let phase;
    let phaseLabel;
    let isDepolarizing = false;

    if (dt < upDur) {
      // Phase 0: Smooth slow Ca2+ depolarization with rounded peak
      const u = dt / upDur;
      // Smooth sine-bell ascent from threshold to peak
      const ease = Math.sin((u * Math.PI) / 2);
      // Slight gentle curve at bottom blending from Phase 4 slope
      const blend = 0.35 * smoothstep(0, 1, u) + 0.65 * ease;
      mv = lerp(threshold, peak, blend);
      phase = '0';
      phaseLabel = '0期 缓慢除极';
      isDepolarizing = true;
    } else if (dt < activeDur) {
      // Phase 3: Smooth K+ repolarization back to MDP
      const u = (dt - upDur) / repolDur;
      const ease = 0.5 - 0.5 * Math.cos(u * Math.PI);
      mv = lerp(peak, mdp, ease);
      phase = '3';
      phaseLabel = '3期 复极';
    } else {
      // Phase 4: Spontaneous diastolic depolarization (or slow drift for AV node)
      const p4Dur = Math.max(1, duration - activeDur);
      const u = clamp((dt - activeDur) / p4Dur, 0, 1);
      // Starts flat near MDP then gently rises toward threshold
      const rise = Math.pow(u, slopePower);
      mv = lerp(mdp, threshold, rise);
      phase = '4';
      phaseLabel = cfg.isPacemaker ? '4期 自动除极' : '4期 静息/舒张';
    }

    const norm = clamp((mv - mdp) / (peak - mdp), 0, 1);
    const isActive = dt < activeDur * 0.85;

    return { mv, norm, phase, phaseLabel, isDepolarizing, isActive };
  }

  /**
   * Synthesizes a textbook Fast-Response Action Potential
   * (Atrial muscle, His-Bundle, Purkinje fibers, Ventricular Endo/Epi).
   *
   * Phases:
   *  - Phase 0: Rapid Na+ upstroke (rest -> peak)
   *  - Phase 1: Early transient K+ repolarization notch (peak -> notch)
   *  - Phase 2: Ca2+/K+ plateau (notch -> plateauEnd, optional dome)
   *  - Phase 3: Rapid K+ repolarization (plateauEnd -> rest)
   *  - Phase 4: Stable resting membrane potential (rest)
   */
  function evalFastResponseAP(t, duration, cfg) {
    const dt = elapsedSince(t, cfg.onset, duration);
    const rest = cfg.rest;               // e.g. -90 mV
    const peak = cfg.peak;               // e.g. +30 mV
    const notch = cfg.notch;             // e.g. +12 mV
    const dome = cfg.dome !== undefined ? cfg.dome : notch; // Optional epicardial dome
    const plateauEnd = cfg.plateauEnd;   // e.g. -2 mV

    const t0 = cfg.upstrokeDur;          // Phase 0 duration (2-5 ms)
    const t1 = t0 + cfg.phase1Dur;       // End of Phase 1 notch
    const t2 = t1 + cfg.phase2Dur;       // End of Phase 2 plateau
    const t3 = t2 + cfg.phase3Dur;       // End of Phase 3 repolarization

    let mv;
    let phase;
    let phaseLabel;
    let isDepolarizing = false;

    if (dt < t0) {
      // Phase 0: Rapid Na+ influx
      const u = dt / Math.max(0.5, t0);
      mv = lerp(rest, peak, smoothstep(0, 1, u));
      phase = '0';
      phaseLabel = '0期 快速除极';
      isDepolarizing = true;
    } else if (dt < t1) {
      // Phase 1: Early rapid repolarization notch
      const u = (dt - t0) / Math.max(1, cfg.phase1Dur);
      mv = lerp(peak, notch, smootherstep(0, 1, u));
      phase = '1';
      phaseLabel = '1期 快速复极初期';
    } else if (dt < t2) {
      // Phase 2: Plateau (with optional subtle epicardial dome)
      const u = (dt - t1) / Math.max(1, cfg.phase2Dur);
      const domeBump = (dome - notch) * Math.sin(Math.min(1, u * 2.2) * Math.PI) * (1 - u * 0.5);
      // Slight downward convex slope toward end of plateau
      const plateauBase = lerp(notch, plateauEnd, Math.pow(u, 1.35));
      mv = plateauBase + domeBump;
      phase = '2';
      phaseLabel = '2期 平台期';
    } else if (dt < t3) {
      // Phase 3: Rapid repolarization back to rest
      const u = (dt - t2) / Math.max(1, cfg.phase3Dur);
      // Sigmoidal repolarization curve (steepest in the middle, gentle asymptotic tail to rest)
      const ease = smootherstep(0, 1, u);
      mv = lerp(plateauEnd, rest, ease);
      phase = '3';
      phaseLabel = '3期 快速复极末期';
    } else {
      // Phase 4: Stable resting membrane potential
      mv = rest;
      phase = '4';
      phaseLabel = '4期 静息期';
    }

    const norm = clamp((mv - rest) / (peak - rest), 0, 1);
    const isActive = dt < t3 * 0.96;

    return { mv, norm, phase, phaseLabel, isDepolarizing, isActive };
  }

  /**
   * Computes a traveling electrical pulse along a conduction pathway segment [startMs, endMs].
   * Returns:
   *  - head: [0..1] leading edge of wavefront along path
   *  - tail: [0..1] trailing edge of active glow along path
   *  - intensity: [0..1] overall brightness of the pathway
   */
  function evalConductionWave(t, duration, startMs, endMs, tailMs) {
    const travel = Math.max(1, endMs - startMs);
    const dt = elapsedSince(t, startMs, duration);
    const totalWindow = travel + tailMs;

    if (dt >= totalWindow) {
      return { head: 0, tail: 0, intensity: 0 };
    }

    const head = clamp(dt / travel, 0, 1);
    const tail = clamp((dt - tailMs * 0.45) / (travel + tailMs * 0.55), 0, 1);

    // Smooth fade-in at start and fade-out at tail end
    const fadeIn = smoothstep(0, Math.min(18, travel * 0.4), dt);
    const fadeOut = 1 - smoothstep(travel, totalWindow, dt);
    const intensity = clamp(fadeIn * fadeOut, 0, 1);

    return { head, tail, intensity };
  }

  /**
   * Smooth mechanical contraction envelope (excitation-contraction coupling).
   * Peaks smoothly after onset and relaxes cleanly during diastole.
   */
  function evalContraction(t, duration, startMs, peakMs, endMs) {
    const dt = elapsedSince(t, startMs, duration);
    const total = endMs - startMs;
    if (dt >= total || total <= 0) return 0;

    const riseDur = Math.max(1, peakMs - startMs);
    const fallDur = Math.max(1, endMs - peakMs);

    if (dt < riseDur) {
      return smootherstep(0, 1, dt / riseDur);
    }
    return 1 - smootherstep(0, 1, (dt - riseDur) / fallDur);
  }

  CardioSim.Math = {
    clamp,
    lerp,
    smoothstep,
    smootherstep,
    wrapTime,
    elapsedSince,
    asymGaussian,
    periodicAsymGaussian,
    evalSlowResponseAP,
    evalFastResponseAP,
    evalConductionWave,
    evalContraction
  };
})(window);
