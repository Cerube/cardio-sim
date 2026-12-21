/**
 * CardioSim - Interactive ECG Progress Bar Component (Lead II)
 *
 * Renders an authentic calibrated medical Lead II ECG (40 ms / 200 ms time grid,
 * 0.1 mV / 0.5 mV voltage grid) that acts directly as a smooth draggable progress bar.
 * Synchronizes 1:1 horizontally with the stacked Action Potential panel below it.
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});
  const M = CardioSim.Math;

  const PLOT_PAD_LEFT = 14;
  const PLOT_PAD_RIGHT = 18;

  class ECGScrubber {
    constructor(canvasEl, options) {
      this.canvas = canvasEl;
      this.ctx = canvasEl.getContext('2d');
      this.options = options || {};
      this.cycle = null;
      this.currentTime = 0;
      this.hoverTime = null;
      this.isDragging = false;
      this.showBands = true;

      this.width = 600;
      this.height = 148;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

      // Default calibrated Lead II voltage range; auto-expands cleanly for deep negative ectopic QRS / VF troughs
      this.vMin = -0.58;
      this.vMax = 1.56;
      this.topBandH = 22;
      this.bottomAxisH = 22;

      this._bindPointerEvents();
      this.resize();
    }

    setCycle(cycleModel) {
      this.cycle = cycleModel;
      // Pre-sample high-resolution ECG waveform points for crisp 60fps rendering
      this._precomputeSamples();
      this.render(this.currentTime);
    }

    setShowBands(show) {
      this.showBands = Boolean(show);
      this.render(this.currentTime);
    }

    _precomputeSamples() {
      if (!this.cycle) return;
      const dur = this.cycle.durationMs;
      const steps = Math.min(1400, Math.max(640, Math.round(dur * 0.65)));
      const pts = new Array(steps + 1);
      let minMv = 0;
      let maxMv = 1.0;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * dur;
        const mv = this.cycle.sampleECG(t).mv;
        if (mv < minMv) minMv = mv;
        if (mv > maxMv) maxMv = mv;
        pts[i] = { t, mv };
      }
      // Keep standard Lead II range for normal positive strips; expand smoothly for deep negative PVC/VT/VF waveforms
      this.vMin = minMv < -0.52 ? Math.max(-1.65, Math.floor((minMv - 0.14) * 10) / 10) : -0.58;
      this.vMax = maxMv > 1.44 ? Math.min(2.1, Math.ceil((maxMv + 0.14) * 10) / 10) : 1.56;
      this._samples = pts;
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.width = Math.max(240, Math.floor(rect.width));
      this.height = Math.max(132, Math.floor(rect.height || 152));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;

      if (this.cycle) {
        this.render(this.currentTime);
      }
    }

    timeToX(tMs) {
      if (!this.cycle) return PLOT_PAD_LEFT;
      const plotW = this.width - PLOT_PAD_LEFT - PLOT_PAD_RIGHT;
      const frac = M.clamp(tMs / this.cycle.durationMs, 0, 1);
      return PLOT_PAD_LEFT + frac * plotW;
    }

    xToTime(clientX) {
      if (!this.cycle) return 0;
      const rect = this.canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const plotW = this.width - PLOT_PAD_LEFT - PLOT_PAD_RIGHT;
      const frac = M.clamp((x - PLOT_PAD_LEFT) / Math.max(1, plotW), 0, 1);
      return frac * this.cycle.durationMs;
    }

    mvToY(mv) {
      const plotTop = this.topBandH + 6;
      const plotBottom = this.height - this.bottomAxisH - 6;
      const frac = (mv - this.vMin) / (this.vMax - this.vMin);
      return plotBottom - frac * (plotBottom - plotTop);
    }

    _bindPointerEvents() {
      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        this.isDragging = true;
        this.canvas.setPointerCapture(e.pointerId);
        this.canvas.classList.add('is-dragging');
        const t = this.xToTime(e.clientX);
        if (this.options.onScrubStart) this.options.onScrubStart(t);
        if (this.options.onScrub) this.options.onScrub(t);
      });

      this.canvas.addEventListener('pointermove', (e) => {
        const t = this.xToTime(e.clientX);
        this.hoverTime = t;
        if (this.isDragging) {
          if (this.options.onScrub) this.options.onScrub(t);
        } else {
          if (this.options.onHoverTime) this.options.onHoverTime(t);
          this.render(this.currentTime);
        }
      });

      const endDrag = (e) => {
        if (!this.isDragging) return;
        this.isDragging = false;
        this.canvas.classList.remove('is-dragging');
        if (e && e.pointerId !== undefined && this.canvas.hasPointerCapture(e.pointerId)) {
          this.canvas.releasePointerCapture(e.pointerId);
        }
        if (this.options.onScrubEnd) this.options.onScrubEnd();
      };

      this.canvas.addEventListener('pointerup', endDrag);
      this.canvas.addEventListener('pointercancel', endDrag);

      this.canvas.addEventListener('pointerleave', () => {
        this.hoverTime = null;
        if (!this.isDragging) {
          if (this.options.onHoverTime) this.options.onHoverTime(null);
          this.render(this.currentTime);
        }
      });
    }

    setExternalHoverTime(t) {
      this.hoverTime = t;
      this.render(this.currentTime);
    }

    render(tMs) {
      this.currentTime = tMs;
      if (!this.cycle || !this._samples) return;

      const Theme = CardioSim.Theme;
      const pal = Theme ? Theme.getPalette() : null;
      const mapColor = (c) => (Theme ? Theme.mapColor(c) : c);

      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const dur = this.cycle.durationMs;
      const plotLeft = PLOT_PAD_LEFT;
      const plotRight = w - PLOT_PAD_RIGHT;
      const plotW = plotRight - plotLeft;
      const plotTop = this.topBandH;
      const plotBottom = h - this.bottomAxisH;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // 1. Background fill
      ctx.fillStyle = pal ? pal.canvasBg : '#09111d';
      ctx.fillRect(0, 0, w, h);

      // 2. Authentic Medical ECG Paper Grid (40ms minor / 200ms major; 0.1mV minor / 0.5mV major)
      ctx.save();
      ctx.beginPath();
      ctx.rect(plotLeft, plotTop, plotW, plotBottom - plotTop);
      ctx.clip();

      // Minor vertical lines (every 40 ms when readable, else skip to keep multi-beat strips clean)
      const pxPer40 = (40 / dur) * plotW;
      ctx.beginPath();
      if (pxPer40 >= 4.5) {
        for (let ms = 0; ms <= dur; ms += 40) {
          if (ms % 200 === 0) continue;
          const x = Math.round(this.timeToX(ms)) + 0.5;
          ctx.moveTo(x, plotTop);
          ctx.lineTo(x, plotBottom);
        }
      }
      // Minor horizontal lines (every 0.1 mV)
      const mvStartMinor = Math.ceil(this.vMin * 10) / 10;
      const mvEndMinor = Math.floor(this.vMax * 10) / 10;
      for (let mv = mvStartMinor; mv <= mvEndMinor + 0.001; mv += 0.1) {
        const rounded = Math.round(mv * 10) / 10;
        if (Math.abs(rounded % 0.5) < 0.01) continue;
        const y = Math.round(this.mvToY(rounded)) + 0.5;
        ctx.moveTo(plotLeft, y);
        ctx.lineTo(plotRight, y);
      }
      ctx.strokeStyle = pal ? pal.ecgGridMinor : 'rgba(45, 212, 191, 0.055)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Major vertical lines (every 200 ms)
      ctx.beginPath();
      for (let ms = 0; ms <= dur; ms += 200) {
        const x = Math.round(this.timeToX(ms)) + 0.5;
        ctx.moveTo(x, plotTop);
        ctx.lineTo(x, plotBottom);
      }
      // Major horizontal lines (every 0.5 mV)
      const mvStartMajor = Math.ceil(this.vMin * 2) / 2;
      const mvEndMajor = Math.floor(this.vMax * 2) / 2;
      for (let mv = mvStartMajor; mv <= mvEndMajor + 0.001; mv += 0.5) {
        const y = Math.round(this.mvToY(mv)) + 0.5;
        ctx.moveTo(plotLeft, y);
        ctx.lineTo(plotRight, y);
      }
      ctx.strokeStyle = pal ? pal.ecgGridMajor : 'rgba(45, 212, 191, 0.13)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // 0 mV isoelectric baseline emphasis
      const yZero = Math.round(this.mvToY(0)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(plotLeft, yZero);
      ctx.lineTo(plotRight, yZero);
      ctx.strokeStyle = pal ? pal.zeroLine : 'rgba(148, 163, 184, 0.28)';
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // 3. Translucent Segment Wave Region Bands (P, PR, QRS, ST, T, TP)
      const activeSeg = this.cycle.getSegmentAt(tMs);
      if (this.showBands) {
        this.cycle.segments.forEach((seg) => {
          if (seg.id === 'tp_pre') return;
          const segCol = mapColor(seg.color);
          const x1 = this.timeToX(seg.startMs);
          const x2 = this.timeToX(seg.endMs);
          const isActive = activeSeg && activeSeg.id === seg.id;
          ctx.fillStyle = segCol;
          ctx.globalAlpha = isActive
            ? (pal ? pal.segBandAlphaActive : 0.16)
            : (pal ? pal.segBandAlphaIdle : 0.055);
          ctx.fillRect(x1, plotTop, x2 - x1, plotBottom - plotTop);

          // Crisp vertical boundary line
          ctx.globalAlpha = pal ? pal.segBorderAlpha : 0.22;
          ctx.strokeStyle = segCol;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(Math.round(x1) + 0.5, plotTop);
          ctx.lineTo(Math.round(x1) + 0.5, plotBottom);
          ctx.stroke();
        });
        ctx.globalAlpha = 1;
      }

      // 4. Full ECG Waveform Trace (ahead-of-playhead dim trace)
      const samples = this._samples;
      ctx.beginPath();
      for (let i = 0; i < samples.length; i++) {
        const px = this.timeToX(samples[i].t);
        const py = this.mvToY(samples[i].mv);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = pal ? pal.ecgTraceDim : 'rgba(52, 211, 153, 0.36)';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      // 5. Elapsed Progress Region (vivid luminous ECG trace + subtle under-fill up to currentTime)
      const curX = this.timeToX(tMs);
      const curMv = this.cycle.sampleECG(tMs).mv;
      const curY = this.mvToY(curMv);

      // Subtle filled gradient area from baseline up to elapsed ECG curve
      ctx.save();
      ctx.beginPath();
      ctx.rect(plotLeft, plotTop, Math.max(0, curX - plotLeft), plotBottom - plotTop);
      ctx.clip();

      const fillGrad = ctx.createLinearGradient(0, plotTop, 0, plotBottom);
      fillGrad.addColorStop(0, pal ? pal.ecgFillTop : 'rgba(52, 211, 153, 0.28)');
      fillGrad.addColorStop(0.75, pal ? pal.ecgFillMid : 'rgba(16, 185, 129, 0.06)');
      fillGrad.addColorStop(1, pal ? pal.ecgFillBot : 'rgba(16, 185, 129, 0.0)');

      ctx.beginPath();
      ctx.moveTo(plotLeft, yZero);
      for (let i = 0; i < samples.length; i++) {
        const px = this.timeToX(samples[i].t);
        const py = this.mvToY(samples[i].mv);
        ctx.lineTo(px, py);
      }
      ctx.lineTo(plotRight, yZero);
      ctx.closePath();
      ctx.fillStyle = fillGrad;
      ctx.fill();

      // Vivid glowing elapsed ECG stroke
      ctx.beginPath();
      for (let i = 0; i < samples.length; i++) {
        const px = this.timeToX(samples[i].t);
        const py = this.mvToY(samples[i].mv);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.shadowColor = pal ? pal.ecgTraceShadow : 'rgba(52, 211, 153, 0.85)';
      ctx.shadowBlur = pal && pal.isLight ? 4 : 9;
      ctx.strokeStyle = pal ? pal.ecgTraceActive : '#34d399';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();

      ctx.restore(); // end plot clip

      // 6. Top Segment Header Bar (P波 | PR段 | QRS | ST段 | T波 | TP段)
      ctx.fillStyle = pal ? pal.headerBg : '#0d1726';
      ctx.fillRect(0, 0, w, this.topBandH);
      ctx.strokeStyle = pal ? pal.divider : 'rgba(148, 163, 184, 0.14)';
      ctx.beginPath();
      ctx.moveTo(0, this.topBandH - 0.5);
      ctx.lineTo(w, this.topBandH - 0.5);
      ctx.stroke();

      ctx.font = '600 11px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      this.cycle.segments.forEach((seg) => {
        if (seg.id === 'tp_pre') return;
        const segCol = mapColor(seg.color);
        const x1 = this.timeToX(seg.startMs);
        const x2 = this.timeToX(seg.endMs);
        const segW = x2 - x1;
        const isActive = activeSeg && activeSeg.id === seg.id;

        // Top colored indicator bar
        ctx.fillStyle = segCol;
        ctx.globalAlpha = isActive ? 0.96 : 0.36;
        ctx.fillRect(x1 + 1, 0, Math.max(0, segW - 2), isActive ? 3.5 : 2);

        // Segment label text (only render if it fits inside segment width cleanly)
        const textW = ctx.measureText(seg.shortLabel).width;
        if (segW >= textW + 6) {
          ctx.globalAlpha = isActive ? 1 : 0.82;
          ctx.fillStyle = isActive ? (pal ? pal.headerActiveText : '#f8fafc') : segCol;
          ctx.fillText(seg.shortLabel, (x1 + x2) / 2, this.topBandH / 2 + 1);
        }
      });
      ctx.globalAlpha = 1;

      // Subtle voltage scale labels on left edge inside plot
      ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = pal ? pal.scaleText : 'rgba(148, 163, 184, 0.58)';
      ctx.fillText('+1.0mV', plotLeft + 3, this.mvToY(1.0) - 3);
      ctx.fillText('0mV', plotLeft + 3, yZero - 3);
      if (this.vMin <= -1.0) {
        ctx.fillText('-1.0mV', plotLeft + 3, this.mvToY(-1.0) - 3);
      }
      ctx.textBaseline = 'middle';

      // Calibration badge top-right inside plot (always accurate across single- and multi-beat strips)
      ctx.textAlign = 'right';
      ctx.fillStyle = pal ? pal.calText : 'rgba(148, 163, 184, 0.52)';
      ctx.fillText('大格 200ms · 0.5mV', plotRight - 4, plotTop + 11);

      // 7. Hover Ghost Hairline (when hovering without dragging)
      if (this.hoverTime !== null && !this.isDragging) {
        const hx = this.timeToX(this.hoverTime);
        ctx.save();
        ctx.strokeStyle = pal ? pal.hoverLine : 'rgba(226, 232, 240, 0.35)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(hx, plotTop);
        ctx.lineTo(hx, plotBottom);
        ctx.stroke();
        ctx.restore();
      }

      // 8. Bottom Progress Track Rail & Millisecond Ticks
      ctx.fillStyle = pal ? pal.footerBg : '#0c1524';
      ctx.fillRect(0, plotBottom, w, this.bottomAxisH);
      ctx.strokeStyle = pal ? pal.divider : 'rgba(148, 163, 184, 0.14)';
      ctx.beginPath();
      ctx.moveTo(0, plotBottom + 0.5);
      ctx.lineTo(w, plotBottom + 0.5);
      ctx.stroke();

      // Progress rail track right at plotBottom
      const railY = plotBottom + 3;
      ctx.fillStyle = pal ? pal.railTrack : 'rgba(51, 65, 85, 0.7)';
      ctx.fillRect(plotLeft, railY - 1.5, plotW, 3);
      ctx.fillStyle = pal ? pal.railFill : '#34d399';
      ctx.fillRect(plotLeft, railY - 1.5, Math.max(0, curX - plotLeft), 3);

      // Time axis tick labels (adaptive interval so multi-beat strips stay uncluttered)
      const tickStep = dur <= 1250 ? 200 : dur <= 2450 ? 400 : 600;
      ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = pal ? pal.tickText : 'rgba(148, 163, 184, 0.72)';
      ctx.textBaseline = 'middle';
      for (let ms = 0; ms <= dur; ms += tickStep) {
        const tx = this.timeToX(ms);
        ctx.textAlign = ms === 0 ? 'left' : ms >= dur - tickStep * 0.2 ? 'right' : 'center';
        ctx.fillText(`${ms}ms`, tx, plotBottom + 14);
      }

      // 9. Active Playhead Vertical Scrubber Line + Luminous Curve Beacon + Tactile Thumb
      ctx.save();
      ctx.strokeStyle = pal ? pal.playhead : 'rgba(248, 250, 252, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(curX, this.topBandH);
      ctx.lineTo(curX, plotBottom + 3);
      ctx.stroke();

      // Glowing beacon riding precisely on ECG curve
      ctx.shadowColor = pal ? pal.ecgTraceShadow : '#34d399';
      ctx.shadowBlur = pal && pal.isLight ? 6 : 14;
      ctx.fillStyle = pal ? pal.beaconFill : '#ecfdf5';
      ctx.beginPath();
      ctx.arc(curX, curY, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal ? pal.beaconStroke : '#10b981';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Tactile progress-bar thumb pill on the bottom rail
      ctx.shadowBlur = pal && pal.isLight ? 4 : 8;
      ctx.fillStyle = pal ? pal.thumbFill : '#f8fafc';
      ctx.beginPath();
      ctx.arc(curX, railY, this.isDragging ? 6.5 : 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal ? pal.thumbStroke : '#34d399';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      ctx.restore(); // end DPR scale
    }
  }

  CardioSim.ECGScrubber = ECGScrubber;
  CardioSim.PLOT_PAD_LEFT = PLOT_PAD_LEFT;
  CardioSim.PLOT_PAD_RIGHT = PLOT_PAD_RIGHT;
})(window);
