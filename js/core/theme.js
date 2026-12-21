/**
 * CardioSim - Theme Manager (System / Light / Dark)
 * Manages persisted user theme preference ('system' | 'light' | 'dark'),
 * syncs documentElement [data-theme] with OS prefers-color-scheme in real time,
 * and provides high-contrast Canvas & accent color palettes for both themes.
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});
  const STORAGE_KEY = 'cardiosim-theme-mode';

  // High-contrast light-mode ink replacements for neon dark-mode waveform/segment colors
  const LIGHT_COLOR_MAP = {
    '#facc15': '#b45309', // SA Node gold -> rich amber ochre
    '#fb923c': '#ea580c', // Atrium / P-wave orange -> deep tangerine
    '#f472b6': '#db2777', // AV Node / PR pink -> vivid rose-magenta
    '#38bdf8': '#0284c7', // His-Bundle / QRS sky -> crisp clinical blue
    '#2dd4bf': '#0d9488', // Purkinje teal -> rich teal
    '#f87171': '#dc2626', // Ventricle endo red -> crimson
    '#c084fc': '#7c3aed', // Ventricle epi / Kent violet -> deep violet
    '#a78bfa': '#6d28d9', // ST segment purple -> royal purple
    '#34d399': '#059669', // T-wave / ECG emerald -> deep emerald
    '#f43f5e': '#e11d48', // Pathology / block rose -> vivid crimson
    '#ef4444': '#dc2626', // Critical red
    '#dc2626': '#b91c1c', // Fine VF red
    '#64748b': '#475569'  // TP baseline slate -> darker slate
  };

  const PALETTES = {
    dark: {
      isLight: false,
      canvasBg: '#09111d',
      headerBg: '#0d1726',
      footerBg: '#0c1524',
      divider: 'rgba(148, 163, 184, 0.14)',
      apRowDivider: 'rgba(148, 163, 184, 0.13)',
      apRowHover: 'rgba(255, 255, 255, 0.045)',
      ecgGridMinor: 'rgba(45, 212, 191, 0.055)',
      ecgGridMajor: 'rgba(45, 212, 191, 0.13)',
      apGridMajor: 'rgba(148, 163, 184, 0.07)',
      zeroLine: 'rgba(148, 163, 184, 0.26)',
      apZeroLine: 'rgba(148, 163, 184, 0.22)',
      ecgTraceDim: 'rgba(52, 211, 153, 0.36)',
      ecgTraceActive: '#34d399',
      ecgTraceShadow: 'rgba(52, 211, 153, 0.85)',
      ecgFillTop: 'rgba(52, 211, 153, 0.28)',
      ecgFillMid: 'rgba(16, 185, 129, 0.06)',
      ecgFillBot: 'rgba(16, 185, 129, 0.0)',
      segBandAlphaActive: 0.16,
      segBandAlphaIdle: 0.055,
      apBandAlphaActive: 0.085,
      apBandAlphaIdle: 0.025,
      segBorderAlpha: 0.22,
      apBorderAlpha: 0.16,
      headerActiveText: '#f8fafc',
      scaleText: 'rgba(148, 163, 184, 0.58)',
      calText: 'rgba(148, 163, 184, 0.52)',
      tickText: 'rgba(148, 163, 184, 0.72)',
      apTickText: 'rgba(148, 163, 184, 0.48)',
      apLegendText: 'rgba(203, 213, 225, 0.72)',
      hoverLine: 'rgba(226, 232, 240, 0.35)',
      playhead: 'rgba(248, 250, 252, 0.85)',
      apPlayhead: 'rgba(248, 250, 252, 0.8)',
      beaconFill: '#ecfdf5',
      beaconStroke: '#10b981',
      railTrack: 'rgba(51, 65, 85, 0.7)',
      railFill: '#34d399',
      thumbFill: '#f8fafc',
      thumbStroke: '#34d399',
      apDotCenterExcited: '#ffffff',
      apCurveDimAlpha: 0.34,
      apCurveHoverAlpha: 0.55,
      apFillAlpha: 0.12,
      apFillHoverAlpha: 0.22
    },
    light: {
      isLight: true,
      canvasBg: '#ffffff',
      headerBg: '#f8fafc',
      footerBg: '#f8fafc',
      divider: 'rgba(15, 23, 42, 0.10)',
      apRowDivider: 'rgba(15, 23, 42, 0.09)',
      apRowHover: 'rgba(15, 23, 42, 0.035)',
      // Authentic medical ECG pink-coral calibration paper grid!
      ecgGridMinor: 'rgba(225, 29, 72, 0.06)',
      ecgGridMajor: 'rgba(225, 29, 72, 0.15)',
      apGridMajor: 'rgba(15, 23, 42, 0.06)',
      zeroLine: 'rgba(15, 23, 42, 0.22)',
      apZeroLine: 'rgba(15, 23, 42, 0.18)',
      ecgTraceDim: 'rgba(5, 150, 105, 0.36)',
      ecgTraceActive: '#059669',
      ecgTraceShadow: 'rgba(5, 150, 105, 0.32)',
      ecgFillTop: 'rgba(16, 185, 129, 0.20)',
      ecgFillMid: 'rgba(16, 185, 129, 0.05)',
      ecgFillBot: 'rgba(16, 185, 129, 0.0)',
      segBandAlphaActive: 0.14,
      segBandAlphaIdle: 0.05,
      apBandAlphaActive: 0.09,
      apBandAlphaIdle: 0.03,
      segBorderAlpha: 0.24,
      apBorderAlpha: 0.18,
      headerActiveText: '#0f172a',
      scaleText: 'rgba(71, 85, 105, 0.78)',
      calText: 'rgba(100, 116, 139, 0.75)',
      tickText: 'rgba(71, 85, 105, 0.85)',
      apTickText: 'rgba(100, 116, 139, 0.75)',
      apLegendText: 'rgba(51, 65, 85, 0.85)',
      hoverLine: 'rgba(15, 23, 42, 0.28)',
      playhead: 'rgba(15, 23, 42, 0.76)',
      apPlayhead: 'rgba(15, 23, 42, 0.72)',
      beaconFill: '#ffffff',
      beaconStroke: '#059669',
      railTrack: 'rgba(203, 213, 225, 0.92)',
      railFill: '#059669',
      thumbFill: '#ffffff',
      thumbStroke: '#059669',
      apDotCenterExcited: '#ffffff',
      apCurveDimAlpha: 0.38,
      apCurveHoverAlpha: 0.62,
      apFillAlpha: 0.11,
      apFillHoverAlpha: 0.2
    }
  };

  const mediaQuery =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

  let currentMode = 'system'; // 'system' | 'light' | 'dark'
  let resolvedTheme = 'dark'; // 'light' | 'dark'
  const listeners = new Set();

  function readStoredMode() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        return saved;
      }
    } catch (_) {
      // Ignore storage access errors in restricted environments
    }
    return 'system';
  }

  function resolve(mode) {
    if (mode === 'light' || mode === 'dark') return mode;
    return mediaQuery && mediaQuery.matches ? 'dark' : 'light';
  }

  function applyToDOM() {
    resolvedTheme = resolve(currentMode);
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.dataset.themeMode = currentMode;
    root.style.colorScheme = resolvedTheme;
  }

  function notify() {
    listeners.forEach((fn) => {
      try {
        fn(resolvedTheme, currentMode);
      } catch (err) {
        console.error('Theme listener error:', err);
      }
    });
  }

  function setMode(mode) {
    const valid = mode === 'light' || mode === 'dark' || mode === 'system' ? mode : 'system';
    currentMode = valid;
    try {
      localStorage.setItem(STORAGE_KEY, valid);
    } catch (_) {
      // Ignore storage errors
    }
    applyToDOM();
    notify();
  }

  function getMode() {
    return currentMode;
  }

  function getResolved() {
    return resolvedTheme;
  }

  function getPalette() {
    return PALETTES[resolvedTheme] || PALETTES.dark;
  }

  function mapColor(hexColor) {
    if (!hexColor || resolvedTheme !== 'light') return hexColor;
    const key = String(hexColor).toLowerCase();
    return LIGHT_COLOR_MAP[key] || hexColor;
  }

  function onChange(fn) {
    if (typeof fn === 'function') listeners.add(fn);
    return () => listeners.delete(fn);
  }

  // Initialize immediately
  currentMode = readStoredMode();
  applyToDOM();

  // Live OS theme synchronization when in 'system' mode
  if (mediaQuery) {
    const onSysChange = () => {
      if (currentMode === 'system') {
        applyToDOM();
        notify();
      }
    };
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', onSysChange);
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(onSysChange);
    }
  }

  CardioSim.Theme = {
    setMode,
    getMode,
    getResolved,
    getPalette,
    mapColor,
    onChange
  };
})(window);
