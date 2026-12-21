/**
 * CardioSim - Interactive Dual-View Anatomical Heart SVG Component
 * (Independent 4-Chamber Modular Animation Engine)
 *
 * Each of the 4 chambers (RA, LA, RV, LV) + Interventricular Septum is modeled
 * as an independent animated anatomical unit with:
 * - Its own anatomical anchor pivot (seamless contraction & filling without tearing)
 * - Its own directional electrical depolarization/repolarization wavefront gradient
 * - Independent mechanical systole squeeze, diastolic filling bulge, and optional fibrillation
 * - Independent valve leaflets & great-vessel systolic elastic pulse
 * - Full support for both 纵剖面 (Longitudinal Cross-Section) & 正面观 (Anterior View)
 * - Toggleable chamber active highlights ("房室活跃高光")
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});
  const M = CardioSim.Math;

  const STRUCTURE_META = {
    'sa-node': {
      name: '窦房结 (SA Node)',
      channelId: 'sa',
      desc: '心脏正常起搏点，位于右心房上部靠近上腔静脉入口处。'
    },
    internodal: {
      name: '结间束与房间束',
      channelId: 'atrium',
      desc: '将窦房结电冲动快速传导至房室结及左心房（Bachmann 束）。'
    },
    'av-node': {
      name: '房室结 (AV Node)',
      channelId: 'av',
      desc: '位于房间隔下部，传导缓慢产生生理性房室延搁（对应 PR段）。'
    },
    'his-bundle': {
      name: '希氏束 (Bundle of His)',
      channelId: 'his',
      desc: '正常情况下心房通向心室的唯一电传导通道，穿行纤维环进入室间隔。'
    },
    'right-bundle': {
      name: '右束支 (Right Bundle Branch)',
      channelId: 'his',
      desc: '沿室间隔右侧下行至右心室心尖，将电冲动导入右侧浦肯野纤维网。'
    },
    'left-bundle': {
      name: '左束支 (Left Bundle Branch)',
      channelId: 'his',
      desc: '沿室间隔左侧分出分支，率先激动室间隔中下部（形成 Q波）并传入左室。'
    },
    purkinje: {
      name: '浦肯野纤维网 (Purkinje Fibers)',
      channelId: 'purkinje',
      desc: '分布于心室心内膜下，传导速度最快（2~4 m/s），触发心室肌同步除极。'
    },
    ra: {
      name: '右心房 (Right Atrium)',
      channelId: 'atrium',
      chamberKey: 'ra',
      desc: '独立起搏下游首站：率先自窦房结向外除极并先于左房收缩，将静脉血泵入右室。'
    },
    la: {
      name: '左心房 (Left Atrium)',
      channelId: 'atrium',
      chamberKey: 'la',
      desc: '经房间束延后 ~25 ms 除极并独立收缩，将肺静脉回流的动脉血泵入左室。'
    },
    rv: {
      name: '右心室 (Right Ventricle)',
      channelId: 'ventricle',
      chamberKey: 'rv',
      desc: '先在右房收缩期被动充盈微胀，随后自心尖向肺动脉流出道独立除极与收缩排血。'
    },
    lv: {
      name: '左心室 (Left Ventricle)',
      channelId: 'ventricle',
      chamberKey: 'lv',
      desc: '心肌最厚、收缩力最强：先在左房收缩期充盈，随后自心尖向心底强力除极并收缩射血入主动脉。'
    },
    septum: {
      name: '室间隔 (Interventricular Septum)',
      channelId: 'ventricle',
      chamberKey: 'septum',
      desc: '分隔左右心室，内含希氏束与左右束支，在 QRS 起始率先由左向右除极（Q波）。'
    },
    svc: {
      name: '上腔静脉 (Superior Vena Cava)',
      channelId: null,
      flowKey: 'svc',
      desc: '汇集头颈与上肢静脉血注入右心房；右房收缩时回流减缓，心室收缩期抽吸回流增强。'
    },
    ivc: {
      name: '下腔静脉 (Inferior Vena Cava)',
      channelId: null,
      flowKey: 'ivc',
      desc: '汇集躯干与下肢静脉血注入右心房；随心房舒张与心室收缩抽吸稳定回流。'
    },
    'pulmonary-artery': {
      name: '肺动脉 (Pulmonary Artery)',
      channelId: null,
      flowKey: 'pa',
      desc: '起自右心室流出道：右室射血期肺动脉瓣开放，出现高流速蓝色双箭射血峰（低压肺循环，但每搏输出量与主动脉相等）；舒张期瓣膜关闭后射血暂停。'
    },
    'pulmonary-veins': {
      name: '肺静脉 (Pulmonary Veins)',
      channelId: null,
      flowKey: 'pv',
      desc: '将肺部氧合后的动脉血持续送回左心房；左房收缩瞬间回流放缓，心室收缩抽吸期加快。'
    },
    aorta: {
      name: '主动脉 (Aorta)',
      channelId: null,
      flowKey: 'aorta',
      desc: '起自左心室：左室强力射血期主动脉瓣开放，高压高速瞬时射血峰使主动脉弓及三大分支涌现最粗红色双箭（收缩期瞬时流速远高于持续回流的静脉，全周期总心输出量与肺循环相等）。'
    }
  };

  function buildHeartMarkup() {
    return `
    <svg id="heart-svg" class="heart-svg" viewBox="0 0 580 540" role="img" aria-label="心脏简化解剖与四腔室独立电机械动画模型">
      <defs>
        <!-- Great vessel gradients -->
        <linearGradient id="grad-vein" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#1b436d" />
          <stop offset="45%" stop-color="#3170ad" />
          <stop offset="100%" stop-color="#183b61" />
        </linearGradient>

        <linearGradient id="grad-pa" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#225285" />
          <stop offset="50%" stop-color="#3a82c4" />
          <stop offset="100%" stop-color="#1f4c7a" />
        </linearGradient>

        <linearGradient id="grad-aorta" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#8c1e2a" />
          <stop offset="48%" stop-color="#dc4856" />
          <stop offset="100%" stop-color="#9e2431" />
        </linearGradient>

        <linearGradient id="grad-pv" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#c93b49" />
          <stop offset="100%" stop-color="#8b1e29" />
        </linearGradient>

        <!-- Longitudinal cut myocardium gradients (subtle chamber-specific shading) -->
        <linearGradient id="grad-myo-core" x1="15%" y1="10%" x2="85%" y2="95%">
          <stop offset="0%" stop-color="#6c2333" />
          <stop offset="55%" stop-color="#531926" />
          <stop offset="100%" stop-color="#3c101a" />
        </linearGradient>

        <linearGradient id="grad-myo-right" x1="0%" y1="10%" x2="100%" y2="90%">
          <stop offset="0%" stop-color="#762b3d" />
          <stop offset="100%" stop-color="#511a28" />
        </linearGradient>

        <linearGradient id="grad-myo-left" x1="10%" y1="10%" x2="90%" y2="95%">
          <stop offset="0%" stop-color="#842d3f" />
          <stop offset="55%" stop-color="#631e2d" />
          <stop offset="100%" stop-color="#45131f" />
        </linearGradient>

        <!-- Cavity interiors -->
        <radialGradient id="grad-cavity-right" cx="45%" cy="42%" r="65%">
          <stop offset="0%" stop-color="#22446e" />
          <stop offset="100%" stop-color="#102138" />
        </radialGradient>

        <radialGradient id="grad-cavity-left" cx="55%" cy="42%" r="65%">
          <stop offset="0%" stop-color="#652132" />
          <stop offset="100%" stop-color="#350f19" />
        </radialGradient>

        <!-- Anterior 3D external epicardium gradients -->
        <radialGradient id="grad-ant-ra" cx="35%" cy="35%" r="70%">
          <stop offset="0%" stop-color="#5e4363" />
          <stop offset="65%" stop-color="#3e2b47" />
          <stop offset="100%" stop-color="#281a30" />
        </radialGradient>

        <radialGradient id="grad-ant-la" cx="62%" cy="36%" r="68%">
          <stop offset="0%" stop-color="#9b3648" />
          <stop offset="70%" stop-color="#6b2030" />
          <stop offset="100%" stop-color="#491420" />
        </radialGradient>

        <radialGradient id="grad-ant-rv" cx="42%" cy="38%" r="72%">
          <stop offset="0%" stop-color="#9e394b" />
          <stop offset="60%" stop-color="#702333" />
          <stop offset="100%" stop-color="#481420" />
        </radialGradient>

        <radialGradient id="grad-ant-lv" cx="62%" cy="44%" r="72%">
          <stop offset="0%" stop-color="#b83e50" />
          <stop offset="58%" stop-color="#832535" />
          <stop offset="100%" stop-color="#511521" />
        </radialGradient>

        <!-- ===============================================================
             5 INDEPENDENT DIRECTIONAL ELECTRICAL WAVEFRONT GRADIENTS
             (Stops dynamically updated per frame for each chamber!)
             =============================================================== -->
        <!-- RA: radial depolarization spreading outward from SA Node (194, 206) -->
        <radialGradient id="hl-grad-ra" gradientUnits="userSpaceOnUse" cx="194" cy="206" r="108">
          <stop id="hl-ra-s0" offset="0%" stop-color="#fb923c" stop-opacity="0.78" />
          <stop id="hl-ra-s1" offset="25%" stop-color="#fef08a" stop-opacity="0.96" />
          <stop id="hl-ra-s2" offset="38%" stop-color="#facc15" stop-opacity="0.45" />
          <stop id="hl-ra-s3" offset="50%" stop-color="#fb923c" stop-opacity="0" />
        </radialGradient>

        <!-- LA: linear depolarization sweeping medial (septum) -> lateral LA wall -->
        <linearGradient id="hl-grad-la" gradientUnits="userSpaceOnUse" x1="296" y1="212" x2="402" y2="256">
          <stop id="hl-la-s0" offset="0%" stop-color="#fb923c" stop-opacity="0.78" />
          <stop id="hl-la-s1" offset="25%" stop-color="#fef08a" stop-opacity="0.96" />
          <stop id="hl-la-s2" offset="38%" stop-color="#facc15" stop-opacity="0.45" />
          <stop id="hl-la-s3" offset="50%" stop-color="#fb923c" stop-opacity="0" />
        </linearGradient>

        <!-- Septum: top-left -> apex depolarization sweep (Q wave) -->
        <linearGradient id="hl-grad-septum" gradientUnits="userSpaceOnUse" x1="296" y1="290" x2="318" y2="434">
          <stop id="hl-sep-s0" offset="0%" stop-color="#fb923c" stop-opacity="0.8" />
          <stop id="hl-sep-s1" offset="30%" stop-color="#fef08a" stop-opacity="0.96" />
          <stop id="hl-sep-s2" offset="45%" stop-color="#facc15" stop-opacity="0.45" />
          <stop id="hl-sep-s3" offset="60%" stop-color="#fb923c" stop-opacity="0" />
        </linearGradient>

        <!-- RV: linear depolarization sweeping RV apex -> upper lateral RV base -->
        <linearGradient id="hl-grad-rv" gradientUnits="userSpaceOnUse" x1="294" y1="428" x2="176" y2="296">
          <stop id="hl-rv-s0" offset="0%" stop-color="#fb923c" stop-opacity="0.78" />
          <stop id="hl-rv-s1" offset="25%" stop-color="#fef08a" stop-opacity="0.96" />
          <stop id="hl-rv-s2" offset="38%" stop-color="#facc15" stop-opacity="0.45" />
          <stop id="hl-rv-s3" offset="50%" stop-color="#f43f5e" stop-opacity="0" />
        </linearGradient>

        <!-- LV: linear depolarization sweeping LV apex -> upper LV base -->
        <linearGradient id="hl-grad-lv" gradientUnits="userSpaceOnUse" x1="342" y1="454" x2="386" y2="280">
          <stop id="hl-lv-s0" offset="0%" stop-color="#fb923c" stop-opacity="0.80" />
          <stop id="hl-lv-s1" offset="25%" stop-color="#fef08a" stop-opacity="0.98" />
          <stop id="hl-lv-s2" offset="38%" stop-color="#facc15" stop-opacity="0.48" />
          <stop id="hl-lv-s3" offset="50%" stop-color="#f43f5e" stop-opacity="0" />
        </linearGradient>

        <!-- Conduction node halos -->
        <radialGradient id="hl-node-gold" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="1" />
          <stop offset="35%" stop-color="#fef08a" stop-opacity="0.95" />
          <stop offset="70%" stop-color="#facc15" stop-opacity="0.55" />
          <stop offset="100%" stop-color="#facc15" stop-opacity="0" />
        </radialGradient>

        <radialGradient id="hl-node-av" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="1" />
          <stop offset="35%" stop-color="#fbcfe8" stop-opacity="0.95" />
          <stop offset="70%" stop-color="#f472b6" stop-opacity="0.55" />
          <stop offset="100%" stop-color="#f472b6" stop-opacity="0" />
        </radialGradient>

        <!-- Glow & Shadow Filters -->
        <filter id="glow-electric" x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="3.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <filter id="glow-chamber" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="6.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <filter id="shadow-heart" x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#020617" flood-opacity="0.65" />
        </filter>
      </defs>

      <!-- Anatomical Orientation Markers -->
      <g class="orientation-markers" opacity="0.55">
        <text x="158" y="42" class="orient-text">右侧 (R)</text>
        <text x="422" y="42" class="orient-text" text-anchor="end">左侧 (L)</text>
      </g>

      <!-- ===================================================================
           HEART ANATOMY ROOT (Stationary frame; individual chambers & vessels
           animate independently around their own anatomical hinges!)
           =================================================================== -->
      <g id="heart-root-group" class="heart-root-group">

        <!-- 1. POSTERIOR GREAT VESSELS -->
        <g id="layer-vessels-back">
          <!-- Descending thoracic aorta -->
          <g class="interactive-part" data-structure="aorta">
            <path d="M 314 398 L 314 466 C 314 472, 344 472, 344 466 L 344 396 Z"
                  fill="url(#grad-aorta)" stroke="#5c121b" stroke-width="1.4" />
            <ellipse cx="329" cy="466" rx="15" ry="4.5" fill="#5e121b" stroke="#dc4856" stroke-width="1" />
          </g>

          <!-- Inferior Vena Cava (IVC) -->
          <g class="interactive-part" data-structure="ivc">
            <path d="M 176 346 L 176 428 C 176 435, 208 435, 208 428 L 208 352 Z"
                  fill="url(#grad-vein)" stroke="#112b47" stroke-width="1.4" />
            <ellipse cx="192" cy="428" rx="16" ry="4.5" fill="#0f253d" stroke="#5ea2de" stroke-width="1" />
          </g>

          <!-- Right Pulmonary Artery -->
          <g class="interactive-part" data-structure="pulmonary-artery">
            <path d="M 148 156 L 260 156 L 260 180 L 148 180 C 143 180, 143 156, 148 156 Z"
                  fill="url(#grad-pa)" stroke="#143557" stroke-width="1.4" />
            <ellipse cx="148" cy="168" rx="4.5" ry="12" fill="#102944" stroke="#60a5fa" stroke-width="1" />
          </g>

          <!-- Right Pulmonary Veins -->
          <g class="interactive-part" data-structure="pulmonary-veins">
            <path d="M 148 202 L 182 206 L 182 220 L 148 216 Z"
                  fill="url(#grad-pv)" stroke="#61151f" stroke-width="1.2" />
            <ellipse cx="148" cy="209" rx="3.5" ry="7" fill="#54121b" stroke="#f87171" stroke-width="0.9" />
            <path d="M 146 226 L 176 228 L 176 242 L 146 240 Z"
                  fill="url(#grad-pv)" stroke="#61151f" stroke-width="1.2" />
            <ellipse cx="146" cy="233" rx="3.5" ry="7" fill="#54121b" stroke="#f87171" stroke-width="0.9" />
          </g>

          <!-- Left Pulmonary Veins -->
          <g class="interactive-part" data-structure="pulmonary-veins">
            <path d="M 378 196 L 434 190 C 439 190, 439 209, 434 210 L 382 216 Z"
                  fill="url(#grad-pv)" stroke="#61151f" stroke-width="1.3" />
            <ellipse cx="434" cy="200" rx="4.5" ry="10" fill="#54121b" stroke="#fda4af" stroke-width="1" />

            <path d="M 382 224 L 436 222 C 441 222, 441 241, 436 242 L 382 244 Z"
                  fill="url(#grad-pv)" stroke="#61151f" stroke-width="1.3" />
            <ellipse cx="436" cy="232" rx="4.5" ry="10" fill="#54121b" stroke="#fda4af" stroke-width="1" />
          </g>

          <!-- Superior Vena Cava (SVC) -->
          <g class="interactive-part" data-structure="svc">
            <path d="M 182 68 L 216 68 L 216 196 L 182 196 Z"
                  fill="url(#grad-vein)" stroke="#132e4a" stroke-width="1.4" />
            <ellipse cx="199" cy="68" rx="17" ry="5" fill="#102842" stroke="#60a5fa" stroke-width="1.1" />
          </g>

          <!-- Aortic Arch & 3 Superior Branches (pulses independently with LV ejection!) -->
          <g id="vessel-aorta" class="interactive-part" data-structure="aorta">
            <path d="M 262 96 L 258 54 L 272 52 L 276 92 Z" fill="url(#grad-aorta)" stroke="#61151f" stroke-width="1.2" />
            <ellipse cx="265" cy="53" rx="7" ry="2.6" fill="#59121b" stroke="#fda4af" stroke-width="0.9" />

            <path d="M 288 88 L 288 47 L 301 47 L 301 88 Z" fill="url(#grad-aorta)" stroke="#61151f" stroke-width="1.2" />
            <ellipse cx="294.5" cy="47" rx="6.5" ry="2.5" fill="#59121b" stroke="#fda4af" stroke-width="0.9" />

            <path d="M 312 94 L 316 52 L 329 54 L 325 98 Z" fill="url(#grad-aorta)" stroke="#61151f" stroke-width="1.2" />
            <ellipse cx="322.5" cy="53" rx="6.5" ry="2.5" fill="#59121b" stroke="#fda4af" stroke-width="0.9" />

            <path d="M 278 242
                     C 276 196, 250 158, 252 126
                     C 254 88, 294 76, 326 88
                     C 356 100, 360 140, 354 190
                     L 322 190
                     C 326 148, 324 122, 306 116
                     C 292 112, 286 124, 288 142
                     C 290 164, 314 198, 314 242 Z"
                  fill="url(#grad-aorta)" stroke="#641520" stroke-width="1.5" />
          </g>
        </g>

        <!-- DYNAMIC BLOOD FLOW ARROWS: POSTERIOR VESSELS LAYER
             (Renders cleanly inside SVC, IVC, PV, Right PA, Aortic Arch & Branches, Descending Aorta;
              naturally occluded behind the anterior pulmonary trunk!) -->
        <g id="layer-flows-back" class="blood-flow-layer" pointer-events="none"></g>

        <!-- =================================================================
             VIEW 1: 纵剖面视角 (4 INDEPENDENT CHAMBER UNITS + SEPTAL CORE)
             ================================================================= -->
        <g id="view-longitudinal" class="heart-view is-active">

          <!-- Central Fibrous Skeleton & Septal Backing Core (prevents any seam gap!) -->
          <path id="long-septum-core"
                d="M 244 190
                   C 270 186, 302 186, 322 194
                   L 326 286
                   C 328 348, 336 408, 352 448
                   C 328 456, 302 448, 282 436
                   C 276 392, 274 340, 272 292
                   L 244 288 Z"
                fill="url(#grad-myo-core)" stroke="#7c2b3c" stroke-width="1.2" />

          <!-- INDEPENDENT UNIT 1: RIGHT ATRIUM (RA) - Pivot anchored at (262, 278) -->
          <g id="unit-long-ra" class="chamber-unit">
            <!-- RA Outer Muscular Wall -->
            <path d="M 268 190
                     C 242 184, 212 184, 198 186
                     C 168 190, 152 216, 154 256
                     C 155 282, 166 298, 184 304
                     L 268 296 Z"
                  fill="url(#grad-myo-right)" stroke="#a84154" stroke-width="1.8" />
            <!-- RA Venous Cavity -->
            <path id="long-chamber-ra" class="interactive-part chamber-cavity" data-structure="ra"
                  d="M 184 196
                     C 214 192, 250 198, 266 218
                     C 274 234, 272 264, 262 284
                     L 196 290
                     C 172 282, 166 258, 168 232
                     C 170 210, 174 198, 184 196 Z"
                  fill="url(#grad-cavity-right)" stroke="#4f86bd" stroke-width="1.3" stroke-opacity="0.68" />
            <!-- SVC & IVC luminal ostia -->
            <path d="M 186 186 L 212 186 L 212 204 L 186 204 Z" fill="#1a3a60" pointer-events="none" />
            <ellipse cx="192" cy="278" rx="11" ry="5.5" fill="#0d1d33" stroke="#3b6ea5" stroke-width="0.9" opacity="0.85" pointer-events="none" />
            <!-- RA Independent Directional Active Highlight -->
            <path id="hl-long-ra" class="chamber-hl" pointer-events="none"
                  d="M 180 190
                     C 216 186, 256 192, 270 214
                     C 278 232, 276 266, 264 288
                     L 192 294
                     C 164 286, 158 258, 160 230
                     C 162 206, 168 192, 180 190 Z"
                  fill="url(#hl-grad-ra)" stroke="#fef08a" stroke-width="2.8"
                  filter="url(#glow-chamber)" opacity="0" />
          </g>

          <!-- INDEPENDENT UNIT 2: LEFT ATRIUM (LA) - Pivot anchored at (300, 266) -->
          <g id="unit-long-la" class="chamber-unit">
            <!-- LA Outer Muscular Wall -->
            <path d="M 294 190
                     C 310 180, 344 176, 372 188
                     C 394 198, 404 226, 400 264
                     C 396 278, 388 286, 376 290
                     L 296 284 Z"
                  fill="url(#grad-myo-left)" stroke="#a84154" stroke-width="1.8" />
            <!-- LA Oxygenated Cavity -->
            <path id="long-chamber-la" class="interactive-part chamber-cavity" data-structure="la"
                  d="M 304 204
                     C 324 190, 366 192, 382 212
                     C 392 226, 390 256, 374 274
                     L 308 274
                     C 298 258, 296 226, 304 204 Z"
                  fill="url(#grad-cavity-left)" stroke="#c75468" stroke-width="1.3" stroke-opacity="0.68" />
            <!-- LA Independent Directional Active Highlight -->
            <path id="hl-long-la" class="chamber-hl" pointer-events="none"
                  d="M 298 198
                     C 322 182, 372 184, 390 208
                     C 400 226, 398 260, 380 280
                     L 304 280
                     C 292 260, 290 224, 298 198 Z"
                  fill="url(#hl-grad-la)" stroke="#fef08a" stroke-width="2.8"
                  filter="url(#glow-chamber)" opacity="0" />
          </g>

          <!-- INDEPENDENT UNIT 3: RIGHT VENTRICLE (RV) - Pivot anchored at (288, 296) -->
          <g id="unit-long-rv" class="chamber-unit">
            <!-- RV Outer Thin Muscular Wall -->
            <path d="M 180 294
                     L 294 286
                     C 296 344, 298 398, 308 446
                     C 254 434, 198 400, 174 342
                     C 166 322, 170 304, 180 294 Z"
                  fill="url(#grad-myo-right)" stroke="#a84154" stroke-width="1.9" />
            <!-- RV Venous Cavity -->
            <path id="long-chamber-rv" class="interactive-part chamber-cavity" data-structure="rv"
                  d="M 196 300
                     L 256 296
                     C 262 276, 266 258, 268 242
                     L 290 242
                     C 290 268, 290 296, 288 332
                     C 286 368, 292 402, 296 420
                     C 246 410, 204 380, 188 338
                     C 184 322, 188 308, 196 300 Z"
                  fill="url(#grad-cavity-right)" stroke="#4f86bd" stroke-width="1.3" stroke-opacity="0.68" />
            <!-- RV Independent Directional Active Highlight (apex -> base!) -->
            <path id="hl-long-rv" class="chamber-hl" pointer-events="none"
                  d="M 184 298
                     L 288 294
                     C 288 344, 292 396, 300 434
                     C 242 422, 192 388, 174 340
                     C 168 320, 174 304, 184 298 Z"
                  fill="url(#hl-grad-rv)" stroke="#fde047" stroke-width="2.8"
                  filter="url(#glow-chamber)" opacity="0" />
          </g>

          <!-- INDEPENDENT UNIT 4: LEFT VENTRICLE (LV) - Pivot anchored at (306, 286) -->
          <g id="unit-long-lv" class="chamber-unit">
            <!-- LV Thick Muscular Outer Wall & Cardiac Apex -->
            <path d="M 304 280
                     L 396 276
                     C 412 308, 414 374, 392 424
                     C 374 456, 348 466, 326 452
                     C 310 434, 306 376, 304 280 Z"
                  fill="url(#grad-myo-left)" stroke="#b8495d" stroke-width="2" />
            <!-- LV Oxygenated Cavity -->
            <path id="long-chamber-lv" class="interactive-part chamber-cavity" data-structure="lv"
                  d="M 308 286
                     L 368 286
                     C 386 304, 388 354, 374 394
                     C 364 420, 346 432, 334 426
                     C 320 412, 314 374, 312 332
                     C 311 312, 306 296, 308 286 Z"
                  fill="url(#grad-cavity-left)" stroke="#c75468" stroke-width="1.3" stroke-opacity="0.68" />
            <!-- LV Aortic Outflow Channel -->
            <path d="M 294 286 C 296 266, 296 252, 298 238 L 316 238 C 316 258, 316 274, 318 288 Z"
                  fill="#521926" opacity="0.88" pointer-events="none" />
            <!-- LV Independent Directional Active Highlight (apex -> base!) -->
            <path id="hl-long-lv" class="chamber-hl" pointer-events="none"
                  d="M 310 284
                     L 396 284
                     C 412 316, 408 386, 384 430
                     C 368 456, 344 462, 326 446
                     C 314 422, 312 364, 310 284 Z"
                  fill="url(#hl-grad-lv)" stroke="#fde047" stroke-width="3"
                  filter="url(#glow-chamber)" opacity="0" />
          </g>

          <!-- INTERVENTRICULAR SEPTUM (Independent Q-wave lead unit!) -->
          <g id="unit-long-septum">
            <path class="interactive-part" data-structure="septum"
                  d="M 288 284 L 310 284 C 314 344, 318 400, 332 436 L 300 434 C 292 396, 286 346, 288 284 Z"
                  fill="url(#grad-myo-core)" stroke="#7c2b3c" stroke-width="1" />
            <path id="hl-long-septum" class="chamber-hl" pointer-events="none"
                  d="M 288 286 L 310 286 C 314 344, 318 398, 332 434 L 300 432 C 292 394, 286 346, 288 286 Z"
                  fill="url(#hl-grad-septum)" stroke="#fef08a" stroke-width="2.4"
                  filter="url(#glow-chamber)" opacity="0" />
          </g>

          <!-- Cutaway Pulmonary Trunk Root (pulses independently with RV ejection!) -->
          <g id="vessel-pa-long" class="interactive-part" data-structure="pulmonary-artery">
            <path d="M 252 254
                     C 254 218, 260 184, 272 158
                     C 282 146, 314 146, 404 150
                     L 404 176
                     C 332 174, 306 174, 296 184
                     C 290 202, 288 228, 286 254 Z"
                  fill="url(#grad-pa)" stroke="#143557" stroke-width="1.4" />
            <ellipse cx="404" cy="163" rx="4.8" ry="13" fill="#102944" stroke="#60a5fa" stroke-width="1.1" />
          </g>

          <!-- 4 INDEPENDENT ANIMATED HEART VALVES -->
          <g id="layer-valves" stroke="#f1f5f9" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.9">
            <g id="valve-tricuspid">
              <line id="v-tri-l" x1="196" y1="294" x2="216" y2="306" />
              <line id="v-tri-r" x1="252" y1="292" x2="234" y2="305" />
            </g>
            <g id="valve-mitral">
              <line id="v-mit-l" x1="312" y1="280" x2="330" y2="294" />
              <line id="v-mit-r" x1="368" y1="280" x2="350" y2="294" />
            </g>
            <g id="valve-pulmonary" stroke="#bae6fd" stroke-width="2.2">
              <line id="v-pul-l" x1="256" y1="250" x2="269" y2="246" />
              <line id="v-pul-r" x1="284" y1="250" x2="271" y2="246" />
            </g>
            <g id="valve-aortic" stroke="#fecdd3" stroke-width="2.2">
              <line id="v-aor-l" x1="294" y1="246" x2="305" y2="242" />
              <line id="v-aor-r" x1="316" y1="246" x2="305" y2="242" />
            </g>
          </g>

          <!-- ===============================================================
               CARDIAC CONDUCTION SYSTEM (Sub-grouped to flex cleanly with each
               chamber's own independent contraction!)
               =============================================================== -->
          <g id="layer-conduction" class="conduction-layer">

            <!-- RA Conduction Group (SA Node + Internodal Tracts — moves with RA!) -->
            <g id="cond-unit-ra">
              <g fill="none" stroke="#eab308" stroke-linecap="round" stroke-linejoin="round" opacity="0.38">
                <path d="M 194 206 C 224 198, 254 222, 266 276" stroke-width="2.4" />
                <path d="M 194 206 C 212 232, 238 256, 266 276" stroke-width="2.4" />
                <path d="M 194 206 C 178 242, 206 278, 266 276" stroke-width="2.2" />
              </g>
              <g fill="none" stroke-linecap="round" stroke-linejoin="round" filter="url(#glow-electric)">
                <path id="wave-inter-1" class="interactive-part" data-structure="internodal"
                      d="M 194 206 C 224 198, 254 222, 266 276" stroke="#fde047" stroke-width="3.6" opacity="0" />
                <path id="wave-inter-2" class="interactive-part" data-structure="internodal"
                      d="M 194 206 C 212 232, 238 256, 266 276" stroke="#fde047" stroke-width="3.6" opacity="0" />
                <path id="wave-inter-3" class="interactive-part" data-structure="internodal"
                      d="M 194 206 C 178 242, 206 278, 266 276" stroke="#fde047" stroke-width="3.2" opacity="0" />
              </g>
              <!-- SA Node -->
              <g id="node-sa-group" class="interactive-part" data-structure="sa-node">
                <circle id="node-sa-halo" cx="194" cy="206" r="20" fill="url(#hl-node-gold)" opacity="0.15" />
                <ellipse id="node-sa-core" cx="194" cy="206" rx="7.5" ry="9.5" transform="rotate(-18 194 206)"
                         fill="#ca8a04" stroke="#fef08a" stroke-width="1.8" />
              </g>
              <path class="interactive-part" data-structure="internodal" fill="none" stroke="transparent" stroke-width="12"
                    d="M 194 206 C 224 198, 254 222, 266 276" />
            </g>

            <!-- Interatrial Bachmann's Bundle (bridges RA -> LA) -->
            <g id="cond-unit-bachmann">
              <path d="M 194 206 C 244 188, 316 188, 362 214"
                    fill="none" stroke="#eab308" stroke-width="2.6" stroke-linecap="round" opacity="0.38" />
              <path id="wave-bachmann" class="interactive-part" data-structure="internodal"
                    d="M 194 206 C 244 188, 316 188, 362 214"
                    fill="none" stroke="#fb923c" stroke-width="3.8" stroke-linecap="round" filter="url(#glow-electric)" opacity="0" />
              <path class="interactive-part" data-structure="internodal" fill="none" stroke="transparent" stroke-width="12"
                    d="M 194 206 C 244 188, 316 188, 362 214" />
            </g>

            <!-- Central Septal Conduction Group (AV Node, His Bundle, RBB & LBB) -->
            <g id="cond-unit-septum">
              <g fill="none" stroke="#eab308" stroke-linecap="round" stroke-linejoin="round" opacity="0.38">
                <path d="M 266 276 C 282 282, 294 292, 298 308" stroke-width="4.2" />
                <path d="M 298 308 C 294 344, 292 384, 292 414" stroke-width="3" />
                <path d="M 298 308 C 304 344, 312 386, 326 424" stroke-width="3.4" />
                <path d="M 304 344 C 299 354, 294 360, 292 362" stroke-width="2" />
              </g>
              <g fill="none" stroke-linecap="round" stroke-linejoin="round" filter="url(#glow-electric)">
                <path id="wave-his" class="interactive-part" data-structure="his-bundle"
                      d="M 266 276 C 282 282, 294 292, 298 308" stroke="#38bdf8" stroke-width="5.2" opacity="0" />
                <path id="wave-rbb" class="interactive-part" data-structure="right-bundle"
                      d="M 298 308 C 294 344, 292 384, 292 414" stroke="#38bdf8" stroke-width="4.2" opacity="0" />
                <path id="wave-lbb" class="interactive-part" data-structure="left-bundle"
                      d="M 298 308 C 304 344, 312 386, 326 424" stroke="#38bdf8" stroke-width="4.6" opacity="0" />
              </g>
              <!-- AV Node -->
              <g id="node-av-group" class="interactive-part" data-structure="av-node">
                <circle id="node-av-halo" cx="266" cy="276" r="19" fill="url(#hl-node-av)" opacity="0.12" />
                <ellipse id="node-av-core" cx="266" cy="276" rx="8.5" ry="6.2" transform="rotate(14 266 276)"
                         fill="#be185d" stroke="#fbcfe8" stroke-width="1.8" />
              </g>
              <g fill="none" stroke="transparent" stroke-width="12" stroke-linecap="round">
                <path class="interactive-part" data-structure="his-bundle" d="M 266 276 L 298 308" />
                <path class="interactive-part" data-structure="right-bundle" d="M 298 308 C 294 344, 292 384, 292 414" />
                <path class="interactive-part" data-structure="left-bundle" d="M 298 308 C 304 344, 312 386, 326 424" />
              </g>
            </g>

            <!-- RV Purkinje Conduction Group (flexes independently with RV!) -->
            <g id="cond-unit-rv">
              <g fill="none" stroke="#eab308" stroke-linecap="round" stroke-linejoin="round" opacity="0.38">
                <path d="M 292 414 C 254 414, 212 396, 188 358 C 178 340, 178 322, 182 310" stroke-width="2.4" />
                <path d="M 244 405 L 236 392 M 212 386 L 216 372 M 188 358 L 198 348" stroke-width="1.8" />
              </g>
              <path id="wave-purk-r" class="interactive-part" data-structure="purkinje"
                    d="M 292 414 C 254 414, 212 396, 188 358 C 178 340, 178 322, 182 310"
                    fill="none" stroke="#2dd4bf" stroke-width="4" stroke-linecap="round" filter="url(#glow-electric)" opacity="0" />
              <path class="interactive-part" data-structure="purkinje" fill="none" stroke="transparent" stroke-width="12"
                    d="M 292 414 C 254 414, 212 396, 188 358 C 178 340, 178 322, 182 310" />
            </g>

            <!-- LV Purkinje Conduction Group (flexes independently with LV!) -->
            <g id="cond-unit-lv">
              <g fill="none" stroke="#eab308" stroke-linecap="round" stroke-linejoin="round" opacity="0.38">
                <path d="M 326 424 C 350 438, 376 420, 390 384 C 400 354, 400 322, 392 298" stroke-width="2.6" />
                <path d="M 358 426 L 352 410 M 382 400 L 368 390 M 395 362 L 380 356 M 396 326 L 382 324" stroke-width="1.9" />
              </g>
              <path id="wave-purk-l" class="interactive-part" data-structure="purkinje"
                    d="M 326 424 C 350 438, 376 420, 390 384 C 400 354, 400 322, 392 298"
                    fill="none" stroke="#2dd4bf" stroke-width="4.2" stroke-linecap="round" filter="url(#glow-electric)" opacity="0" />
              <path class="interactive-part" data-structure="purkinje" fill="none" stroke="transparent" stroke-width="12"
                    d="M 326 424 C 350 438, 376 420, 390 384 C 400 354, 400 322, 392 298" />
            </g>

          </g>

          <!-- ===============================================================
               PATHOLOGY OVERLAY LAYER (Blocks ✕, Kent Bypass, Reentry, Ectopic Foci)
               Automatically hidden in Normal Sinus Rhythm!
               =============================================================== -->
          <g id="layer-pathology-markers" pointer-events="none">
            <!-- WPW Kent Accessory Pathway (LA -> LV base bypass) -->
            <g id="path-kent-group" style="display:none">
              <path d="M 366 254 C 398 264, 406 292, 392 328"
                    fill="none" stroke="#c084fc" stroke-width="3.2" stroke-dasharray="4 3" stroke-linecap="round" opacity="0.65" />
              <path id="wave-kent" d="M 366 254 C 398 264, 406 292, 392 328"
                    fill="none" stroke="#f0abfc" stroke-width="5" stroke-linecap="round" filter="url(#glow-electric)" opacity="0" />
              <text x="410" y="314" class="patho-tag patho-tag-violet">Kent 旁路</text>
            </g>

            <!-- Conduction Block Site Markers (✕) -->
            <g id="block-av" class="block-marker" style="display:none" transform="translate(266 276)">
              <circle r="11" fill="#dc2626" stroke="#fecaca" stroke-width="2" filter="url(#glow-electric)" />
              <path d="M -4.5 -4.5 L 4.5 4.5 M 4.5 -4.5 L -4.5 4.5" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" />
            </g>
            <g id="block-his" class="block-marker" style="display:none" transform="translate(284 294)">
              <circle r="10.5" fill="#dc2626" stroke="#fecaca" stroke-width="2" filter="url(#glow-electric)" />
              <path d="M -4.2 -4.2 L 4.2 4.2 M 4.2 -4.2 L -4.2 4.2" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" />
            </g>
            <g id="block-rbb" class="block-marker" style="display:none" transform="translate(294 344)">
              <circle r="10" fill="#dc2626" stroke="#fecaca" stroke-width="2" filter="url(#glow-electric)" />
              <path d="M -4 -4 L 4 4 M 4 -4 L -4 4" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" />
            </g>
            <g id="block-lbb" class="block-marker" style="display:none" transform="translate(306 344)">
              <circle r="10" fill="#dc2626" stroke="#fecaca" stroke-width="2" filter="url(#glow-electric)" />
              <path d="M -4 -4 L 4 4 M 4 -4 L -4 4" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" />
            </g>

            <!-- PSVT AV Nodal Reentry Spinning Ring -->
            <g id="focus-av-reentry" style="display:none" transform="translate(266 276)">
              <circle id="ring-av-reentry" r="16" fill="none" stroke="#f472b6" stroke-width="2.8" stroke-dasharray="10 6" filter="url(#glow-electric)" />
            </g>

            <!-- Atrial Flutter Right-Atrial Macro-Reentry Ring -->
            <g id="focus-ra-flutter" style="display:none" transform="translate(216 242)">
              <ellipse id="ring-ra-flutter" rx="34" ry="30" fill="none" stroke="#fb923c" stroke-width="2.8" stroke-dasharray="14 8" filter="url(#glow-electric)" />
            </g>

            <!-- Atrial Fibrillation Multi-Focal Atrial Sparks -->
            <g id="focus-afib" style="display:none" filter="url(#glow-electric)">
              <circle class="afib-spark" cx="192" cy="224" r="4" fill="#fde047" />
              <circle class="afib-spark" cx="232" cy="252" r="3.6" fill="#fb923c" />
              <circle class="afib-spark" cx="204" cy="268" r="3.5" fill="#fde047" />
              <circle class="afib-spark" cx="332" cy="224" r="4" fill="#fb923c" />
              <circle class="afib-spark" cx="364" cy="248" r="3.8" fill="#fde047" />
              <circle class="afib-spark" cx="322" cy="258" r="3.4" fill="#f97316" />
            </g>

            <!-- Ventricular Ectopic Focus Starburst (PVC / VT / Escape) -->
            <g id="focus-lv-ectopic" style="display:none" transform="translate(374 368)" filter="url(#glow-electric)">
              <circle id="ring-lv-ectopic" r="16" fill="none" stroke="#f43f5e" stroke-width="2.2" opacity="0.85" />
              <path d="M 0 -10 L 2.8 -2.8 L 10 0 L 2.8 2.8 L 0 10 L -2.8 2.8 L -10 0 L -2.8 -2.8 Z"
                    fill="#fef08a" stroke="#f43f5e" stroke-width="1.3" />
            </g>

            <!-- Ventricular Fibrillation Chaotic Multi-Focal Sparks -->
            <g id="focus-vfib" style="display:none" filter="url(#glow-electric)">
              <circle class="vfib-spark" cx="216" cy="340" r="4.5" fill="#ef4444" />
              <circle class="vfib-spark" cx="256" cy="382" r="4" fill="#fde047" />
              <circle class="vfib-spark" cx="236" cy="316" r="3.8" fill="#fb923c" />
              <circle class="vfib-spark" cx="334" cy="330" r="4.5" fill="#ef4444" />
              <circle class="vfib-spark" cx="368" cy="376" r="4.2" fill="#fde047" />
              <circle class="vfib-spark" cx="348" cy="414" r="4" fill="#fb923c" />
              <circle class="vfib-spark" cx="302" cy="368" r="3.8" fill="#f43f5e" />
            </g>
          </g>
        </g>

        <!-- =================================================================
             VIEW 2: 正面观视角 (4 INDEPENDENT EXTERNAL CHAMBER UNITS)
             ================================================================= -->
        <g id="view-anterior" class="heart-view">
          <!-- Deep interior backing so independent chamber movement never reveals seams -->
          <path d="M 218 196 C 282 192, 356 202, 384 242 C 396 308, 390 398, 342 446 C 282 440, 212 406, 184 340 C 166 286, 174 218, 218 196 Z"
                fill="#3a121e" pointer-events="none" />

          <!-- ANTERIOR INDEPENDENT UNIT 1: RIGHT ATRIUM (RA) - Pivot (248, 272) -->
          <g id="unit-ant-ra" class="chamber-unit">
            <path id="ant-chamber-ra" class="interactive-part" data-structure="ra"
                  d="M 214 184
                     C 172 184, 152 214, 154 256
                     C 155 292, 172 324, 200 344
                     C 224 320, 248 278, 254 228
                     C 256 202, 236 184, 214 184 Z"
                  fill="url(#grad-ant-ra)" stroke="#8b5a78" stroke-width="1.6" />
            <path d="M 218 196 C 238 192, 256 206, 260 226 C 244 236, 224 234, 212 222"
                  fill="#523557" stroke="#8b5a78" stroke-width="1.2" opacity="0.82" pointer-events="none" />
            <path id="hl-ant-ra" class="chamber-hl" pointer-events="none"
                  d="M 214 184 C 172 184, 152 214, 154 256 C 155 292, 172 324, 200 344 C 224 320, 248 278, 254 228 C 256 202, 236 184, 214 184 Z"
                  fill="url(#hl-grad-ra)" stroke="#fef08a" stroke-width="2.8"
                  filter="url(#glow-chamber)" opacity="0" />
          </g>

          <!-- ANTERIOR INDEPENDENT UNIT 2: LEFT ATRIUM (LA) - Pivot (318, 252) -->
          <g id="unit-ant-la" class="chamber-unit">
            <path id="ant-chamber-la" class="interactive-part" data-structure="la"
                  d="M 314 196
                     C 340 182, 378 186, 394 212
                     C 402 228, 402 256, 392 276
                     C 368 272, 344 260, 326 244
                     C 316 232, 308 214, 314 196 Z"
                  fill="url(#grad-ant-la)" stroke="#b84a5f" stroke-width="1.6" />
            <path d="M 342 232 C 362 224, 384 234, 390 256 C 370 264, 348 256, 336 244"
                  fill="#8e2c3e" stroke="#c95a6e" stroke-width="1.1" opacity="0.85" pointer-events="none" />
            <path id="hl-ant-la" class="chamber-hl" pointer-events="none"
                  d="M 314 196 C 340 182, 378 186, 394 212 C 402 228, 402 256, 392 276 C 368 272, 344 260, 326 244 C 316 232, 308 214, 314 196 Z"
                  fill="url(#hl-grad-la)" stroke="#fef08a" stroke-width="2.8"
                  filter="url(#glow-chamber)" opacity="0" />
          </g>

          <!-- ANTERIOR INDEPENDENT UNIT 4: LEFT VENTRICLE (LV) - Pivot (312, 286) -->
          <g id="unit-ant-lv" class="chamber-unit">
            <path id="ant-chamber-lv" class="interactive-part" data-structure="lv"
                  d="M 316 246
                     C 344 256, 376 266, 396 276
                     C 412 310, 414 374, 390 424
                     C 374 452, 354 462, 338 456
                     C 326 444, 318 416, 312 378
                     C 304 334, 304 282, 316 246 Z"
                  fill="url(#grad-ant-lv)" stroke="#c74e61" stroke-width="1.6" />
            <path d="M 346 296 C 368 312, 380 344, 376 376"
                  fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity="0.09" pointer-events="none" />
            <!-- Diagonal coronary branches riding with LV wall -->
            <g fill="none" stroke="#ef4444" stroke-linecap="round" opacity="0.55" pointer-events="none">
              <path d="M 314 300 C 334 314, 354 334, 370 358" stroke-width="1.35" />
              <path d="M 316 346 C 332 362, 348 380, 358 400" stroke-width="1.2" />
            </g>
            <path id="hl-ant-lv" class="chamber-hl" pointer-events="none"
                  d="M 316 246 C 344 256, 376 266, 396 276 C 412 310, 414 374, 390 424 C 374 452, 354 462, 338 456 C 326 444, 318 416, 312 378 C 304 334, 304 282, 316 246 Z"
                  fill="url(#hl-grad-lv)" stroke="#fde047" stroke-width="3"
                  filter="url(#glow-chamber)" opacity="0" />
          </g>

          <!-- ANTERIOR INDEPENDENT UNIT 3: RIGHT VENTRICLE (RV) - Pivot (288, 294) -->
          <g id="unit-ant-rv" class="chamber-unit">
            <path id="ant-chamber-rv" class="interactive-part" data-structure="rv"
                  d="M 248 232
                     C 272 232, 296 238, 316 248
                     C 304 294, 306 354, 318 408
                     C 322 428, 328 446, 338 454
                     C 288 452, 232 428, 194 382
                     C 178 362, 174 344, 184 328
                     C 212 310, 238 276, 248 232 Z"
                  fill="url(#grad-ant-rv)" stroke="#b24558" stroke-width="1.6" />
            <path d="M 226 306 C 242 292, 266 290, 280 302"
                  fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity="0.08" pointer-events="none" />
            <!-- Anterior interventricular LAD & companion vein along RV-LV border -->
            <g fill="none" stroke-linecap="round" pointer-events="none" opacity="0.58">
              <path d="M 314 252 C 304 300, 308 364, 328 438" stroke="#360e18" stroke-width="3" />
              <path d="M 314 256 C 306 302, 310 364, 328 434" stroke="#ef4444" stroke-width="1.9" />
              <path d="M 318 260 C 311 304, 315 362, 331 424" stroke="#60a5fa" stroke-width="1.35" opacity="0.8" />
              <path d="M 244 252 C 234 286, 214 316, 196 334" stroke="#ef4444" stroke-width="1.5" />
            </g>
            <path id="hl-ant-rv" class="chamber-hl" pointer-events="none"
                  d="M 248 232 C 272 232, 296 238, 316 248 C 304 294, 306 354, 318 408 C 322 428, 328 446, 338 454 C 288 452, 232 428, 194 382 C 178 362, 174 344, 184 328 C 212 310, 238 276, 248 232 Z"
                  fill="url(#hl-grad-rv)" stroke="#fde047" stroke-width="2.8"
                  filter="url(#glow-chamber)" opacity="0" />
          </g>

          <!-- Anterior Pulmonary Trunk (pulses independently with RV ejection!) -->
          <g id="vessel-pa-ant" class="interactive-part" data-structure="pulmonary-artery">
            <path d="M 248 258
                     C 250 220, 258 182, 272 158
                     C 282 146, 316 146, 404 150
                     L 404 176
                     C 332 174, 306 174, 296 184
                     C 290 202, 288 228, 288 252 Z"
                  fill="url(#grad-pa)" stroke="#143557" stroke-width="1.4" />
            <ellipse cx="404" cy="163" rx="4.8" ry="13" fill="#102944" stroke="#60a5fa" stroke-width="1.1" />
          </g>

          <!-- Optional Subtle X-Ray Conduction Ghost in Anterior View -->
          <g id="ant-xray-conduction" opacity="0" pointer-events="none" filter="url(#glow-electric)">
            <g fill="none" stroke="#facc15" stroke-width="2" stroke-dasharray="4 3" opacity="0.55">
              <path d="M 194 206 C 212 232, 238 256, 266 276" />
              <path d="M 194 206 C 244 188, 316 188, 362 214" />
              <path d="M 266 276 L 298 308" />
              <path d="M 298 308 C 294 344, 292 384, 292 414" />
              <path d="M 298 308 C 304 344, 312 386, 326 424" />
              <path d="M 292 414 C 254 414, 212 396, 188 358" />
              <path d="M 326 424 C 350 438, 376 420, 390 384" />
            </g>
            <circle id="xray-sa-dot" cx="194" cy="206" r="7" fill="#fef08a" opacity="0.3" />
            <circle id="xray-av-dot" cx="266" cy="276" r="6" fill="#f472b6" opacity="0.3" />
          </g>
        </g>

        <!-- DYNAMIC BLOOD FLOW ARROWS: ANTERIOR VESSELS & INTRACARDIAC JETS -->
        <g id="layer-flows-front" class="blood-flow-layer" pointer-events="none">
          <g id="flows-pa-front"></g>
          <g id="flows-intracardiac"></g>
        </g>

      </g> <!-- end #heart-root-group -->

      <!-- ===================================================================
           ANATOMICAL LABELS & LEADER LINES (Non-overlapping)
           =================================================================== -->
      <g id="layer-labels" class="labels-layer">
        <!-- LEFT SIDE -->
        <g class="label-item label-vessel-vein" data-structure="svc">
          <polyline points="94,84 144,84 188,96" class="leader-line leader-vein" />
          <circle cx="188" cy="96" r="3" class="leader-dot dot-vein" />
          <text x="14" y="81" class="label-title">上腔静脉</text>
          <text x="14" y="95" class="label-sub">→ 汇入右心房</text>
        </g>

        <g class="label-item label-chamber-right" data-structure="ra">
          <polyline points="94,230 132,230 176,244" class="leader-line leader-vein" />
          <circle cx="176" cy="244" r="3.2" class="leader-dot dot-vein" />
          <text x="14" y="227" class="label-title label-chamber">右心房 <tspan class="label-abbr">RA</tspan></text>
          <text x="14" y="241" class="label-sub">接收腔静脉血</text>
        </g>

        <g class="label-item label-chamber-right" data-structure="rv">
          <polyline points="94,362 142,362 214,358" class="leader-line leader-vein" />
          <circle cx="214" cy="358" r="3.2" class="leader-dot dot-vein" />
          <text x="14" y="359" class="label-title label-chamber">右心室 <tspan class="label-abbr">RV</tspan></text>
          <text x="14" y="373" class="label-sub">泵血入肺动脉</text>
        </g>

        <g class="label-item label-vessel-vein" data-structure="ivc">
          <polyline points="94,434 146,434 186,412" class="leader-line leader-vein" />
          <circle cx="186" cy="412" r="3" class="leader-dot dot-vein" />
          <text x="14" y="431" class="label-title">下腔静脉</text>
          <text x="14" y="445" class="label-sub">→ 汇入右心房</text>
        </g>

        <!-- RIGHT SIDE -->
        <g class="label-item label-vessel-artery" data-structure="aorta">
          <polyline points="484,74 416,74 342,96" class="leader-line leader-artery" />
          <circle cx="342" cy="96" r="3" class="leader-dot dot-artery" />
          <text x="566" y="71" text-anchor="end" class="label-title">主动脉</text>
          <text x="566" y="85" text-anchor="end" class="label-sub">起自左心室 ↗</text>
        </g>

        <g class="label-item label-vessel-vein" data-structure="pulmonary-artery">
          <polyline points="484,154 440,154 404,162" class="leader-line leader-vein" />
          <circle cx="404" cy="162" r="3" class="leader-dot dot-vein" />
          <text x="566" y="151" text-anchor="end" class="label-title">肺动脉</text>
          <text x="566" y="165" text-anchor="end" class="label-sub">起自右心室 ↗</text>
        </g>

        <g class="label-item label-vessel-artery" data-structure="pulmonary-veins">
          <polyline points="484,218 456,218 432,216" class="leader-line leader-artery" />
          <circle cx="432" cy="216" r="3" class="leader-dot dot-artery" />
          <text x="566" y="215" text-anchor="end" class="label-title">肺静脉</text>
          <text x="566" y="229" text-anchor="end" class="label-sub">↙ 汇入左心房</text>
        </g>

        <g class="label-item label-chamber-left" data-structure="la">
          <polyline points="484,284 434,284 374,254" class="leader-line leader-artery" />
          <circle cx="374" cy="254" r="3.2" class="leader-dot dot-artery" />
          <text x="566" y="281" text-anchor="end" class="label-title label-chamber">左心房 <tspan class="label-abbr">LA</tspan></text>
          <text x="566" y="295" text-anchor="end" class="label-sub">接收肺静脉血</text>
        </g>

        <g class="label-item label-chamber-left" data-structure="lv">
          <polyline points="484,376 436,376 376,368" class="leader-line leader-artery" />
          <circle cx="376" cy="368" r="3.2" class="leader-dot dot-artery" />
          <text x="566" y="373" text-anchor="end" class="label-title label-chamber">左心室 <tspan class="label-abbr">LV</tspan></text>
          <text x="566" y="387" text-anchor="end" class="label-sub">泵血入主动脉</text>
        </g>

        <!-- CONDUCTION SYSTEM LABELS (Longitudinal View) -->
        <g id="layer-conduction-labels" class="conduction-labels">
          <g class="label-item label-cond" data-structure="sa-node">
            <polyline points="94,154 142,154 188,202" class="leader-line leader-cond" />
            <circle cx="188" cy="202" r="3" class="leader-dot dot-cond" />
            <text x="14" y="151" class="label-title label-gold">窦房结</text>
            <text x="14" y="165" class="label-sub">SA Node 起搏</text>
          </g>

          <g class="label-item label-cond" data-structure="av-node">
            <polyline points="94,296 146,296 258,278" class="leader-line leader-cond-av" />
            <circle cx="258" cy="278" r="3" class="leader-dot dot-cond-av" />
            <text x="14" y="293" class="label-title label-pink">房室结</text>
            <text x="14" y="307" class="label-sub">AV Node 延搁</text>
          </g>

          <g class="label-item label-cond" data-structure="his-bundle">
            <polyline points="222,494 252,494 298,402" class="leader-line leader-cond-his" />
            <circle cx="298" cy="402" r="3" class="leader-dot dot-cond-his" />
            <text x="216" y="492" text-anchor="end" class="label-title label-cyan">希氏束 / 左右束支</text>
            <text x="216" y="506" text-anchor="end" class="label-sub">His &amp; Bundle Branches</text>
          </g>

          <g class="label-item label-cond" data-structure="purkinje">
            <polyline points="410,494 388,494 368,422" class="leader-line leader-cond-purk" />
            <circle cx="368" cy="422" r="3" class="leader-dot dot-cond-purk" />
            <text x="416" y="492" class="label-title label-teal">浦肯野纤维网</text>
            <text x="416" y="506" class="label-sub">Purkinje Fibers</text>
          </g>
        </g>
      </g>
    </svg>`;
  }

  /**
   * Builds a clean SVG transform pivoting around (px, py) with independent X/Y scale & rotation
   */
  function pivotTransform(px, py, sx, sy, rotDeg) {
    const rPart = rotDeg ? ` rotate(${rotDeg.toFixed(2)})` : '';
    return `translate(${px} ${py}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})${rPart} translate(${-px} ${-py})`;
  }

  class HeartView {
    constructor(containerEl, options) {
      this.container = containerEl;
      this.options = options || {};
      this.viewMode = 'longitudinal';
      this.showHighlights = true;
      this.showLabels = true;
      this.showConduction = true;
      this.showBeat = true;
      this.showFlows = true;
      this.hoveredChannelId = null;
      this.hoveredChamberKey = null;
      this.lastSimTimeMs = null;
      this.lastFlows = {};

      this.container.innerHTML = buildHeartMarkup();
      this.svg = this.container.querySelector('#heart-svg');

      this._cacheElements();
      this._initWavePaths();
      this._initBloodFlows();
      this._bindEvents();
      this._applyVisibility();
    }

    _cacheElements() {
      const q = (sel) => this.svg.querySelector(sel);
      this.el = {
        viewLong: q('#view-longitudinal'),
        viewAnt: q('#view-anterior'),
        conductionLayer: q('#layer-conduction'),
        conductionLabels: q('#layer-conduction-labels'),
        labelsLayer: q('#layer-labels'),
        antXray: q('#ant-xray-conduction'),
        xraySaDot: q('#xray-sa-dot'),
        xrayAvDot: q('#xray-av-dot'),
        flowsBack: q('#layer-flows-back'),
        flowsFront: q('#layer-flows-front'),
        flowsPaFront: q('#flows-pa-front'),
        flowsIntracardiac: q('#flows-intracardiac'),

        // Independent 4-Chamber Transform Units (Longitudinal & Anterior)
        unitsLong: {
          ra: q('#unit-long-ra'),
          la: q('#unit-long-la'),
          rv: q('#unit-long-rv'),
          lv: q('#unit-long-lv'),
          septum: q('#unit-long-septum')
        },
        unitsAnt: {
          ra: q('#unit-ant-ra'),
          la: q('#unit-ant-la'),
          rv: q('#unit-ant-rv'),
          lv: q('#unit-ant-lv')
        },

        // Conduction sub-units flexing alongside their parent chamber
        condUnits: {
          ra: q('#cond-unit-ra'),
          rv: q('#cond-unit-rv'),
          lv: q('#cond-unit-lv')
        },

        // Great vessel pulse groups
        vessels: {
          aorta: q('#vessel-aorta'),
          paLong: q('#vessel-pa-long'),
          paAnt: q('#vessel-pa-ant')
        },

        // Independent directional gradient stops (4 stops per chamber!)
        hlStops: {
          ra: [q('#hl-ra-s0'), q('#hl-ra-s1'), q('#hl-ra-s2'), q('#hl-ra-s3')],
          la: [q('#hl-la-s0'), q('#hl-la-s1'), q('#hl-la-s2'), q('#hl-la-s3')],
          septum: [q('#hl-sep-s0'), q('#hl-sep-s1'), q('#hl-sep-s2'), q('#hl-sep-s3')],
          rv: [q('#hl-rv-s0'), q('#hl-rv-s1'), q('#hl-rv-s2'), q('#hl-rv-s3')],
          lv: [q('#hl-lv-s0'), q('#hl-lv-s1'), q('#hl-lv-s2'), q('#hl-lv-s3')]
        },

        // Chamber highlight paths (both views)
        hlLong: {
          ra: q('#hl-long-ra'),
          la: q('#hl-long-la'),
          rv: q('#hl-long-rv'),
          lv: q('#hl-long-lv'),
          septum: q('#hl-long-septum')
        },
        hlAnt: {
          ra: q('#hl-ant-ra'),
          la: q('#hl-ant-la'),
          rv: q('#hl-ant-rv'),
          lv: q('#hl-ant-lv')
        },
        allHighlights: Array.from(this.svg.querySelectorAll('.chamber-hl')),

        // Conduction nodes
        saHalo: q('#node-sa-halo'),
        saCore: q('#node-sa-core'),
        avHalo: q('#node-av-halo'),
        avCore: q('#node-av-core'),

        // Animated wave paths
        waves: {
          inter1: q('#wave-inter-1'),
          inter2: q('#wave-inter-2'),
          inter3: q('#wave-inter-3'),
          bachmann: q('#wave-bachmann'),
          kent: q('#wave-kent'),
          his: q('#wave-his'),
          rbb: q('#wave-rbb'),
          lbb: q('#wave-lbb'),
          purkR: q('#wave-purk-r'),
          purkL: q('#wave-purk-l')
        },

        // Pathology overlay refs (Blocks, Kent Bypass, Reentry, Ectopic Foci)
        pathology: {
          kentGroup: q('#path-kent-group'),
          blocks: {
            av: q('#block-av'),
            his: q('#block-his'),
            rbb: q('#block-rbb'),
            lbb: q('#block-lbb')
          },
          avReentry: q('#focus-av-reentry'),
          avReentryRing: q('#ring-av-reentry'),
          raFlutter: q('#focus-ra-flutter'),
          raFlutterRing: q('#ring-ra-flutter'),
          afib: q('#focus-afib'),
          afibSparks: Array.from(this.svg.querySelectorAll('.afib-spark')),
          lvEctopic: q('#focus-lv-ectopic'),
          lvEctopicRing: q('#ring-lv-ectopic'),
          vfib: q('#focus-vfib'),
          vfibSparks: Array.from(this.svg.querySelectorAll('.vfib-spark'))
        },

        // 4 Independent Valves
        valves: {
          triL: q('#v-tri-l'),
          triR: q('#v-tri-r'),
          mitL: q('#v-mit-l'),
          mitR: q('#v-mit-r'),
          pulL: q('#v-pul-l'),
          pulR: q('#v-pul-r'),
          aorL: q('#v-aor-l'),
          aorR: q('#v-aor-r')
        }
      };
    }

    _initWavePaths() {
      this.waveLengths = {};
      Object.keys(this.el.waves).forEach((key) => {
        const path = this.el.waves[key];
        if (path && typeof path.getTotalLength === 'function') {
          const len = path.getTotalLength();
          this.waveLengths[key] = len;
          path.style.strokeDasharray = `0 ${len + 20}`;
          path.style.strokeDashoffset = '0';
        }
      });
    }

    /**
     * Initializes 13 dynamic hemodynamic arrow streams across all great vessels
     * and intracardiac AV valves, encoding blood flow volume via arrow scale,
     * double-chevron high-flow surge, trailing wake length, and advection speed!
     */
    _initBloodFlows() {
      const SVG_NS = 'http://www.w3.org/2000/svg';
      const streamDefs = [
        // Posterior Great Vessels (behind pulmonary trunk & heart body)
        {
          id: 'svc',
          flowKey: 'svc',
          layer: this.el.flowsBack,
          d: 'M 199 74 L 199 184',
          count: 2,
          color: '#93c5fd',
          boostColor: '#e0f2fe',
          baseScale: 0.92,
          speed: 0.0022
        },
        {
          id: 'ivc',
          flowKey: 'ivc',
          layer: this.el.flowsBack,
          d: 'M 192 424 L 192 348',
          count: 2,
          color: '#93c5fd',
          boostColor: '#e0f2fe',
          baseScale: 0.9,
          speed: 0.0024
        },
        {
          id: 'pvTop',
          flowKey: 'pv',
          layer: this.el.flowsBack,
          d: 'M 432 200 L 382 206',
          count: 2,
          color: '#fda4af',
          boostColor: '#ffe4e6',
          baseScale: 0.82,
          speed: 0.0026
        },
        {
          id: 'pvBot',
          flowKey: 'pv',
          layer: this.el.flowsBack,
          d: 'M 434 232 L 382 234',
          count: 2,
          color: '#fda4af',
          boostColor: '#ffe4e6',
          baseScale: 0.82,
          speed: 0.0026
        },
        {
          id: 'paRight',
          flowKey: 'pa',
          layer: this.el.flowsBack,
          d: 'M 248 168 L 152 168',
          count: 2,
          color: '#38bdf8',
          boostColor: '#e0f2fe',
          baseScale: 0.96,
          speed: 0.0038
        },
        {
          id: 'aortaArch',
          flowKey: 'aorta',
          layer: this.el.flowsBack,
          d: 'M 300 232 C 294 188, 268 156, 270 126 C 272 100, 302 95, 326 107 C 341 117, 342 146, 338 184',
          count: 5,
          color: '#fda4af',
          boostColor: '#fff1f2',
          baseScale: 1.12,
          speed: 0.0034
        },
        {
          id: 'aortaB1',
          flowKey: 'aorta',
          layer: this.el.flowsBack,
          d: 'M 269 92 L 265 55',
          count: 1,
          color: '#fda4af',
          boostColor: '#fff1f2',
          baseScale: 0.82,
          speed: 0.0052
        },
        {
          id: 'aortaB2',
          flowKey: 'aorta',
          layer: this.el.flowsBack,
          d: 'M 294 86 L 294 49',
          count: 1,
          color: '#fda4af',
          boostColor: '#fff1f2',
          baseScale: 0.82,
          speed: 0.0052
        },
        {
          id: 'aortaB3',
          flowKey: 'aorta',
          layer: this.el.flowsBack,
          d: 'M 318 94 L 322 55',
          count: 1,
          color: '#fda4af',
          boostColor: '#fff1f2',
          baseScale: 0.82,
          speed: 0.0052
        },
        {
          id: 'aortaDesc',
          flowKey: 'aorta',
          layer: this.el.flowsBack,
          d: 'M 329 404 L 329 462',
          count: 2,
          color: '#fda4af',
          boostColor: '#fff1f2',
          baseScale: 1.05,
          speed: 0.0044
        },
        // Anterior Pulmonary Trunk -> Left Pulmonary Artery (above ascending aorta!)
        {
          id: 'paMain',
          flowKey: 'pa',
          layer: this.el.flowsPaFront,
          d: 'M 269 244 C 270 206, 275 176, 288 166 C 306 158, 346 160, 400 163',
          count: 4,
          color: '#38bdf8',
          boostColor: '#e0f2fe',
          baseScale: 1.04,
          speed: 0.0036
        },
        // Intracardiac Atrial-to-Ventricular Pumping Jets (Longitudinal View Only!)
        {
          id: 'tricuspid',
          flowKey: 'tricuspid',
          layer: this.el.flowsIntracardiac,
          d: 'M 224 246 C 224 282, 226 314, 232 348',
          count: 2,
          color: '#60a5fa',
          boostColor: '#e0f2fe',
          baseScale: 0.96,
          speed: 0.0034
        },
        {
          id: 'mitral',
          flowKey: 'mitral',
          layer: this.el.flowsIntracardiac,
          d: 'M 340 240 C 340 274, 342 308, 344 344',
          count: 2,
          color: '#fb7185',
          boostColor: '#fff1f2',
          baseScale: 0.98,
          speed: 0.0034
        }
      ];

      this.flowStreams = streamDefs.map((def, sIdx) => {
        // Hidden geometric guide path for exact getPointAtLength sampling
        const guidePath = document.createElementNS(SVG_NS, 'path');
        guidePath.setAttribute('d', def.d);
        guidePath.setAttribute('fill', 'none');
        guidePath.setAttribute('stroke', 'none');
        def.layer.appendChild(guidePath);
        const totalLen = guidePath.getTotalLength();

        const particles = [];
        for (let i = 0; i < def.count; i++) {
          const g = document.createElementNS(SVG_NS, 'g');
          g.setAttribute('opacity', '0');

          // Luminous trailing streamline wake
          const tail = document.createElementNS(SVG_NS, 'path');
          tail.setAttribute('d', 'M -15 0 L -2 0');
          tail.setAttribute('fill', 'none');
          tail.setAttribute('stroke', def.color);
          tail.setAttribute('stroke-width', '2.2');
          tail.setAttribute('stroke-linecap', 'round');
          tail.setAttribute('opacity', '0.55');

          // Primary hydrodynamic dart arrowhead
          const head = document.createElementNS(SVG_NS, 'path');
          head.setAttribute('d', 'M -7 -4.6 L 4.6 0 L -7 4.6 L -4 0 Z');
          head.setAttribute('fill', def.boostColor);
          head.setAttribute('stroke', def.color);
          head.setAttribute('stroke-width', '0.9');
          head.setAttribute('stroke-linejoin', 'round');

          // High-flow double-chevron surge indicator (fades in strongly when Q > 0.60!)
          const boost = document.createElementNS(SVG_NS, 'path');
          boost.setAttribute('d', 'M -12.5 -4.4 L -5.8 0 L -12.5 4.4');
          boost.setAttribute('fill', 'none');
          boost.setAttribute('stroke', def.boostColor);
          boost.setAttribute('stroke-width', '2.1');
          boost.setAttribute('stroke-linecap', 'round');
          boost.setAttribute('stroke-linejoin', 'round');
          boost.setAttribute('opacity', '0');

          g.appendChild(tail);
          g.appendChild(boost);
          g.appendChild(head);
          def.layer.appendChild(g);
          particles.push({ g, tail, head, boost });
        }

        return {
          id: def.id,
          flowKey: def.flowKey,
          guidePath,
          totalLen,
          count: def.count,
          baseScale: def.baseScale,
          speed: def.speed,
          phase: (sIdx * 0.17) % 1,
          particles
        };
      });
    }

    _bindEvents() {
      const interactives = this.svg.querySelectorAll('[data-structure]');
      interactives.forEach((node) => {
        const structId = node.getAttribute('data-structure');
        node.addEventListener('mouseenter', (e) => {
          const meta = STRUCTURE_META[structId];
          if (meta && this.options.onHoverStructure) {
            this.options.onHoverStructure(structId, meta, e);
          }
        });
        node.addEventListener('mousemove', (e) => {
          const meta = STRUCTURE_META[structId];
          if (meta && this.options.onMoveStructure) {
            this.options.onMoveStructure(structId, meta, e);
          }
        });
        node.addEventListener('mouseleave', () => {
          if (this.options.onHoverStructure) {
            this.options.onHoverStructure(null, null, null);
          }
        });
        node.addEventListener('click', () => {
          const meta = STRUCTURE_META[structId];
          if (meta && this.options.onSelectStructure) {
            this.options.onSelectStructure(structId, meta);
          }
        });
      });
    }

    setViewMode(mode) {
      this.viewMode = mode === 'anterior' ? 'anterior' : 'longitudinal';
      this._applyVisibility();
    }

    setShowHighlights(enabled) {
      this.showHighlights = Boolean(enabled);
      this._applyVisibility();
    }

    setShowLabels(enabled) {
      this.showLabels = Boolean(enabled);
      this._applyVisibility();
    }

    setShowConduction(enabled) {
      this.showConduction = Boolean(enabled);
      this._applyVisibility();
    }

    setShowBeat(enabled) {
      this.showBeat = Boolean(enabled);
      if (!this.showBeat) {
        this._resetChamberTransforms();
      }
    }

    setShowFlows(enabled) {
      this.showFlows = Boolean(enabled);
      this._applyVisibility();
    }

    setHoveredChannel(channelId) {
      this.hoveredChannelId = channelId;
      this._syncLabelLinkedState();
    }

    setHoveredChamber(chamberKey) {
      this.hoveredChamberKey = chamberKey;
      this._syncLabelLinkedState();
    }

    _syncLabelLinkedState() {
      const labelItems = this.svg.querySelectorAll('.label-item');
      labelItems.forEach((item) => {
        const sId = item.getAttribute('data-structure');
        const meta = STRUCTURE_META[sId];
        const matchCh = this.hoveredChannelId && meta && meta.channelId === this.hoveredChannelId;
        const matchChamber = this.hoveredChamberKey && sId === this.hoveredChamberKey;
        item.classList.toggle('is-linked', Boolean(matchCh || matchChamber));
      });
    }

    _resetChamberTransforms() {
      Object.values(this.el.unitsLong).forEach((g) => g && g.removeAttribute('transform'));
      Object.values(this.el.unitsAnt).forEach((g) => g && g.removeAttribute('transform'));
      Object.values(this.el.condUnits).forEach((g) => g && g.removeAttribute('transform'));
      this.el.vessels.aorta.removeAttribute('transform');
      this.el.vessels.paLong.removeAttribute('transform');
      this.el.vessels.paAnt.removeAttribute('transform');
    }

    _applyVisibility() {
      const isLong = this.viewMode === 'longitudinal';
      this.el.viewLong.classList.toggle('is-active', isLong);
      this.el.viewAnt.classList.toggle('is-active', !isLong);

      // Toggleable chamber active highlights across all 4 independent chambers + septum
      this.el.allHighlights.forEach((p) => {
        p.style.display = this.showHighlights ? '' : 'none';
      });

      this.el.conductionLayer.style.display = this.showConduction ? '' : 'none';
      this.el.antXray.style.opacity = !isLong && this.showConduction ? '0.55' : '0';

      this.el.labelsLayer.style.display = this.showLabels ? '' : 'none';
      this.el.conductionLabels.style.display = isLong && this.showConduction ? '' : 'none';

      // Dynamic blood flow arrow layers (intracardiac AV jets shown in Longitudinal view only)
      this.el.flowsBack.style.display = this.showFlows ? '' : 'none';
      this.el.flowsFront.style.display = this.showFlows ? '' : 'none';
      this.el.flowsIntracardiac.style.display = isLong && this.showFlows ? '' : 'none';
    }

    /**
     * Animates a chamber's independent directional depolarization/repolarization gradient!
     */
    _updateDirectionalGradient(chamberKey, chState, hoverBoost) {
      const stops = this.el.hlStops[chamberKey];
      if (!stops) return;

      const [s0, s1, s2, s3] = stops;
      const sweep = chState.depolSweep !== undefined ? chState.depolSweep : 1;
      const repol = chState.repolSweep !== undefined ? chState.repolSweep : 0;
      const surge = chState.surge || 0;

      if (hoverBoost > 0 && chState.intensity < 0.08) {
        // Gentle uniform focus glow when hovering a resting chamber
        s0.setAttribute('offset', '0%');
        s0.setAttribute('stop-color', '#fde047');
        s0.setAttribute('stop-opacity', '0.55');
        s1.setAttribute('offset', '50%');
        s1.setAttribute('stop-color', '#fb923c');
        s1.setAttribute('stop-opacity', '0.45');
        s2.setAttribute('offset', '85%');
        s2.setAttribute('stop-color', '#f97316');
        s2.setAttribute('stop-opacity', '0.32');
        s3.setAttribute('offset', '100%');
        s3.setAttribute('stop-color', '#f97316');
        s3.setAttribute('stop-opacity', '0.22');
        return;
      }

      if (sweep > 0 && sweep < 0.98 && repol < 0.05) {
        // Active directional depolarization wavefront sweeping across this chamber!
        const front = sweep * 100;
        const p0 = Math.max(0, front - 48);
        const p1 = Math.max(0, front - 10);
        const p2 = Math.min(100, front + 4);
        const p3 = Math.min(100, front + 16);

        s0.setAttribute('offset', `${p0.toFixed(1)}%`);
        s0.setAttribute('stop-color', '#fb923c');
        s0.setAttribute('stop-opacity', (0.72 + surge * 0.16).toFixed(2));

        s1.setAttribute('offset', `${p1.toFixed(1)}%`);
        s1.setAttribute('stop-color', '#fef9c3');
        s1.setAttribute('stop-opacity', '0.98');

        s2.setAttribute('offset', `${p2.toFixed(1)}%`);
        s2.setAttribute('stop-color', '#facc15');
        s2.setAttribute('stop-opacity', '0.58');

        s3.setAttribute('offset', `${p3.toFixed(1)}%`);
        s3.setAttribute('stop-color', '#fb923c');
        s3.setAttribute('stop-opacity', '0');
      } else if (repol > 0.02) {
        // Phase 3 repolarization receding smoothly from base/epicardium back toward origin
        const remain = M.clamp((1 - repol) * 105, 0, 100);
        const p0 = 0;
        const p1 = Math.max(0, remain - 24);
        const p2 = remain;
        const p3 = Math.min(100, remain + 18);

        s0.setAttribute('offset', `${p0}%`);
        s0.setAttribute('stop-color', '#fb923c');
        s0.setAttribute('stop-opacity', '0.74');

        s1.setAttribute('offset', `${p1.toFixed(1)}%`);
        s1.setAttribute('stop-color', '#f97316');
        s1.setAttribute('stop-opacity', '0.62');

        s2.setAttribute('offset', `${p2.toFixed(1)}%`);
        s2.setAttribute('stop-color', '#f43f5e');
        s2.setAttribute('stop-opacity', '0.28');

        s3.setAttribute('offset', `${p3.toFixed(1)}%`);
        s3.setAttribute('stop-color', '#f43f5e');
        s3.setAttribute('stop-opacity', '0');
      } else {
        // Phase 2 full depolarization plateau: warm radiant myocardial glow
        s0.setAttribute('offset', '0%');
        s0.setAttribute('stop-color', '#fde047');
        s0.setAttribute('stop-opacity', (0.78 + surge * 0.16).toFixed(2));

        s1.setAttribute('offset', '45%');
        s1.setAttribute('stop-color', '#fb923c');
        s1.setAttribute('stop-opacity', '0.74');

        s2.setAttribute('offset', '82%');
        s2.setAttribute('stop-color', '#f97316');
        s2.setAttribute('stop-opacity', '0.64');

        s3.setAttribute('offset', '100%');
        s3.setAttribute('stop-color', '#f43f5e');
        s3.setAttribute('stop-opacity', '0.48');
      }
    }

    _updateWavePath(key, waveState) {
      const path = this.el.waves[key];
      const len = this.waveLengths[key];
      if (!path || !len) return;

      if (!waveState || waveState.intensity <= 0.01) {
        path.style.opacity = '0';
        return;
      }

      const headPx = M.clamp(waveState.head, 0, 1) * len;
      const tailPx = M.clamp(waveState.tail, 0, 1) * len;
      const segLen = Math.max(8, headPx - tailPx);
      const startPx = waveState.reverse ? Math.max(0, len - headPx) : tailPx;

      path.style.opacity = (0.3 + 0.7 * waveState.intensity).toFixed(3);
      path.style.strokeDasharray = `${segLen.toFixed(1)} ${(len + 40).toFixed(1)}`;
      path.style.strokeDashoffset = `${(-startPx).toFixed(1)}`;
    }

    _updateValves(valves) {
      const triOpen = valves.tricuspid;
      const mitOpen = valves.mitral;
      this.el.valves.triL.setAttribute('x2', (214 + (1 - triOpen) * 10).toFixed(1));
      this.el.valves.triL.setAttribute('y2', (294 + triOpen * 16).toFixed(1));
      this.el.valves.triR.setAttribute('x2', (236 - (1 - triOpen) * 10).toFixed(1));
      this.el.valves.triR.setAttribute('y2', (293 + triOpen * 16).toFixed(1));

      this.el.valves.mitL.setAttribute('x2', (328 + (1 - mitOpen) * 12).toFixed(1));
      this.el.valves.mitL.setAttribute('y2', (280 + mitOpen * 17).toFixed(1));
      this.el.valves.mitR.setAttribute('x2', (352 - (1 - mitOpen) * 12).toFixed(1));
      this.el.valves.mitR.setAttribute('y2', (280 + mitOpen * 17).toFixed(1));

      const pulOpen = valves.pulmonary;
      const aorOpen = valves.aortic;
      this.el.valves.pulL.setAttribute('x2', (269 - pulOpen * 9.5).toFixed(1));
      this.el.valves.pulL.setAttribute('y2', (247 - pulOpen * 12).toFixed(1));
      this.el.valves.pulR.setAttribute('x2', (271 + pulOpen * 9.5).toFixed(1));
      this.el.valves.pulR.setAttribute('y2', (247 - pulOpen * 12).toFixed(1));

      this.el.valves.aorL.setAttribute('x2', (305 - aorOpen * 8.5).toFixed(1));
      this.el.valves.aorL.setAttribute('y2', (243 - aorOpen * 12).toFixed(1));
      this.el.valves.aorR.setAttribute('x2', (305 + aorOpen * 8.5).toFixed(1));
      this.el.valves.aorR.setAttribute('y2', (243 - aorOpen * 12).toFixed(1));
    }

    /**
     * Applies completely independent mechanical contraction, diastolic filling bulge,
     * and optional fibrillation tremor to each of the 4 chambers + great vessels!
     */
    _updateIndependentMechanics(chambers, vessels, timeSec) {
      const fibJitter = (fib, freq, phase) =>
        fib > 0 ? fib * 0.022 * Math.sin(timeSec * freq + phase) : 0;

      // 1. RIGHT ATRIUM (RA): squeezes inward toward tricuspid ring (262, 278)
      const raC = chambers.ra.contraction || 0;
      const raF = chambers.ra.filling || 0;
      const raFib = fibJitter(chambers.ra.fibrillation || 0, 48, 0.3);
      const raSx = 1 - raC * 0.095 + raF * 0.026 + raFib;
      const raSy = 1 - raC * 0.075 + raF * 0.022 - raFib * 0.7;
      const raLongTf = pivotTransform(262, 278, raSx, raSy, raC * 1.4);
      const raAntTf = pivotTransform(248, 272, raSx, raSy, raC * 1.4);
      this.el.unitsLong.ra.setAttribute('transform', raLongTf);
      this.el.condUnits.ra.setAttribute('transform', raLongTf);
      this.el.unitsAnt.ra.setAttribute('transform', raAntTf);

      // 2. LEFT ATRIUM (LA): squeezes inward toward mitral ring (300, 266), lags RA!
      const laC = chambers.la.contraction || 0;
      const laF = chambers.la.filling || 0;
      const laFib = fibJitter(chambers.la.fibrillation || 0, 53, 1.7);
      const laSx = 1 - laC * 0.095 + laF * 0.026 + laFib;
      const laSy = 1 - laC * 0.075 + laF * 0.022 - laFib * 0.7;
      const laLongTf = pivotTransform(300, 266, laSx, laSy, -laC * 1.4);
      const laAntTf = pivotTransform(318, 252, laSx, laSy, -laC * 1.4);
      this.el.unitsLong.la.setAttribute('transform', laLongTf);
      this.el.unitsAnt.la.setAttribute('transform', laAntTf);

      // 3. RIGHT VENTRICLE (RV): swells on RA kick, contracts inward toward pulmonary outflow
      const rvC = chambers.rv.contraction || 0;
      const rvF = chambers.rv.filling || 0;
      const rvFib = fibJitter(chambers.rv.fibrillation || 0, 56, 0.9);
      const rvSx = 1 - rvC * 0.088 + rvF * 0.034 + rvFib;
      const rvSy = 1 - rvC * 0.062 + rvF * 0.024 - rvFib * 0.85;
      const rvLongTf = pivotTransform(288, 296, rvSx, rvSy, rvC * 1.2 + rvFib * 24);
      const rvAntTf = pivotTransform(288, 294, rvSx, rvSy, rvC * 1.1 + rvFib * 24);
      this.el.unitsLong.rv.setAttribute('transform', rvLongTf);
      this.el.condUnits.rv.setAttribute('transform', rvLongTf);
      this.el.unitsAnt.rv.setAttribute('transform', rvAntTf);

      // 4. LEFT VENTRICLE (LV): swells on LA kick, thick wall contracts powerfully & lifts apex
      const lvC = chambers.lv.contraction || 0;
      const lvF = chambers.lv.filling || 0;
      const lvFib = fibJitter(chambers.lv.fibrillation || 0, 61, 2.4);
      const lvSx = 1 - lvC * 0.105 + lvF * 0.036 + lvFib;
      const lvSy = 1 - lvC * 0.078 + lvF * 0.026 - lvFib * 0.85;
      const lvLongTf = pivotTransform(306, 286, lvSx, lvSy, -lvC * 1.6 - lvFib * 26);
      const lvAntTf = pivotTransform(312, 286, lvSx, lvSy, -lvC * 1.5 - lvFib * 26);
      this.el.unitsLong.lv.setAttribute('transform', lvLongTf);
      this.el.condUnits.lv.setAttribute('transform', lvLongTf);
      this.el.unitsAnt.lv.setAttribute('transform', lvAntTf);

      // 5. GREAT VESSEL ELASTIC SYSTOLIC EXPANSION (Aorta follows LV, PA follows RV)
      if (vessels) {
        const aorScale = 1 + (vessels.aortaPulse || 0) * 0.038;
        const paScale = 1 + (vessels.paPulse || 0) * 0.04;
        this.el.vessels.aorta.setAttribute('transform', pivotTransform(298, 224, aorScale, 1 + (vessels.aortaPulse || 0) * 0.022, 0));
        const paTf = pivotTransform(270, 244, paScale, 1 + (vessels.paPulse || 0) * 0.024, 0);
        this.el.vessels.paLong.setAttribute('transform', paTf);
        this.el.vessels.paAnt.setAttribute('transform', paTf);
      }
    }

    /**
     * Derives instantaneous relative blood flow volume Q (0 = stopped, ~0.35 = gentle venous return,
     * ~0.88 = atrial contraction kick, ~1.04 = pulmonary ejection, ~1.24 = peak systemic aortic surge)
     * directly from the independent 4-chamber mechanics & 4 heart valves across all 16 rhythms.
     */
    _computeHemodynamicFlows(heartState) {
      const { chambers, valves, vessels } = heartState;
      const ra = chambers.ra;
      const la = chambers.la;
      const rv = chambers.rv;
      const lv = chambers.lv;

      const isArrest = (lv.fibrillation || 0) > 0.7 && (rv.fibrillation || 0) > 0.7;

      // 1. Systemic Aortic Ejection (LV -> Aorta, highest pressure & volume surge!)
      const aorta =
        valves.aortic > 0.05
          ? M.clamp(valves.aortic * (0.28 + 0.96 * (lv.contraction || 0)) * (1 - (lv.fibrillation || 0)), 0, 1.4)
          : 0;

      // 2. Pulmonary Artery Ejection (RV -> PA, strong surge, slightly lower pressure than Aorta)
      const pa =
        valves.pulmonary > 0.05
          ? M.clamp(valves.pulmonary * (0.24 + 0.80 * (rv.contraction || 0)) * (1 - (rv.fibrillation || 0)), 0, 1.25)
          : 0;

      // 3. Intracardiac AV Pumping Jets (Passive filling + strong Atrial Contraction Kick!)
      const triPassive = (rv.filling || 0) * 0.42;
      const triKick = (ra.contraction || 0) * 0.72 * (1 - (ra.fibrillation || 0));
      const tricuspid =
        !isArrest && valves.tricuspid > 0.12
          ? M.clamp(valves.tricuspid * (triPassive + triKick), 0, 1.1)
          : 0;

      const mitPassive = (lv.filling || 0) * 0.44;
      const mitKick = (la.contraction || 0) * 0.74 * (1 - (la.fibrillation || 0));
      const mitral =
        !isArrest && valves.mitral > 0.12
          ? M.clamp(valves.mitral * (mitPassive + mitKick), 0, 1.1)
          : 0;

      // 4. Great Vein Return (SVC, IVC -> RA; Pulmonary Veins -> LA)
      // Gentle-to-moderate continuous return: boosts during ventricular systolic suction (S-wave),
      // dips momentarily when downstream atrium contracts & raises intra-atrial pressure!
      const vBaseSvc = vessels && vessels.svcFlow !== undefined ? vessels.svcFlow : 0.42;
      const vBasePv = vessels && vessels.pvFlow !== undefined ? vessels.pvFlow : 0.42;

      const svc = isArrest
        ? 0.05
        : M.clamp(vBaseSvc * 0.62 + (rv.contraction || 0) * 0.28 - (ra.contraction || 0) * 0.26, 0.12, 0.66);
      const ivc = isArrest
        ? 0.05
        : M.clamp(vBaseSvc * 0.65 + (rv.contraction || 0) * 0.28 - (ra.contraction || 0) * 0.26, 0.12, 0.68);
      const pv = isArrest
        ? 0.05
        : M.clamp(vBasePv * 0.64 + (lv.contraction || 0) * 0.28 - (la.contraction || 0) * 0.26, 0.12, 0.68);

      return { svc, ivc, pv, tricuspid, mitral, pa, aorta };
    }

    /**
     * Animates all blood flow arrow particles along their exact anatomical vessel curves,
     * encoding instantaneous blood flow volume Q via arrow scale, double-chevron boost,
     * wake trail thickness/length, opacity, and advection speed!
     */
    _updateBloodFlows(heartState, simTimeMs, cycleDurMs) {
      const flows = this._computeHemodynamicFlows(heartState);
      this.lastFlows = flows;

      if (!this.showFlows || !this.flowStreams) return;

      // Compute smooth wrapped simulation delta so arrows glide cleanly while playing OR scrubbing,
      // and freeze cleanly at exact instantaneous flow-size fidelity when paused!
      let deltaSim = 0;
      if (typeof simTimeMs === 'number') {
        if (this.lastSimTimeMs !== null) {
          deltaSim = simTimeMs - this.lastSimTimeMs;
          if (cycleDurMs && Math.abs(deltaSim) > cycleDurMs * 0.5) {
            deltaSim = deltaSim > 0 ? deltaSim - cycleDurMs : deltaSim + cycleDurMs;
          }
          // Clamp large jump clicks so arrows don't wildly teleport
          deltaSim = M.clamp(deltaSim, -45, 45);
        }
        this.lastSimTimeMs = simTimeMs;
      }

      for (let s = 0; s < this.flowStreams.length; s++) {
        const stream = this.flowStreams[s];
        const Q = flows[stream.flowKey] || 0;

        // Advance phase proportionally to instantaneous flow rate Q!
        if (Q > 0.04 && deltaSim !== 0) {
          stream.phase = (((stream.phase + deltaSim * stream.speed * (0.3 + 1.35 * Q)) % 1) + 1) % 1;
        }

        const isVisible = Q > 0.045;
        // Scale size dramatically with blood flow volume Q (sleek 0.58x at low return -> bold 1.48x at peak aortic surge!)
        const arrowScale = stream.baseScale * (0.48 + 0.78 * M.clamp(Q, 0, 1.35));
        // Double-chevron high-volume surge indicator appears above Q > 0.60!
        const boostOpacity = M.smoothstep(0.58, 0.96, Q);
        const tailScaleX = 0.45 + 0.95 * M.clamp(Q, 0, 1.3);
        const tailWidth = (1.3 + 1.9 * M.clamp(Q, 0, 1.3)).toFixed(2);
        const baseAlpha = M.clamp(0.18 + Q * 0.82, 0, 1);

        for (let i = 0; i < stream.count; i++) {
          const p = stream.particles[i];
          if (!isVisible) {
            p.g.setAttribute('opacity', '0');
            continue;
          }

          const u = (stream.phase + i / stream.count) % 1;
          const dist = u * stream.totalLen;
          const pt = stream.guidePath.getPointAtLength(dist);
          const ptAhead = stream.guidePath.getPointAtLength(Math.min(stream.totalLen, dist + 2.5));
          const ptBehind = stream.guidePath.getPointAtLength(Math.max(0, dist - 2.5));
          const angleDeg = (Math.atan2(ptAhead.y - ptBehind.y, ptAhead.x - ptBehind.x) * 180) / Math.PI;

          // Smooth fade-in at entry & fade-out at vessel exit
          const edgeFade = M.smoothstep(0.0, 0.14, u) * (1 - M.smoothstep(0.84, 1.0, u));
          const finalOp = baseAlpha * edgeFade;

          p.g.setAttribute('opacity', finalOp.toFixed(3));
          p.g.setAttribute(
            'transform',
            `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)}) rotate(${angleDeg.toFixed(1)}) scale(${arrowScale.toFixed(3)})`
          );
          p.tail.setAttribute('transform', `scale(${tailScaleX.toFixed(2)} 1)`);
          p.tail.setAttribute('stroke-width', tailWidth);
          p.tail.setAttribute('opacity', (0.35 + 0.55 * M.clamp(Q, 0, 1)).toFixed(2));
          p.boost.setAttribute('opacity', boostOpacity.toFixed(2));
        }
      }
    }

    _updatePathologyOverlays(patho, nowSec) {
      const pEl = this.el.pathology;
      if (!pEl) return;
      const blocks = (patho && patho.blocks) || [];
      const focus = patho ? patho.ectopicFocus : null;
      const hasKent = Boolean(patho && patho.kentBundle);

      // Kent accessory pathway
      pEl.kentGroup.style.display = hasKent ? '' : 'none';

      // Conduction Block ✕ badges
      Object.keys(pEl.blocks).forEach((site) => {
        const el = pEl.blocks[site];
        if (!el) return;
        const active = blocks.indexOf(site) !== -1;
        el.style.display = active ? '' : 'none';
      });

      // AV Nodal Micro-Reentry Ring (PSVT)
      const isAvReentry = focus === 'av-reentry';
      pEl.avReentry.style.display = isAvReentry ? '' : 'none';
      if (isAvReentry) {
        pEl.avReentryRing.style.strokeDashoffset = `${(-nowSec * 90).toFixed(1)}`;
      }

      // RA Macro-Reentry Ring (Atrial Flutter)
      const isFlutter = focus === 'ra-flutter';
      pEl.raFlutter.style.display = isFlutter ? '' : 'none';
      if (isFlutter) {
        pEl.raFlutterRing.style.strokeDashoffset = `${(nowSec * 120).toFixed(1)}`;
      }

      // Atrial Fibrillation Multi-Focal Sparks
      const isAfib = focus === 'afib';
      pEl.afib.style.display = isAfib ? '' : 'none';
      if (isAfib) {
        pEl.afibSparks.forEach((dot, idx) => {
          const op = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(nowSec * (24 + idx * 5) + idx * 1.9));
          dot.setAttribute('opacity', op.toFixed(2));
        });
      }

      // LV Ectopic Focus Starburst (PVC / VT / 3rd-Degree Escape)
      const isLvFocus = focus === 'lv-ectopic' || focus === 'lv-escape';
      pEl.lvEctopic.style.display = isLvFocus ? '' : 'none';
      if (isLvFocus) {
        const r = 12 + 8 * (0.5 + 0.5 * Math.sin(nowSec * 14));
        pEl.lvEctopicRing.setAttribute('r', r.toFixed(1));
        pEl.lvEctopicRing.setAttribute('opacity', (0.95 - (r - 12) / 10).toFixed(2));
      }

      // Ventricular Fibrillation Chaotic Sparks
      const isVfib = focus === 'vfib';
      pEl.vfib.style.display = isVfib ? '' : 'none';
      if (isVfib) {
        pEl.vfibSparks.forEach((dot, idx) => {
          const op = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(nowSec * (30 + idx * 6) + idx * 2.1));
          dot.setAttribute('opacity', op.toFixed(2));
        });
      }
    }

    /**
     * Render real-time per-chamber electrophysiological, mechanical & hemodynamic blood flow state
     */
    render(heartState, simTimeMs, cycleDurMs) {
      if (!heartState) return;
      const { nodes, pathways, chambers, valves, vessels } = heartState;
      const nowSec = performance.now() * 0.001;

      // 1. Independent 4-Chamber Mechanical Animation & Vessel Pulse
      if (this.showBeat) {
        this._updateIndependentMechanics(chambers, vessels, nowSec);
      }

      // 1b. Dynamic Hemodynamic Blood Flow Arrows (scaled by real-time flow volume Q!)
      this._updateBloodFlows(heartState, simTimeMs, cycleDurMs);

      // 2. Conduction Nodes (SA & AV)
      const saInt = nodes.saNode.intensity;
      const saGlow = M.clamp(saInt + (this.hoveredChannelId === 'sa' ? 0.45 : 0), 0, 1);
      this.el.saHalo.setAttribute('opacity', (0.14 + saGlow * 0.86).toFixed(3));
      this.el.saHalo.setAttribute('r', (14 + saGlow * 14).toFixed(1));
      this.el.saCore.setAttribute('fill', saGlow > 0.4 ? '#fef08a' : '#ca8a04');

      const avInt = nodes.avNode.intensity;
      const avGlow = M.clamp(avInt + (this.hoveredChannelId === 'av' ? 0.45 : 0), 0, 1);
      this.el.avHalo.setAttribute('opacity', (0.12 + avGlow * 0.88).toFixed(3));
      this.el.avHalo.setAttribute('r', (13 + avGlow * 14).toFixed(1));
      this.el.avCore.setAttribute('fill', avGlow > 0.35 ? '#fbcfe8' : '#be185d');

      if (this.viewMode === 'anterior' && this.showConduction) {
        this.el.xraySaDot.setAttribute('opacity', (0.25 + saGlow * 0.75).toFixed(2));
        this.el.xraySaDot.setAttribute('r', (5 + saGlow * 5).toFixed(1));
        this.el.xrayAvDot.setAttribute('opacity', (0.22 + avGlow * 0.78).toFixed(2));
        this.el.xrayAvDot.setAttribute('r', (4.5 + avGlow * 5).toFixed(1));
      }

      // 3. Traveling Conduction Pathways
      this._updateWavePath('inter1', pathways.internodal);
      this._updateWavePath('inter2', pathways.internodal);
      this._updateWavePath('inter3', pathways.internodal);
      this._updateWavePath('bachmann', pathways.bachmann);
      this._updateWavePath('kent', pathways.kentBundle);
      this._updateWavePath('his', pathways.hisBundle);
      this._updateWavePath('rbb', pathways.rightBundle);
      this._updateWavePath('lbb', pathways.leftBundle);
      this._updateWavePath('purkR', pathways.purkinjeRight);
      this._updateWavePath('purkL', pathways.purkinjeLeft);

      // 3b. Pathology Visual Overlays (Blocks ✕, Kent Bypass, Reentry, Ectopic Foci)
      this._updatePathologyOverlays(heartState.pathology, nowSec);

      // 4. Independent Directional Chamber Active Highlights (Toggleable!)
      if (this.showHighlights) {
        const isAtriaHover = this.hoveredChannelId === 'atrium';
        const isVentHover = this.hoveredChannelId === 'ventricle';

        const chamberKeys = ['ra', 'la', 'rv', 'lv', 'septum'];
        chamberKeys.forEach((key) => {
          const ch = chambers[key];
          if (!ch) return;

          const directHover = this.hoveredChamberKey === key ? 0.32 : 0;
          const groupHover =
            (key === 'ra' || key === 'la') && isAtriaHover
              ? 0.22
              : (key === 'rv' || key === 'lv' || key === 'septum') && isVentHover
              ? 0.22
              : 0;
          const boost = Math.max(directHover, groupHover);

          // Update this chamber's own directional electrical wavefront gradient
          this._updateDirectionalGradient(key, ch, boost);

          // Compute overall highlight opacity (plus optional fibrillation shimmer for future AFib)
          const fibShimmer =
            ch.fibrillation > 0 ? ch.fibrillation * 0.22 * (0.5 + 0.5 * Math.sin(nowSec * 38 + key.length)) : 0;
          const op = M.clamp(ch.intensity * 0.62 + (ch.surge || 0) * 0.3 + boost + fibShimmer, 0, 0.94).toFixed(3);

          if (this.el.hlLong[key]) this.el.hlLong[key].setAttribute('opacity', op);
          if (this.el.hlAnt[key]) this.el.hlAnt[key].setAttribute('opacity', op);
        });
      }

      // 5. Independent 4 Heart Valves
      if (this.viewMode === 'longitudinal') {
        this._updateValves(valves);
      }
    }
  }

  CardioSim.HeartView = HeartView;
  CardioSim.STRUCTURE_META = STRUCTURE_META;
})(window);
