/**
 * CardioSim - Main Application Controller
 * Orchestrates the Rhythm Engine, Heart SVG View, ECG Progress Bar Scrubber,
 * Aligned Action Potential Panel, Playback Loop, and Interactive Controls.
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});
  const M = CardioSim.Math;

  function init() {
    // =========================================================================
    // 1. STATE
    // =========================================================================
    const state = {
      rhythm: CardioSim.RhythmRegistry.getDefault(),
      hr: 75,
      cycle: null,
      currentTime: 0,
      isPlaying: true,
      wasPlayingBeforeScrub: false,
      speed: 0.25, // Slow-motion default so SA -> AV -> His -> Purkinje -> Ventricle is clear
      viewMode: 'longitudinal',
      showHighlights: true,
      showLabels: true,
      showBeat: true,
      showFlows: true,
      showBands: true,
      conductionLong: true,
      conductionAnt: false,
      hoveredChannel: null,
      hoveredStructureId: null,
      lastSegId: null
    };

    if (!state.rhythm) {
      console.error('No rhythms registered in CardioSim.RhythmRegistry.');
      return;
    }
    state.hr = state.rhythm.defaultHR || 75;

    // =========================================================================
    // 2. DOM REFERENCES
    // =========================================================================
    const dom = {
      rhythmSelect: document.getElementById('rhythm-select'),
      rhythmBadge: document.getElementById('rhythm-badge'),
      hrSlider: document.getElementById('hr-slider'),
      hrDisplay: document.getElementById('hr-display'),
      valRR: document.getElementById('val-rr'),
      valPR: document.getElementById('val-pr'),
      valQRS: document.getElementById('val-qrs'),
      valQT: document.getElementById('val-qt'),
      valQTc: document.getElementById('val-qtc'),

      btnViewLong: document.getElementById('btn-view-long'),
      btnViewAnt: document.getElementById('btn-view-ant'),
      btnToggleDrawer: document.getElementById('btn-toggle-drawer'),
      layerDrawer: document.getElementById('layer-drawer'),
      drawerActiveCount: document.getElementById('drawer-active-count'),
      toggleHighlight: document.getElementById('toggle-highlight'),
      toggleConduction: document.getElementById('toggle-conduction'),
      toggleConductionLabel: document.getElementById('toggle-conduction-label'),
      toggleLabels: document.getElementById('toggle-labels'),
      toggleBeat: document.getElementById('toggle-beat'),
      toggleFlows: document.getElementById('toggle-flows'),
      toggleBands: document.getElementById('toggle-bands'),

      heartContainer: document.getElementById('heart-container'),
      heartStage: document.querySelector('.heart-stage'),
      heartTooltip: document.getElementById('heart-tooltip'),
      tooltipTitle: document.getElementById('tooltip-title'),
      tooltipMv: document.getElementById('tooltip-mv'),
      tooltipDesc: document.getElementById('tooltip-desc'),

      chamberCards: {
        ra: {
          card: document.querySelector('.chamber-card[data-chamber="ra"]'),
          mv: document.getElementById('cc-mv-ra'),
          state: document.getElementById('cc-state-ra'),
          bar: document.getElementById('cc-bar-ra')
        },
        la: {
          card: document.querySelector('.chamber-card[data-chamber="la"]'),
          mv: document.getElementById('cc-mv-la'),
          state: document.getElementById('cc-state-la'),
          bar: document.getElementById('cc-bar-la')
        },
        rv: {
          card: document.querySelector('.chamber-card[data-chamber="rv"]'),
          mv: document.getElementById('cc-mv-rv'),
          state: document.getElementById('cc-state-rv'),
          bar: document.getElementById('cc-bar-rv')
        },
        lv: {
          card: document.querySelector('.chamber-card[data-chamber="lv"]'),
          mv: document.getElementById('cc-mv-lv'),
          state: document.getElementById('cc-state-lv'),
          bar: document.getElementById('cc-bar-lv')
        }
      },

      insightBadge: document.getElementById('insight-badge'),
      insightTitle: document.getElementById('insight-title'),
      insightRange: document.getElementById('insight-range'),
      insightElectrical: document.getElementById('insight-electrical'),
      insightMechanical: document.getElementById('insight-mechanical'),

      ecgCanvas: document.getElementById('ecg-canvas'),
      ecgTimeNow: document.getElementById('ecg-time-now'),
      ecgTimeTotal: document.getElementById('ecg-time-total'),
      ecgMvNow: document.getElementById('ecg-mv-now'),
      ecgWavePill: document.getElementById('ecg-wave-pill'),

      apHeaders: document.getElementById('ap-headers'),
      apCanvas: document.getElementById('ap-canvas'),

      btnPlay: document.getElementById('btn-play'),
      iconPlay: document.getElementById('icon-play'),
      iconPause: document.getElementById('icon-pause'),
      btnPlayLabel: document.getElementById('btn-play-label'),
      btnStepBack: document.getElementById('btn-step-back'),
      btnStepFwd: document.getElementById('btn-step-fwd'),
      btnReset: document.getElementById('btn-reset'),
      speedBtns: Array.from(document.querySelectorAll('.speed-btn')),
      speedCurrentLabel: document.getElementById('speed-current-label'),
      themeBtns: Array.from(document.querySelectorAll('.theme-btn')),
      popoverPairs: [
        {
          btn: document.getElementById('btn-speed-popover'),
          panel: document.getElementById('popover-speed')
        },
        {
          btn: document.getElementById('btn-more-popover'),
          panel: document.getElementById('popover-more')
        },
        {
          btn: document.getElementById('btn-legal-popover'),
          panel: document.getElementById('popover-legal')
        }
      ],
      waveJumpBar: document.getElementById('wave-jump-bar')
    };

    // =========================================================================
    // 3. INITIALIZE VISUAL COMPONENTS
    // =========================================================================
    let heartView = null;
    let ecgScrubber = null;
    let apPanel = null;

    function handleScrubStart(t) {
      state.wasPlayingBeforeScrub = state.isPlaying;
      if (state.isPlaying) {
        setPlaying(false);
      }
      setTime(t);
    }

    function handleScrub(t) {
      setTime(t);
    }

    function handleScrubEnd() {
      if (state.wasPlayingBeforeScrub) {
        setPlaying(true);
      }
    }

    function positionTooltip(clientX, clientY) {
      if (!dom.heartStage || dom.heartTooltip.hidden) return;
      const stageRect = dom.heartStage.getBoundingClientRect();
      const tipW = dom.heartTooltip.offsetWidth || 220;
      const tipH = dom.heartTooltip.offsetHeight || 72;

      let left = clientX - stageRect.left + 14;
      let top = clientY - stageRect.top - tipH - 10;

      if (left + tipW > stageRect.width - 8) {
        left = clientX - stageRect.left - tipW - 14;
      }
      if (left < 8) left = 8;
      if (top < 8) top = clientY - stageRect.top + 16;

      dom.heartTooltip.style.left = `${Math.round(left)}px`;
      dom.heartTooltip.style.top = `${Math.round(top)}px`;
    }

    function updateTooltipVoltage(heartState) {
      if (!state.hoveredStructureId || !state.cycle || dom.heartTooltip.hidden) return;
      const meta = CardioSim.STRUCTURE_META[state.hoveredStructureId];
      if (!meta) {
        dom.tooltipMv.textContent = '';
        return;
      }
      // Prefer exact independent chamber voltage & state when hovering RA/LA/RV/LV/Septum
      if (meta.chamberKey && heartState && heartState.chambers[meta.chamberKey]) {
        const ch = heartState.chambers[meta.chamberKey];
        const sign = ch.mv > 0.5 ? '+' : '';
        const statusText = ch.status ? ch.status.text : `${ch.phase}期`;
        dom.tooltipMv.textContent = `${sign}${Math.round(ch.mv)} mV · ${statusText}`;
        return;
      }
      // Show instantaneous hemodynamic blood flow volume when hovering great vessels
      if (meta.flowKey && heartView && heartView.lastFlows) {
        const q = heartView.lastFlows[meta.flowKey] || 0;
        const pct = Math.round(q * 100);
        const tag =
          q < 0.05
            ? '瓣膜闭合/停流'
            : q >= 0.85
            ? '高流泵血 ≫'
            : q >= 0.55
            ? '中速血流 ▸'
            : '缓流回流 ▸';
        dom.tooltipMv.textContent = `${tag} ${pct}%`;
        return;
      }
      if (!meta.channelId) {
        dom.tooltipMv.textContent = '';
        return;
      }
      const ap = state.cycle.sampleAP(meta.channelId, state.currentTime);
      const sign = ap.mv > 0.5 ? '+' : '';
      dom.tooltipMv.textContent = `${sign}${Math.round(ap.mv)} mV · ${ap.phaseLabel.split(' ')[0]}`;
    }

    function jumpToChamber(chamberKey) {
      if (!state.cycle) return;
      const ms = state.cycle.milestones;
      const pSpan = ms.pEnd - ms.pStart;
      const qSpan = ms.qrsEnd - ms.qrsStart;
      const targets = {
        ra: ms.pStart + pSpan * 0.25,
        la: ms.pStart + pSpan * 0.58,
        rv: ms.qrsStart + qSpan * 0.52,
        lv: ms.qrsStart + qSpan * 0.44,
        septum: ms.qrsStart + qSpan * 0.18
      };
      if (targets[chamberKey] !== undefined) {
        setTime(targets[chamberKey]);
      }
    }

    heartView = new CardioSim.HeartView(dom.heartContainer, {
      onHoverStructure(structId, meta, evt) {
        state.hoveredStructureId = structId;
        if (!structId || !meta) {
          dom.heartTooltip.hidden = true;
          apPanel.setHoveredChannel(null);
          heartView.setHoveredChannel(null);
          heartView.setHoveredChamber(null);
          renderCurrentFrame();
          return;
        }
        dom.tooltipTitle.textContent = meta.name;
        dom.tooltipDesc.textContent = meta.desc;
        dom.heartTooltip.hidden = false;
        if (evt) positionTooltip(evt.clientX, evt.clientY);

        heartView.setHoveredChamber(meta.chamberKey || null);
        if (meta.channelId) {
          apPanel.setHoveredChannel(meta.channelId);
          heartView.setHoveredChannel(meta.chamberKey ? null : meta.channelId);
        } else {
          apPanel.setHoveredChannel(null);
          heartView.setHoveredChannel(null);
        }
        renderCurrentFrame();
      },
      onMoveStructure(structId, meta, evt) {
        if (evt) positionTooltip(evt.clientX, evt.clientY);
      },
      onSelectStructure(structId, meta) {
        if (!state.cycle || !meta) return;
        if (meta.chamberKey) {
          jumpToChamber(meta.chamberKey);
          return;
        }
        if (!meta.channelId) return;
        const ms = state.cycle.milestones;
        const map = {
          sa: ms.saOnset + 18,
          atrium: ms.pStart + (ms.pEnd - ms.pStart) * 0.45,
          av: ms.pEnd + (ms.qrsStart - ms.pEnd) * 0.45,
          his: ms.qrsStart - 10,
          purkinje: ms.qrsStart + 16,
          ventricle: ms.qrsStart + (ms.qrsEnd - ms.qrsStart) * 0.48
        };
        if (map[meta.channelId] !== undefined) {
          setTime(map[meta.channelId]);
        }
      }
    });

    ecgScrubber = new CardioSim.ECGScrubber(dom.ecgCanvas, {
      onScrubStart: handleScrubStart,
      onScrub: handleScrub,
      onScrubEnd: handleScrubEnd,
      onHoverTime(t) {
        apPanel.setExternalHoverTime(t);
      }
    });

    apPanel = new CardioSim.APPanel(dom.apHeaders, dom.apCanvas, {
      onScrubStart: handleScrubStart,
      onScrub: handleScrub,
      onScrubEnd: handleScrubEnd,
      onHoverTime(t) {
        ecgScrubber.setExternalHoverTime(t);
      },
      onHoverChannel(ch) {
        state.hoveredChannel = ch;
        heartView.setHoveredChannel(ch ? ch.id : null);
        updateInsightCard();
        renderCurrentFrame();
      },
      onSelectChannel(ch) {
        if (!ch || !state.cycle) return;
        const ms = state.cycle.milestones;
        const map = {
          sa: ms.saOnset + 18,
          atrium: ms.pStart + (ms.pEnd - ms.pStart) * 0.45,
          av: ms.pEnd + (ms.qrsStart - ms.pEnd) * 0.45,
          his: ms.qrsStart - 10,
          purkinje: ms.qrsStart + 16,
          ventricle: ms.qrsStart + (ms.qrsEnd - ms.qrsStart) * 0.48
        };
        if (map[ch.id] !== undefined) {
          setTime(map[ch.id]);
        }
      }
    });

    // =========================================================================
    // 4. RHYTHM & CYCLE MANAGEMENT
    // =========================================================================
    function populateRhythmSelect() {
      const list = CardioSim.RhythmRegistry.getAll();
      dom.rhythmSelect.innerHTML = '';

      const groupMap = new Map();
      list.forEach((r) => {
        const gName = r.group || '其他心律';
        if (!groupMap.has(gName)) {
          const optgroup = document.createElement('optgroup');
          optgroup.label = gName;
          groupMap.set(gName, optgroup);
          dom.rhythmSelect.appendChild(optgroup);
        }
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = r.id === 'normal-sinus' ? `${r.name}（NSR）` : r.name;
        groupMap.get(gName).appendChild(opt);
      });

      dom.rhythmSelect.value = state.rhythm.id;
    }

    function setIntervalChip(valEl, rawVal) {
      if (!valEl) return;
      const chip = valEl.parentElement;
      const isNum = typeof rawVal === 'number' && !Number.isNaN(rawVal);
      valEl.textContent = isNum ? String(rawVal) : String(rawVal);
      // Cleanly show 'ms' suffix only for numeric millisecond values
      if (chip) {
        const unitNode = chip.lastChild;
        if (unitNode && unitNode.nodeType === 3) {
          unitNode.textContent = isNum ? 'ms' : '';
        }
      }
    }

    function applyRhythm(rhythmDef) {
      state.rhythm = rhythmDef;
      document.title = `心电传导与动作电位交互图谱 · ${rhythmDef.name}`;
      dom.rhythmSelect.title = `${rhythmDef.name} · ${rhythmDef.englishName}`;
      dom.rhythmBadge.textContent = rhythmDef.badge || '正常心律';
      const cat = rhythmDef.category || 'normal';
      dom.rhythmBadge.className = `rhythm-badge is-${cat}`;

      if (rhythmDef.hrRange) {
        dom.hrSlider.disabled = false;
        dom.hrSlider.min = String(rhythmDef.hrRange.min);
        dom.hrSlider.max = String(rhythmDef.hrRange.max);
        state.hr = M.clamp(rhythmDef.defaultHR || 75, rhythmDef.hrRange.min, rhythmDef.hrRange.max);
        dom.hrSlider.value = String(state.hr);
      } else {
        dom.hrSlider.disabled = true;
        state.hr = 0;
      }

      rebuildCycle(true);
    }

    function rebuildCycle(resetTime) {
      const prevFrac = state.cycle ? state.currentTime / state.cycle.durationMs : 0;
      state.cycle = state.rhythm.computeCycle(state.hr);

      dom.hrDisplay.textContent = state.cycle.hrLabel || String(state.cycle.hr);
      setIntervalChip(dom.valRR, state.cycle.intervals.rr);
      setIntervalChip(dom.valPR, state.cycle.intervals.pr);
      setIntervalChip(dom.valQRS, state.cycle.intervals.qrs);
      setIntervalChip(dom.valQT, state.cycle.intervals.qt);
      setIntervalChip(dom.valQTc, state.cycle.intervals.qtc);
      dom.ecgTimeTotal.textContent = String(Math.round(state.cycle.durationMs));

      const startAnchor =
        state.cycle.milestones && state.cycle.milestones.pStart > 0
          ? state.cycle.milestones.pStart * 0.45
          : 20;
      state.currentTime = resetTime ? startAnchor : prevFrac * state.cycle.durationMs;
      state.lastSegId = null;

      buildWaveJumpButtons();
      ecgScrubber.setCycle(state.cycle);
      apPanel.setCycle(state.cycle);
      renderCurrentFrame();
    }

    function mapThemeColor(col) {
      return CardioSim.Theme ? CardioSim.Theme.mapColor(col) : col;
    }

    function buildWaveJumpButtons() {
      dom.waveJumpBar.innerHTML = '';
      state.cycle.jumpTargets.forEach((seg) => {
        const mapped = mapThemeColor(seg.color);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'wave-jump-btn';
        btn.dataset.segId = seg.id;
        btn.dataset.rawColor = seg.color;
        btn.style.setProperty('--seg-color', mapped);
        btn.innerHTML = `<i style="background:${mapped}"></i><span>${seg.label}</span>`;
        btn.addEventListener('click', () => {
          const span = seg.endMs - seg.startMs;
          // If playing, start near wave onset so user watches the whole wave unfold;
          // if paused, jump directly to its signature peak moment!
          const targetFrac = state.isPlaying
            ? 0.08
            : seg.id === 'qrs'
            ? 0.45
            : seg.id === 't'
            ? 0.56
            : 0.48;
          setTime(seg.startMs + span * targetFrac);
        });
        dom.waveJumpBar.appendChild(btn);
      });
    }

    function syncWaveJumpTheme() {
      const btns = dom.waveJumpBar.querySelectorAll('.wave-jump-btn');
      btns.forEach((btn) => {
        const raw = btn.dataset.rawColor;
        if (!raw) return;
        const mapped = mapThemeColor(raw);
        btn.style.setProperty('--seg-color', mapped);
        const dot = btn.querySelector('i');
        if (dot) dot.style.background = mapped;
      });
    }

    // =========================================================================
    // 5. RENDERING & UI SYNCHRONIZATION
    // =========================================================================
    function updateInsightCard() {
      if (!state.cycle) return;

      // If hovering a specific AP channel, temporarily show its detailed ionic mechanism
      if (state.hoveredChannel) {
        const ch = state.hoveredChannel;
        const col = mapThemeColor(ch.color);
        dom.insightBadge.textContent = ch.cellType.split('（')[0];
        dom.insightBadge.style.color = col;
        dom.insightBadge.style.borderColor = col;
        dom.insightBadge.style.background = '';
        dom.insightTitle.textContent = `${ch.name} (${ch.enName}) · 动作电位机制`;
        dom.insightRange.textContent = ch.ecgLink;
        dom.insightElectrical.textContent = ch.ionMechanism;
        dom.insightMechanical.textContent = `静息/最大舒张电位约 ${ch.restMv} mV，动作电位峰值约 +${ch.peakMv} mV。点击该通道可跳转至对应除极时刻。`;
        return;
      }

      const seg = state.cycle.getSegmentAt(state.currentTime);
      if (!seg) return;

      const segCol = mapThemeColor(seg.color);
      dom.insightBadge.textContent = seg.shortLabel;
      dom.insightBadge.style.color = segCol;
      dom.insightBadge.style.borderColor = segCol;
      dom.insightBadge.style.background = '';
      dom.insightTitle.textContent = seg.title;
      dom.insightRange.textContent = `${Math.round(seg.startMs)} – ${Math.round(seg.endMs)} ms`;
      dom.insightElectrical.textContent = `电生理：${seg.electrical}`;
      dom.insightMechanical.textContent = `机械耦联：${seg.mechanical}`;
    }

    function renderCurrentFrame() {
      if (!state.cycle) return;
      const t = state.currentTime;

      const ecgSample = state.cycle.sampleECG(t);
      const heartState = state.cycle.sampleHeartState(t);
      const seg = state.cycle.getSegmentAt(t);

      // Update live ECG numeric telemetry
      dom.ecgTimeNow.textContent = String(Math.round(t));
      const sign = ecgSample.mv >= 0.005 ? '+' : '';
      dom.ecgMvNow.textContent = `${sign}${ecgSample.mv.toFixed(2)} mV`;

      if (seg) {
        const segCol = mapThemeColor(seg.color);
        dom.ecgWavePill.textContent = seg.shortLabel;
        dom.ecgWavePill.style.color = segCol;
        dom.ecgWavePill.style.borderColor = segCol;
      }

      // Highlight active segment jump pill
      if (seg && seg.id !== state.lastSegId) {
        state.lastSegId = seg.id;
        const jumpBtns = dom.waveJumpBar.querySelectorAll('.wave-jump-btn');
        jumpBtns.forEach((btn) => {
          btn.classList.toggle('is-active', btn.dataset.segId === seg.groupId);
        });
        if (!state.hoveredChannel) {
          updateInsightCard();
        }
      }

      // Update 4-chamber independent live status cards (RA, LA, RV, LV)
      ['ra', 'la', 'rv', 'lv'].forEach((key) => {
        const refs = dom.chamberCards[key];
        const ch = heartState.chambers[key];
        if (!refs || !refs.card || !ch) return;

        const mvSign = ch.mv > 0.5 ? '+' : '';
        refs.mv.textContent = `${mvSign}${Math.round(ch.mv)}mV`;
        const st = ch.status || { text: '静息舒张', kind: 'rest' };
        refs.state.textContent = st.text;
        refs.card.dataset.kind = st.kind;

        // Bar width reflects contraction when squeezing, filling when swelling, or depol intensity
        const barPct =
          st.kind === 'systole'
            ? Math.round(ch.contraction * 100)
            : st.kind === 'fill'
            ? Math.round(ch.filling * 85)
            : Math.round(ch.intensity * 100);
        refs.bar.style.width = `${M.clamp(barPct, 0, 100)}%`;
      });

      // Render all 3 synchronized visual engines
      ecgScrubber.render(t);
      apPanel.render(t);
      heartView.render(heartState, t, state.cycle.durationMs);
      updateTooltipVoltage(heartState);
    }

    function setTime(tMs) {
      if (!state.cycle) return;
      state.currentTime = M.wrapTime(tMs, state.cycle.durationMs);
      renderCurrentFrame();
    }

    function setPlaying(playing) {
      state.isPlaying = Boolean(playing);
      dom.iconPlay.style.display = state.isPlaying ? 'none' : '';
      dom.iconPause.style.display = state.isPlaying ? '' : 'none';
      dom.btnPlayLabel.textContent = state.isPlaying ? '暂停' : '播放';
    }

    function setViewMode(mode) {
      state.viewMode = mode === 'anterior' ? 'anterior' : 'longitudinal';
      const isLong = state.viewMode === 'longitudinal';

      dom.btnViewLong.classList.toggle('is-active', isLong);
      dom.btnViewLong.setAttribute('aria-selected', String(isLong));
      dom.btnViewAnt.classList.toggle('is-active', !isLong);
      dom.btnViewAnt.setAttribute('aria-selected', String(!isLong));

      // Update conduction toggle label & per-view remembered state
      const condOn = isLong ? state.conductionLong : state.conductionAnt;
      dom.toggleConductionLabel.textContent = isLong ? '传导系统' : '透视传导';
      dom.toggleConduction.classList.toggle('is-on', condOn);
      dom.toggleConduction.setAttribute('aria-pressed', String(condOn));

      heartView.setViewMode(state.viewMode);
      heartView.setShowConduction(condOn);
      updateDrawerCount();
      renderCurrentFrame();
    }

    function updateDrawerCount() {
      if (!dom.drawerActiveCount) return;
      const condOn = state.viewMode === 'longitudinal' ? state.conductionLong : state.conductionAnt;
      const active =
        (state.showHighlights ? 1 : 0) +
        (condOn ? 1 : 0) +
        (state.showLabels ? 1 : 0) +
        (state.showBeat ? 1 : 0) +
        (state.showFlows ? 1 : 0) +
        (state.showBands ? 1 : 0);
      dom.drawerActiveCount.textContent = `${active}/6`;
    }

    function closeAllPopovers(exceptPanel) {
      dom.popoverPairs.forEach((pair) => {
        if (!pair.btn || !pair.panel) return;
        if (pair.panel === exceptPanel) return;
        pair.panel.hidden = true;
        pair.btn.setAttribute('aria-expanded', 'false');
      });
    }

    function syncThemeButtons() {
      if (!CardioSim.Theme) return;
      const mode = CardioSim.Theme.getMode();
      dom.themeBtns.forEach((btn) => {
        const isActive = btn.dataset.themePick === mode;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-checked', String(isActive));
      });
    }

    function toggleHighlights() {
      state.showHighlights = !state.showHighlights;
      dom.toggleHighlight.classList.toggle('is-on', state.showHighlights);
      dom.toggleHighlight.setAttribute('aria-pressed', String(state.showHighlights));
      heartView.setShowHighlights(state.showHighlights);
      updateDrawerCount();
      renderCurrentFrame();
    }

    // =========================================================================
    // 6. WIRE UP UI CONTROLS & KEYBOARD SHORTCUTS
    // =========================================================================
    // 3-Way Theme Switcher (System / Light / Dark)
    dom.themeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const pick = btn.dataset.themePick;
        if (CardioSim.Theme && pick) {
          CardioSim.Theme.setMode(pick);
        }
      });
    });

    if (CardioSim.Theme) {
      CardioSim.Theme.onChange(() => {
        syncThemeButtons();
        syncWaveJumpTheme();
        apPanel.syncTheme();
        updateInsightCard();
        renderCurrentFrame();
      });
    }

    // Unified Collapsible Popovers (Intervals / Speed / Fine-Tune & Shortcuts)
    dom.popoverPairs.forEach((pair) => {
      if (!pair.btn || !pair.panel) return;
      pair.btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = pair.panel.hidden;
        closeAllPopovers(willOpen ? pair.panel : null);
        pair.panel.hidden = !willOpen;
        pair.btn.setAttribute('aria-expanded', String(willOpen));
      });
    });

    document.addEventListener('click', (e) => {
      const insidePopover = e.target && e.target.closest && e.target.closest('[data-popover-root]');
      if (!insidePopover) {
        closeAllPopovers(null);
      }
    });

    if (dom.btnToggleDrawer && dom.layerDrawer) {
      dom.btnToggleDrawer.addEventListener('click', () => {
        const isOpen = dom.layerDrawer.classList.toggle('is-open');
        dom.btnToggleDrawer.setAttribute('aria-expanded', String(isOpen));
        dom.layerDrawer.setAttribute('aria-hidden', String(!isOpen));
      });
    }

    dom.rhythmSelect.addEventListener('change', (e) => {
      const r = CardioSim.RhythmRegistry.get(e.target.value);
      if (r) applyRhythm(r);
    });

    dom.hrSlider.addEventListener('input', (e) => {
      state.hr = Number(e.target.value);
      rebuildCycle(false);
    });

    dom.btnViewLong.addEventListener('click', () => setViewMode('longitudinal'));
    dom.btnViewAnt.addEventListener('click', () => setViewMode('anterior'));

    dom.toggleHighlight.addEventListener('click', toggleHighlights);

    // 4-Chamber independent status card interactions (hover isolates that single chamber, click jumps to it!)
    ['ra', 'la', 'rv', 'lv'].forEach((key) => {
      const refs = dom.chamberCards[key];
      if (!refs || !refs.card) return;
      const chId = key === 'ra' || key === 'la' ? 'atrium' : 'ventricle';
      refs.card.addEventListener('mouseenter', () => {
        heartView.setHoveredChamber(key);
        apPanel.setHoveredChannel(chId);
        renderCurrentFrame();
      });
      refs.card.addEventListener('mouseleave', () => {
        heartView.setHoveredChamber(null);
        apPanel.setHoveredChannel(null);
        renderCurrentFrame();
      });
      refs.card.addEventListener('click', () => {
        jumpToChamber(key);
      });
    });

    dom.toggleConduction.addEventListener('click', () => {
      const isLong = state.viewMode === 'longitudinal';
      const next = isLong ? !state.conductionLong : !state.conductionAnt;
      if (isLong) state.conductionLong = next;
      else state.conductionAnt = next;

      dom.toggleConduction.classList.toggle('is-on', next);
      dom.toggleConduction.setAttribute('aria-pressed', String(next));
      heartView.setShowConduction(next);
      updateDrawerCount();
      renderCurrentFrame();
    });

    dom.toggleLabels.addEventListener('click', () => {
      state.showLabels = !state.showLabels;
      dom.toggleLabels.classList.toggle('is-on', state.showLabels);
      dom.toggleLabels.setAttribute('aria-pressed', String(state.showLabels));
      heartView.setShowLabels(state.showLabels);
      updateDrawerCount();
    });

    function toggleFlows() {
      state.showFlows = !state.showFlows;
      dom.toggleFlows.classList.toggle('is-on', state.showFlows);
      dom.toggleFlows.setAttribute('aria-pressed', String(state.showFlows));
      heartView.setShowFlows(state.showFlows);
      updateDrawerCount();
      renderCurrentFrame();
    }

    dom.toggleBeat.addEventListener('click', () => {
      state.showBeat = !state.showBeat;
      dom.toggleBeat.classList.toggle('is-on', state.showBeat);
      dom.toggleBeat.setAttribute('aria-pressed', String(state.showBeat));
      heartView.setShowBeat(state.showBeat);
      updateDrawerCount();
      renderCurrentFrame();
    });

    dom.toggleFlows.addEventListener('click', toggleFlows);

    dom.toggleBands.addEventListener('click', () => {
      state.showBands = !state.showBands;
      dom.toggleBands.classList.toggle('is-on', state.showBands);
      dom.toggleBands.setAttribute('aria-pressed', String(state.showBands));
      ecgScrubber.setShowBands(state.showBands);
      apPanel.setShowBands(state.showBands);
      updateDrawerCount();
    });

    dom.btnPlay.addEventListener('click', () => setPlaying(!state.isPlaying));

    dom.btnStepBack.addEventListener('click', () => {
      setPlaying(false);
      setTime(state.currentTime - 5);
    });

    dom.btnStepFwd.addEventListener('click', () => {
      setPlaying(false);
      setTime(state.currentTime + 5);
    });

    dom.btnReset.addEventListener('click', () => {
      setTime(0);
    });

    dom.speedBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.speed = Number(btn.dataset.speed) || 0.25;
        dom.speedBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        if (dom.speedCurrentLabel) {
          dom.speedCurrentLabel.textContent = `${state.speed === 1 ? '1.0' : state.speed}x`;
        }
        closeAllPopovers(null);
      });
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeAllPopovers(null);
        return;
      }
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying(!state.isPlaying);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        setTime(state.currentTime - (e.shiftKey ? 20 : 5));
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        setTime(state.currentTime + (e.shiftKey ? 20 : 5));
      } else if (e.key === 'v' || e.key === 'V') {
        setViewMode(state.viewMode === 'longitudinal' ? 'anterior' : 'longitudinal');
      } else if (e.key === 'h' || e.key === 'H') {
        toggleHighlights();
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFlows();
      }
    });

    // Keep canvases crisp on resize
    const handleResize = () => {
      ecgScrubber.resize();
      apPanel.resize();
    };
    window.addEventListener('resize', handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(handleResize);
      ro.observe(dom.ecgCanvas.parentElement);
      ro.observe(dom.apCanvas.parentElement);
    }

    // =========================================================================
    // 7. ANIMATION LOOP (60 FPS)
    // =========================================================================
    let lastTimestamp = null;

    function tick(now) {
      if (lastTimestamp === null) lastTimestamp = now;
      const deltaMs = Math.min(60, now - lastTimestamp); // clamp tab-switch spikes
      lastTimestamp = now;

      if (state.isPlaying && state.cycle) {
        state.currentTime = M.wrapTime(
          state.currentTime + deltaMs * state.speed,
          state.cycle.durationMs
        );
        renderCurrentFrame();
      }

      requestAnimationFrame(tick);
    }

    // =========================================================================
    // 8. BOOTSTRAP
    // =========================================================================
    syncThemeButtons();
    populateRhythmSelect();
    applyRhythm(state.rhythm);
    setViewMode('longitudinal');
    setPlaying(true);
    requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
