/**
 * CardioSim - Aligned Multi-Channel Action Potential Panel
 *
 * Renders the 6 regional cardiac transmembrane Action Potentials vertically stacked
 * and pixel-aligned 1:1 horizontally with the ECG progress bar above it.
 * Supports direct time scrubbing, bidirectional heart hover-linking, phase badges,
 * live mV readouts, and dual Endocardium/Epicardium traces on the Ventricular track.
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});
  const M = CardioSim.Math;

  class APPanel {
    constructor(headersContainer, canvasEl, options) {
      this.headersContainer = headersContainer;
      this.canvas = canvasEl;
      this.ctx = canvasEl.getContext('2d');
      this.options = options || {};

      this.cycle = null;
      this.currentTime = 0;
      this.hoverTime = null;
      this.hoveredChannelId = null;
      this.isDragging = false;
      this.showBands = true;

      this.width = 600;
      this.height = 420;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

      this.headerEls = new Map();
      this._samplesByChannel = new Map();

      this._bindCanvasEvents();
      this.resize();
    }

    setCycle(cycleModel) {
      const prevChannelsKey = this.cycle
        ? `${this.cycle.rhythmId}:${this.cycle.channels.map((c) => c.id + c.name).join(',')}`
        : '';
      const nextChannelsKey = `${cycleModel.rhythmId}:${cycleModel.channels.map((c) => c.id + c.name).join(',')}`;

      this.cycle = cycleModel;
      if (prevChannelsKey !== nextChannelsKey) {
        this._buildHeaderRows();
      }
      this._precomputeSamples();
      this.resize();
      this.render(this.currentTime);
    }

    setShowBands(show) {
      this.showBands = Boolean(show);
      this.render(this.currentTime);
    }

    setExternalHoverTime(t) {
      this.hoverTime = t;
      this.render(this.currentTime);
    }

    setHoveredChannel(channelId) {
      if (this.hoveredChannelId === channelId) return;
      this.hoveredChannelId = channelId;
      this.headerEls.forEach((refs, id) => {
        refs.row.classList.toggle('is-hovered', id === channelId);
      });
      this.render(this.currentTime);
    }

    syncTheme() {
      if (!this.cycle) return;
      const Theme = CardioSim.Theme;
      const mapColor = (c) => (Theme ? Theme.mapColor(c) : c);
      this.cycle.channels.forEach((ch) => {
        const refs = this.headerEls.get(ch.id);
        if (!refs) return;
        const col = mapColor(ch.color);
        refs.row.style.setProperty('--ch-color', col);
        if (refs.dotEl) {
          refs.dotEl.style.background = col;
          refs.dotEl.style.boxShadow = Theme && Theme.getResolved() === 'light'
            ? `0 0 0 2px color-mix(in srgb, ${col} 18%, transparent)`
            : `0 0 8px ${col}`;
        }
      });
      this.render(this.currentTime);
    }

    _buildHeaderRows() {
      this.headersContainer.innerHTML = '';
      this.headerEls.clear();
      const Theme = CardioSim.Theme;
      const mapColor = (c) => (Theme ? Theme.mapColor(c) : c);

      this.cycle.channels.forEach((ch) => {
        const col = mapColor(ch.color);
        const row = document.createElement('div');
        row.className = 'ap-row-header';
        row.dataset.channelId = ch.id;
        row.style.setProperty('--ch-color', col);
        row.innerHTML = `
          <div class="ap-row-top">
            <span class="ap-color-dot" style="background:${col};"></span>
            <span class="ap-row-name">${ch.name}</span>
            <span class="ap-row-mv">-- mV</span>
          </div>
          <div class="ap-row-bottom">
            <span class="ap-row-phase">4期 静息期</span>
            <span class="ap-row-en">${ch.shortEn || ch.enName}</span>
          </div>
        `;

        row.addEventListener('mouseenter', () => {
          this.setHoveredChannel(ch.id);
          if (this.options.onHoverChannel) this.options.onHoverChannel(ch);
        });
        row.addEventListener('mouseleave', () => {
          this.setHoveredChannel(null);
          if (this.options.onHoverChannel) this.options.onHoverChannel(null);
        });
        row.addEventListener('click', () => {
          if (this.options.onSelectChannel) this.options.onSelectChannel(ch);
        });

        this.headersContainer.appendChild(row);
        this.headerEls.set(ch.id, {
          row,
          dotEl: row.querySelector('.ap-color-dot'),
          mvEl: row.querySelector('.ap-row-mv'),
          phaseEl: row.querySelector('.ap-row-phase')
        });
      });
      this.syncTheme();
    }

    _precomputeSamples() {
      this._samplesByChannel.clear();
      if (!this.cycle) return;
      const dur = this.cycle.durationMs;
      const steps = Math.min(1000, Math.max(420, Math.round(dur * 0.45)));

      this.cycle.channels.forEach((ch) => {
        const pts = new Array(steps + 1);
        for (let i = 0; i <= steps; i++) {
          const t = (i / steps) * dur;
          const s = this.cycle.sampleAP(ch.id, t);
          pts[i] = {
            t,
            mv: s.mv,
            secondaryMv: s.secondaryMv !== undefined ? s.secondaryMv : null
          };
        }
        this._samplesByChannel.set(ch.id, pts);
      });
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      this.width = Math.max(240, Math.floor(rect.width));
      this.height = Math.max(240, Math.floor(rect.height || 396));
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
      if (!this.cycle) return CardioSim.PLOT_PAD_LEFT;
      const padL = CardioSim.PLOT_PAD_LEFT;
      const padR = CardioSim.PLOT_PAD_RIGHT;
      const plotW = this.width - padL - padR;
      const frac = M.clamp(tMs / this.cycle.durationMs, 0, 1);
      return padL + frac * plotW;
    }

    xToTime(clientX) {
      if (!this.cycle) return 0;
      const rect = this.canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const padL = CardioSim.PLOT_PAD_LEFT;
      const padR = CardioSim.PLOT_PAD_RIGHT;
      const plotW = this.width - padL - padR;
      const frac = M.clamp((x - padL) / Math.max(1, plotW), 0, 1);
      return frac * this.cycle.durationMs;
    }

    yToChannel(clientY) {
      if (!this.cycle || !this.cycle.channels.length) return null;
      const rect = this.canvas.getBoundingClientRect();
      const y = clientY - rect.top;
      const rowH = this.height / this.cycle.channels.length;
      const idx = Math.floor(y / rowH);
      if (idx < 0 || idx >= this.cycle.channels.length) return null;
      return this.cycle.channels[idx];
    }

    _bindCanvasEvents() {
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
        const ch = this.yToChannel(e.clientY);
        const chId = ch ? ch.id : null;
        if (chId !== this.hoveredChannelId) {
          this.setHoveredChannel(chId);
          if (this.options.onHoverChannel) this.options.onHoverChannel(ch);
        }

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
        this.setHoveredChannel(null);
        if (this.options.onHoverChannel) this.options.onHoverChannel(null);
        if (!this.isDragging) {
          if (this.options.onHoverTime) this.options.onHoverTime(null);
          this.render(this.currentTime);
        }
      });
    }

    render(tMs) {
      this.currentTime = tMs;
      if (!this.cycle) return;

      const Theme = CardioSim.Theme;
      const pal = Theme ? Theme.getPalette() : null;
      const mapColor = (c) => (Theme ? Theme.mapColor(c) : c);

      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const padL = CardioSim.PLOT_PAD_LEFT;
      const padR = CardioSim.PLOT_PAD_RIGHT;
      const channels = this.cycle.channels;
      const count = channels.length;
      const rowH = h / count;
      const dur = this.cycle.durationMs;
      const curX = this.timeToX(tMs);
      const activeSeg = this.cycle.getSegmentAt(tMs);

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // 1. Background
      ctx.fillStyle = pal ? pal.canvasBg : '#09111d';
      ctx.fillRect(0, 0, w, h);

      // 2. Vertical ECG Segment Alignment Guides (continuous from ECG above!)
      if (this.showBands) {
        this.cycle.segments.forEach((seg) => {
          if (seg.id === 'tp_pre') return;
          const segCol = mapColor(seg.color);
          const x1 = this.timeToX(seg.startMs);
          const x2 = this.timeToX(seg.endMs);
          const isActive = activeSeg && activeSeg.id === seg.id;
          ctx.fillStyle = segCol;
          ctx.globalAlpha = isActive
            ? (pal ? pal.apBandAlphaActive : 0.085)
            : (pal ? pal.apBandAlphaIdle : 0.025);
          ctx.fillRect(x1, 0, x2 - x1, h);

          ctx.globalAlpha = pal ? pal.apBorderAlpha : 0.16;
          ctx.strokeStyle = segCol;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(Math.round(x1) + 0.5, 0);
          ctx.lineTo(Math.round(x1) + 0.5, h);
          ctx.stroke();
        });
        ctx.globalAlpha = 1;
      }

      // Subtle 200ms vertical grid ticks matching ECG major squares
      ctx.beginPath();
      for (let ms = 0; ms <= dur; ms += 200) {
        const x = Math.round(this.timeToX(ms)) + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      ctx.strokeStyle = pal ? pal.apGridMajor : 'rgba(148, 163, 184, 0.07)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // 3. Draw Each Action Potential Track
      channels.forEach((ch, idx) => {
        const chColor = mapColor(ch.color);
        const chSecColor = ch.secondaryColor ? mapColor(ch.secondaryColor) : null;
        const yTop = idx * rowH;
        const yBot = (idx + 1) * rowH;
        const padV = Math.max(7, rowH * 0.14);
        const innerTop = yTop + padV;
        const innerBot = yBot - padV;
        const vMin = ch.minScale;
        const vMax = ch.maxScale;

        const mvToRowY = (mv) => {
          const frac = (mv - vMin) / (vMax - vMin);
          return innerBot - frac * (innerBot - innerTop);
        };

        const isHovered = this.hoveredChannelId === ch.id;
        const sampleNow = this.cycle.sampleAP(ch.id, tMs);

        // Update Left Gutter Header DOM
        const refs = this.headerEls.get(ch.id);
        if (refs) {
          const sign = sampleNow.mv > 0.5 ? '+' : '';
          refs.mvEl.textContent = `${sign}${Math.round(sampleNow.mv)} mV`;
          refs.phaseEl.textContent = sampleNow.phaseLabel;
          const isExcited = sampleNow.phase !== '4';
          refs.row.classList.toggle('is-excited', isExcited);
        }

        // Row hover highlight tint
        if (isHovered) {
          ctx.fillStyle = pal ? pal.apRowHover : 'rgba(255, 255, 255, 0.045)';
          ctx.fillRect(0, yTop, w, rowH);
        }

        // Row divider line
        if (idx > 0) {
          ctx.strokeStyle = pal ? pal.apRowDivider : 'rgba(148, 163, 184, 0.13)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, Math.round(yTop) + 0.5);
          ctx.lineTo(w, Math.round(yTop) + 0.5);
          ctx.stroke();
        }

        // 0 mV dashed reference line
        const yZero = Math.round(mvToRowY(0)) + 0.5;
        ctx.save();
        ctx.strokeStyle = pal ? pal.apZeroLine : 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(padL, yZero);
        ctx.lineTo(w - padR, yZero);
        ctx.stroke();
        ctx.restore();

        // Compact voltage tick text on left edge of plot
        ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = pal ? pal.apTickText : 'rgba(148, 163, 184, 0.48)';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('0', padL + 2, yZero - 6);
        ctx.fillText(`${ch.restMv}`, padL + 2, mvToRowY(ch.restMv) - 5);

        const pts = this._samplesByChannel.get(ch.id);
        if (!pts) return;

        const yRest = mvToRowY(ch.restMv);

        // Optional secondary curve (Ventricular Epicardium dashed curve)
        if (chSecColor && pts[0].secondaryMv !== null) {
          ctx.save();
          ctx.beginPath();
          for (let i = 0; i < pts.length; i++) {
            const px = this.timeToX(pts[i].t);
            const py = mvToRowY(pts[i].secondaryMv);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = chSecColor;
          ctx.globalAlpha = isHovered ? 0.88 : 0.65;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.restore();

          // Dynamic inline legend in top-right corner of ventricular track
          const legendText =
            ch.cellType && ch.cellType.indexOf('实线') !== -1
              ? ch.cellType.replace('快反应工作心肌（', '').replace('）', '')
              : '— 心内膜   --- 心外膜(早复极→正向T波)';
          ctx.font = '500 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'right';
          ctx.fillStyle = pal ? pal.apLegendText : 'rgba(203, 213, 225, 0.72)';
          ctx.fillText(legendText, w - padR - 2, yTop + 10);
        }

        // Primary curve (dim full-cycle base)
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const px = this.timeToX(pts[i].t);
          const py = mvToRowY(pts[i].mv);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = chColor;
        ctx.globalAlpha = isHovered
          ? (pal ? pal.apCurveHoverAlpha : 0.55)
          : (pal ? pal.apCurveDimAlpha : 0.34);
        ctx.lineWidth = isHovered ? 2.2 : 1.75;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Elapsed portion (0 -> curX) vivid trace + subtle translucent fill
        ctx.save();
        ctx.beginPath();
        ctx.rect(padL, yTop, Math.max(0, curX - padL), rowH);
        ctx.clip();

        // Fill under depolarized curve
        ctx.beginPath();
        ctx.moveTo(padL, yRest);
        for (let i = 0; i < pts.length; i++) {
          ctx.lineTo(this.timeToX(pts[i].t), mvToRowY(pts[i].mv));
        }
        ctx.lineTo(w - padR, yRest);
        ctx.closePath();
        ctx.fillStyle = chColor;
        ctx.globalAlpha = isHovered
          ? (pal ? pal.apFillHoverAlpha : 0.22)
          : (pal ? pal.apFillAlpha : 0.12);
        ctx.fill();

        // Vivid glowing primary curve up to playhead
        ctx.globalAlpha = 1;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const px = this.timeToX(pts[i].t);
          const py = mvToRowY(pts[i].mv);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.shadowColor = chColor;
        ctx.shadowBlur = pal && pal.isLight ? (isHovered ? 4 : 2) : (isHovered ? 10 : 6);
        ctx.strokeStyle = chColor;
        ctx.lineWidth = isHovered ? 2.6 : 2.15;
        ctx.stroke();
        ctx.restore();

        // Current-time glowing dot riding on the AP curve
        const dotY = mvToRowY(sampleNow.mv);
        ctx.save();
        ctx.shadowColor = chColor;
        ctx.shadowBlur = pal && pal.isLight ? 4 : (sampleNow.phase !== '4' ? 12 : 5);
        ctx.fillStyle = sampleNow.phase !== '4' ? (pal ? pal.apDotCenterExcited : '#ffffff') : chColor;
        ctx.beginPath();
        ctx.arc(curX, dotY, sampleNow.phase !== '4' ? 4.4 : 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = chColor;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Secondary dot for Ventricular Epicardium
        if (chSecColor && sampleNow.secondaryMv !== undefined) {
          const dotY2 = mvToRowY(sampleNow.secondaryMv);
          ctx.shadowBlur = pal && pal.isLight ? 2 : 4;
          ctx.fillStyle = chSecColor;
          ctx.beginPath();
          ctx.arc(curX, dotY2, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });

      // 4. Hover Ghost Hairline (synced with ECG hover)
      if (this.hoverTime !== null && !this.isDragging) {
        const hx = this.timeToX(this.hoverTime);
        ctx.save();
        ctx.strokeStyle = pal ? pal.hoverLine : 'rgba(226, 232, 240, 0.32)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(hx, 0);
        ctx.lineTo(hx, h);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Continuous Vertical Playhead Cursor Line (perfectly joined to ECG scrubber above!)
      ctx.save();
      ctx.strokeStyle = pal ? pal.apPlayhead : 'rgba(248, 250, 252, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(curX, 0);
      ctx.lineTo(curX, h);
      ctx.stroke();
      ctx.restore();

      ctx.restore(); // end DPR scale
    }
  }

  CardioSim.APPanel = APPanel;
})(window);
