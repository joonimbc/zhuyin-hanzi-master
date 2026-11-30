// 한자 및 주음부호 터치 따라쓰기 엔진 (획순 벡터 모드 + 2,500자 전 범위 SVG 그림 오버레이 + 오프라인 윤곽선 폴백)
import { getZhuyinStrokeGuide } from '../data/zhuyinStrokeData.js';
import { getCharacterVisualScene } from './visualSceneEngine.js';

const memoryStrokeCache = new Map();

/**
 * 한자 및 주음부호 획순 데이터(strokes SVG 경로 + medians 중심선 좌표) 로드
 * - 주음부호 37자: 내장 표준 필순 벡터 데이터 즉시 반환
 * - 한자: 메모리 캐시 -> 로컬 서버 캐시 프록시 -> jsDelivr CDN -> 실패 시 null (윤곽선 폴백)
 */
export async function loadCharacterStrokeData(char) {
  if (!char) return null;
  if (memoryStrokeCache.has(char)) {
    return memoryStrokeCache.get(char);
  }

  const zhuyinGuide = getZhuyinStrokeGuide(char);
  if (zhuyinGuide) {
    memoryStrokeCache.set(char, zhuyinGuide);
    return zhuyinGuide;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2400);

  const isLocalServer =
    location.hostname === 'localhost' || location.hostname === '127.0.0.1';

  if (isLocalServer) {
    try {
      const localRes = await fetch(`./api/stroke-data?char=${encodeURIComponent(char)}`, {
        signal: controller.signal
      });
      if (localRes.ok) {
        const data = await localRes.json();
        if (data && Array.isArray(data.strokes) && Array.isArray(data.medians)) {
          clearTimeout(timeout);
          memoryStrokeCache.set(char, data);
          return data;
        }
      }
    } catch {
      // 로컬 프록시 실패 시 CDN 직접 요청으로 폴백
    }
  }

  try {
    const cdnUrl = `https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/${encodeURIComponent(char)}.json`;
    const cdnRes = await fetch(cdnUrl, { signal: controller.signal });
    clearTimeout(timeout);
    if (cdnRes.ok) {
      const data = await cdnRes.json();
      if (data && Array.isArray(data.strokes) && Array.isArray(data.medians)) {
        memoryStrokeCache.set(char, data);
        return data;
      }
    }
  } catch {
    clearTimeout(timeout);
  }

  memoryStrokeCache.set(char, null);
  return null;
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function polylineLength(pts) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += dist(pts[i - 1], pts[i]);
  }
  return total;
}

function pointToSegmentDist(p, v, w) {
  const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
  if (l2 === 0) return dist(p, v);
  let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
  t = Math.max(0, Math.min(1, t));
  return dist(p, { x: v.x + t * (w.x - v.x), y: v.y + t * (w.y - v.y) });
}

function pointToPolylineDist(p, poly) {
  let minD = Infinity;
  for (let i = 1; i < poly.length; i++) {
    const d = pointToSegmentDist(p, poly[i - 1], poly[i]);
    if (d < minD) minD = d;
  }
  return minD === Infinity ? dist(p, poly[0]) : minD;
}

/**
 * 상·하 50:50 학습 뷰 하단에 마운트되는 한자/주음 터치 따라쓰기 패드 컨트롤러
 */
export class StrokeTracePad {
  constructor({
    container,
    char,
    expectedStrokes = 1,
    showGhost = true,
    showHintMarker = true,
    showPictogram = true,
    onProgress,
    onComplete,
    onMistake
  }) {
    this.container = container;
    this.char = char;
    this.expectedStrokes = expectedStrokes || 1;
    this.showGhost = showGhost;
    this.showHintMarker = showHintMarker;
    this.showPictogram = showPictogram;
    const code = char ? char.codePointAt(0) || 0 : 0;
    const isZhuyin = code >= 0x3100 && code <= 0x312f;
    this.visualScene = !isZhuyin && char ? getCharacterVisualScene(char) : null;
    this.onProgress = onProgress;
    this.onComplete = onComplete;
    this.onMistake = onMistake;

    this.strokeData = null; // { strokes, medians } or null (fallback)
    this.currentStrokeIdx = 0;
    this.mistakeStreak = 0;
    this.completed = false;
    this.animatingDemo = false;
    this.demoTimers = [];
    this.fallbackDrawnPaths = [];

    this.isDrawing = false;
    this.userPoints = [];
    this.destroyed = false;

    this._initDom();
    this._loadAndRender();
  }

  _initDom() {
    this.container.innerHTML = `
      <div class="trace-pad-box">
        <svg class="trace-grid-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line x1="50" y1="0" x2="50" y2="100" stroke="#e2e8f0" stroke-width="0.7" stroke-dasharray="2.5,2.5" />
          <line x1="0" y1="50" x2="100" y2="50" stroke="#e2e8f0" stroke-width="0.7" stroke-dasharray="2.5,2.5" />
          <line x1="0" y1="0" x2="100" y2="100" stroke="#f1f5f9" stroke-width="0.6" stroke-dasharray="2,3" />
          <line x1="100" y1="0" x2="0" y2="100" stroke="#f1f5f9" stroke-width="0.6" stroke-dasharray="2,3" />
        </svg>
        <svg class="trace-pictogram-svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true"></svg>
        <svg class="trace-strokes-svg" viewBox="0 0 1024 1024" aria-hidden="true">
          <g class="ghost-group" transform="scale(1, -1) translate(0, -900)"></g>
          <g class="done-group" transform="scale(1, -1) translate(0, -900)"></g>
          <g class="hint-group"></g>
        </svg>
        <canvas class="trace-fallback-canvas"></canvas>
        <canvas class="trace-ink-canvas"></canvas>
      </div>
    `;

    this.padBox = this.container.querySelector('.trace-pad-box');
    this.pictogramSvg = this.container.querySelector('.trace-pictogram-svg');
    this.ghostGroup = this.container.querySelector('.ghost-group');
    this.doneGroup = this.container.querySelector('.done-group');
    this.hintGroup = this.container.querySelector('.hint-group');
    this.fallbackCanvas = this.container.querySelector('.trace-fallback-canvas');
    this.inkCanvas = this.container.querySelector('.trace-ink-canvas');

    this._renderPictogramLayer();
    this._resizeObserver = new ResizeObserver(() => this._syncCanvasSize());
    this._resizeObserver.observe(this.padBox);
    this._syncCanvasSize();
    this._bindPointerEvents();
  }

  _renderPictogramLayer() {
    if (!this.pictogramSvg) return;
    if (this.visualScene && this.showPictogram) {
      this.pictogramSvg.innerHTML = this.visualScene.padSvg;
      this.pictogramSvg.style.opacity = this.showGhost ? '0.9' : '0.55';
    } else {
      this.pictogramSvg.innerHTML = '';
      this.pictogramSvg.style.opacity = '0';
    }
  }

  _syncCanvasSize() {
    if (this.destroyed || !this.padBox) return;
    const rect = this.padBox.getBoundingClientRect();
    const size = Math.max(180, Math.floor(Math.min(rect.width, rect.height)));
    const dpr = window.devicePixelRatio || 1;

    this.logicalSize = size;
    for (const cvs of [this.fallbackCanvas, this.inkCanvas]) {
      cvs.width = size * dpr;
      cvs.height = size * dpr;
      const ctx = cvs.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    if (!this.strokeData) {
      this._renderFallbackScene();
    }
  }

  async _loadAndRender() {
    const data = await loadCharacterStrokeData(this.char);
    if (this.destroyed) return;
    this.strokeData = data;
    if (data) {
      this.expectedStrokes = data.strokes.length;
      this.fallbackCanvas.style.display = 'none';
      this._renderVectorScene();
    } else {
      this.fallbackCanvas.style.display = 'block';
      this._buildSilhouetteMask();
      this._renderFallbackScene();
    }
    this._emitProgress();
  }

  _emitProgress(customHint = '') {
    if (this.onProgress) {
      this.onProgress({
        current: this.currentStrokeIdx,
        total: this.expectedStrokes,
        completed: this.completed,
        hasVectorOrder: Boolean(this.strokeData),
        steps: this.strokeData?.steps || null,
        hint: customHint
      });
    }
  }

  // 데이터 좌표 (x, y) -> 0..1024 SVG 화면 좌표 변환
  _toSvgScreenPt([x, y]) {
    if (this.strokeData?.isDirectScreenCoords) {
      return { x, y };
    }
    return { x, y: 900 - y };
  }

  // 0..1024 좌표를 현재 캔버스 픽셀 좌표로 변환
  _toCanvasPt([x, y]) {
    const s = this.logicalSize || 240;
    const screenY = this.strokeData?.isDirectScreenCoords ? y : 900 - y;
    return {
      x: (x / 1024) * s,
      y: (screenY / 1024) * s
    };
  }

  _renderStrokeElement(d, color, extraClass = '') {
    if (this.strokeData?.isDirectScreenCoords) {
      return `<path d="${d}" fill="none" stroke="${color}" stroke-width="78" stroke-linecap="round" stroke-linejoin="round" class="${extraClass}" />`;
    }
    return `<path d="${d}" fill="${color}" class="${extraClass}" />`;
  }

  _renderVectorScene(highlightHint = false, overrideHintIdx = null) {
    if (!this.strokeData) return;
    const { strokes, medians, isDirectScreenCoords } = this.strokeData;

    const groupTransform = isDirectScreenCoords ? '' : 'scale(1, -1) translate(0, -900)';
    this.ghostGroup.setAttribute('transform', groupTransform);
    this.doneGroup.setAttribute('transform', groupTransform);

    const activeIdx = overrideHintIdx !== null ? overrideHintIdx : this.currentStrokeIdx;

    // 1. 약한 밑그림(Ghost) 렌더링
    if (this.showGhost) {
      if (isDirectScreenCoords) {
        // 주음부호 37자는 위쪽 표시 글자와 100% 동일한 실제 서체 글리프를 밑그림으로 사용
        const escapedChar = String(this.char || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const fillCol = this.completed ? '#1e1b4b' : '#cbd5e1';
        this.ghostGroup.innerHTML = `<text x="512" y="532" text-anchor="middle" dominant-baseline="central" font-size="740" font-weight="500" font-family="'BiauKai', 'DFKai-SB', 'Kaiti TC', 'STKaiti', 'PingFang TC', 'Noto Sans TC', serif" fill="${fillCol}">${escapedChar}</text>`;
      } else {
        this.ghostGroup.innerHTML = strokes
          .map((d, idx) => {
            const isCurrent = (!this.completed || overrideHintIdx !== null) && idx === activeIdx;
            const color = isCurrent && (this.showHintMarker || highlightHint) ? '#c7d2fe' : '#e2e8f0';
            return this._renderStrokeElement(d, color);
          })
          .join('');
      }
    } else {
      this.ghostGroup.innerHTML = '';
    }

    // 2. 이미 완료한 획(짙은 먹색) 렌더링
    if (isDirectScreenCoords) {
      // 주음부호는 완료 시 실제 글리프가 진한 먹색으로 완성되므로, 진행 중에는 반투명 가이드만 표시
      this.doneGroup.innerHTML = this.completed
        ? ''
        : strokes
            .slice(0, this.currentStrokeIdx)
            .map((d) => `<path d="${d}" fill="none" stroke="rgba(30, 27, 75, 0.35)" stroke-width="58" stroke-linecap="round" stroke-linejoin="round" class="stroke-pop" />`)
            .join('');
    } else {
      this.doneGroup.innerHTML = strokes
        .slice(0, this.currentStrokeIdx)
        .map((d) => this._renderStrokeElement(d, '#1e1b4b', 'stroke-pop'))
        .join('');
    }

    // 3. 현재 써야 할 획의 시작점 번호 & 방향 가이드선
    this.hintGroup.innerHTML = '';
    const shouldShowGuide =
      overrideHintIdx !== null || (!this.completed && activeIdx < medians.length && (this.showHintMarker || highlightHint));

    if (shouldShowGuide && activeIdx < medians.length) {
      const med = medians[activeIdx].map((pt) => this._toSvgScreenPt(pt));
      if (med.length >= 2) {
        const start = med[0];
        const end = med[med.length - 1];
        const pathPoints = med.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

        const prev = med[Math.max(0, med.length - 2)];
        const angle = (Math.atan2(end.y - prev.y, end.x - prev.x) * 180) / Math.PI;

        this.hintGroup.innerHTML = `
          <path d="${pathPoints}" fill="none" stroke="${highlightHint ? '#f59e0b' : '#4f46e5'}"
                stroke-width="${highlightHint ? '20' : '13'}" stroke-linecap="round" stroke-linejoin="round"
                stroke-dasharray="22,20" opacity="${highlightHint ? '0.96' : '0.72'}" />
          <polygon points="-24,-17 15,0 -24,17" fill="${highlightHint ? '#f59e0b' : '#4f46e5'}"
                   opacity="0.9" transform="translate(${end.x.toFixed(1)}, ${end.y.toFixed(1)}) rotate(${angle.toFixed(1)})" />
          <circle cx="${start.x.toFixed(1)}" cy="${start.y.toFixed(1)}" r="36"
                  fill="${highlightHint ? '#f59e0b' : '#4f46e5'}" stroke="#ffffff" stroke-width="8" />
          <text x="${start.x.toFixed(1)}" y="${(start.y + 13).toFixed(1)}"
                text-anchor="middle" fill="#ffffff" font-size="38" font-weight="900" font-family="sans-serif">
            ${activeIdx + 1}
          </text>
        `;
      }
    }
  }

  // === 오프라인 / 주음부호 윤곽선 폴백 렌더러 (실제 글자 모양 커버리지 측정) ===
  _buildSilhouetteMask() {
    const s = 240;
    const off = document.createElement('canvas');
    off.width = s;
    off.height = s;
    const octx = off.getContext('2d');
    octx.clearRect(0, 0, s, s);
    octx.fillStyle = '#000';
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.font = `800 ${Math.round(s * 0.72)}px 'AR PL KaitiM Big5', 'PingFang TC', 'Noto Sans TC', sans-serif`;
    octx.fillText(this.char, s / 2, s / 2 + s * 0.03);
    this.maskData = octx.getImageData(0, 0, s, s).data;
    this.maskSize = s;

    let glyphPx = 0;
    for (let i = 3; i < this.maskData.length; i += 4) {
      if (this.maskData[i] > 80) glyphPx += 1;
    }
    this.totalGlyphPixels = Math.max(1, glyphPx);

    this.coverageCanvas = document.createElement('canvas');
    this.coverageCanvas.width = s;
    this.coverageCanvas.height = s;
  }

  _computeSilhouetteCoverage() {
    if (!this.maskData || !this.coverageCanvas) return 0;
    const s = this.maskSize;
    const scale = s / (this.logicalSize || 240);
    const cctx = this.coverageCanvas.getContext('2d');
    cctx.clearRect(0, 0, s, s);
    cctx.lineCap = 'round';
    cctx.lineJoin = 'round';
    cctx.strokeStyle = '#000';
    cctx.lineWidth = 30;

    for (const path of this.fallbackDrawnPaths) {
      if (path.length < 2) continue;
      cctx.beginPath();
      cctx.moveTo(path[0].x * scale, path[0].y * scale);
      for (let i = 1; i < path.length; i++) {
        cctx.lineTo(path[i].x * scale, path[i].y * scale);
      }
      cctx.stroke();
    }

    const covData = cctx.getImageData(0, 0, s, s).data;
    let covered = 0;
    for (let i = 3; i < this.maskData.length; i += 4) {
      if (this.maskData[i] > 80 && covData[i] > 80) {
        covered += 1;
      }
    }
    return covered / this.totalGlyphPixels;
  }

  _isPointNearSilhouette(pt) {
    if (!this.maskData) return true;
    const scale = this.maskSize / (this.logicalSize || 240);
    const cx = Math.round(pt.x * scale);
    const cy = Math.round(pt.y * scale);
    const r = 12; // 터치 여유 반경
    for (let dy = -r; dy <= r; dy += 4) {
      for (let dx = -r; dx <= r; dx += 4) {
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < this.maskSize && y >= 0 && y < this.maskSize) {
          const alpha = this.maskData[(y * this.maskSize + x) * 4 + 3];
          if (alpha > 40) return true;
        }
      }
    }
    return false;
  }

  _renderFallbackScene() {
    const ctx = this.fallbackCanvas.getContext('2d');
    const s = this.logicalSize || 240;
    ctx.clearRect(0, 0, s, s);

    // 1. 약한 밑그림
    if (this.showGhost) {
      ctx.save();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.30)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.round(s * 0.74)}px 'AR PL KaitiM Big5', 'PingFang TC', 'Noto Sans TC', sans-serif`;
      ctx.fillText(this.char, s / 2, s / 2 + s * 0.03);
      ctx.restore();
    }

    // 2. 완료된 사용자 획 렌더링
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = Math.max(10, s * 0.055);
    for (const path of this.fallbackDrawnPaths) {
      if (path.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(path[0].x, path[0].y);
      for (let i = 1; i < path.length; i++) {
        ctx.lineTo(path[i].x, path[i].y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  _bindPointerEvents() {
    const getPos = (e) => {
      const rect = this.inkCanvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    };

    this.inkCanvas.addEventListener('pointerdown', (e) => {
      if (this.completed || this.animatingDemo) return;
      e.preventDefault();
      this.inkCanvas.setPointerCapture(e.pointerId);
      this.isDrawing = true;
      this.userPoints = [getPos(e)];
      this._drawLiveInk();
    });

    this.inkCanvas.addEventListener('pointermove', (e) => {
      if (!this.isDrawing) return;
      e.preventDefault();
      const pt = getPos(e);
      const last = this.userPoints[this.userPoints.length - 1];
      if (!last || dist(last, pt) >= 2.5) {
        this.userPoints.push(pt);
        this._drawLiveInk();
      }
    });

    const finishStroke = (e) => {
      if (!this.isDrawing) return;
      e.preventDefault();
      this.isDrawing = false;
      this._clearLiveInk();
      this._evaluateUserStroke(this.userPoints);
      this.userPoints = [];
    };

    this.inkCanvas.addEventListener('pointerup', finishStroke);
    this.inkCanvas.addEventListener('pointercancel', finishStroke);
  }

  _drawLiveInk() {
    const ctx = this.inkCanvas.getContext('2d');
    const s = this.logicalSize || 240;
    ctx.clearRect(0, 0, s, s);
    if (this.userPoints.length < 1) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = Math.max(9, s * 0.05);

    ctx.beginPath();
    ctx.moveTo(this.userPoints[0].x, this.userPoints[0].y);
    if (this.userPoints.length === 1) {
      ctx.lineTo(this.userPoints[0].x + 0.5, this.userPoints[0].y + 0.5);
    } else {
      for (let i = 1; i < this.userPoints.length; i++) {
        ctx.lineTo(this.userPoints[i].x, this.userPoints[i].y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  _clearLiveInk() {
    const ctx = this.inkCanvas.getContext('2d');
    const s = this.logicalSize || 240;
    ctx.clearRect(0, 0, s, s);
  }

  _evaluateUserStroke(pts) {
    const s = this.logicalSize || 240;
    const uLen = polylineLength(pts);

    // 너무 짧은 터치(단순 탭)는 무시
    if (pts.length < 2 || uLen < s * 0.045) {
      return;
    }

    // 1) 정밀 벡터 획순 모드 검증
    if (this.strokeData) {
      const targetMedian = this.strokeData.medians[this.currentStrokeIdx].map((p) => this._toCanvasPt(p));
      const mStart = targetMedian[0];
      const mEnd = targetMedian[targetMedian.length - 1];
      const uStart = pts[0];
      const uEnd = pts[pts.length - 1];
      const mLen = Math.max(12, polylineLength(targetMedian));

      const startDist = dist(uStart, mStart);
      const endDist = dist(uEnd, mEnd);
      const revStartDist = dist(uStart, mEnd);

      // 획 방향 검사 (거꾸로 그었는지 확인)
      const dxM = mEnd.x - mStart.x;
      const dyM = mEnd.y - mStart.y;
      const dxU = uEnd.x - uStart.x;
      const dyU = uEnd.y - uStart.y;
      const chordM = Math.hypot(dxM, dyM);
      const chordU = Math.hypot(dxU, dyU);
      const cosSim =
        chordM > s * 0.07 && chordU > s * 0.05
          ? (dxM * dxU + dyM * dyU) / (chordM * chordU)
          : 1;

      // 중심선 평균 이탈 거리 계산
      let sumD = 0;
      const step = Math.max(1, Math.floor(pts.length / 12));
      let count = 0;
      for (let i = 0; i < pts.length; i += step) {
        sumD += pointToPolylineDist(pts[i], targetMedian);
        count += 1;
      }
      const avgDist = sumD / Math.max(1, count);

      const startOk = startDist <= s * 0.27;
      const endOk = endDist <= s * 0.30;
      const dirOk = cosSim >= 0.05;
      const shapeOk = avgDist <= s * 0.17 && uLen >= mLen * 0.36 && uLen <= mLen * 2.5;

      if (startOk && endOk && dirOk && shapeOk) {
        this.mistakeStreak = 0;
        this.currentStrokeIdx += 1;
        if (this.currentStrokeIdx >= this.expectedStrokes) {
          this.completed = true;
          this._renderVectorScene(false);
          this._emitProgress('🎉 모든 획을 정확한 순서로 완성했습니다!');
          if (this.onComplete) this.onComplete();
        } else {
          this._renderVectorScene(false);
          this._emitProgress(`${this.currentStrokeIdx}획 성공! 다음 ${this.currentStrokeIdx + 1}번째 획을 그어보세요.`);
        }
      } else {
        this.mistakeStreak += 1;
        let reason = `${this.currentStrokeIdx + 1}번째 획 위치를 확인해보세요!`;
        if (!dirOk || (revStartDist < s * 0.16 && startDist > s * 0.22)) {
          reason = `획 방향이 반대예요! ①번 시작점에서 화살표 방향으로 그어주세요.`;
        } else if (!startOk) {
          reason = `${this.currentStrokeIdx + 1}번째 획 시작점(번호 원)에서 출발해보세요!`;
        } else if (uLen < mLen * 0.36) {
          reason = `획을 끝까지 조금 더 길게 그어주세요!`;
        }
        this._renderVectorScene(true);
        this._emitProgress(reason);
        if (this.onMistake) this.onMistake(reason);
      }
      return;
    }

    // 2) 오프라인/주음부호 윤곽선 폴백 검증
    const hitCount = pts.filter((p) => this._isPointNearSilhouette(p)).length;
    const hitRatio = hitCount / pts.length;

    if (hitRatio < 0.45) {
      const msg = '약하게 표시된 글자 모양 위를 정확히 따라 그어보세요!';
      this._emitProgress(msg);
      if (this.onMistake) this.onMistake(msg);
      return;
    }

    this.fallbackDrawnPaths.push(pts);
    this.currentStrokeIdx += 1;
    this._renderFallbackScene();

    const coverage = this._computeSilhouetteCoverage();
    const pct = Math.min(100, Math.round((coverage / 0.70) * 100));

    if (coverage >= 0.70) {
      this.completed = true;
      this._emitProgress('🎉 글자 모양을 끝까지 정확하게 따라 썼습니다!');
      if (this.onComplete) this.onComplete();
    } else {
      this._emitProgress(`모양 따라쓰기 ${pct}% 진행 중 — 남은 연한 획도 마저 따라 그어보세요!`);
    }
  }

  /**
   * 현재 막힌 한 획의 가이드 강조 표시
   */
  pulseCurrentStrokeHint() {
    if (this.completed) return;
    if (this.strokeData) {
      this._renderVectorScene(true);
      this._emitProgress(`💡 ${this.currentStrokeIdx + 1}번째 획 시작점(${this.currentStrokeIdx + 1})에서 점선을 따라 그어보세요!`);
    } else {
      this.showGhost = true;
      this._renderFallbackScene();
      this._emitProgress('💡 밑그림을 잠시 표시했습니다. 모양을 보고 따라 써보세요!');
    }
  }

  /**
   * 특정 획 번호(idx)를 패드에 강조 미리보기
   */
  previewStrokeAt(idx) {
    if (!this.strokeData || idx < 0 || idx >= this.expectedStrokes) return;
    this._renderVectorScene(true, idx);
    const stepDesc = this.strokeData.steps?.[idx] || `${idx + 1}번째 획 경로입니다.`;
    this._emitProgress(`💡 ${stepDesc}`);
  }

  /**
   * 전체 획순 시범 애니메이션 재생
   */
  playStrokeOrderDemo() {
    if (!this.strokeData) {
      this.pulseCurrentStrokeHint();
      return;
    }
    this._clearTimers();
    this.animatingDemo = true;
    const savedIdx = this.currentStrokeIdx;
    const savedDone = this.completed;

    this.doneGroup.innerHTML = '';
    this.hintGroup.innerHTML = '';

    this.strokeData.strokes.forEach((d, idx) => {
      const t = setTimeout(() => {
        if (this.destroyed) return;
        this._renderVectorScene(true, idx);
        this.doneGroup.innerHTML = this.strokeData.strokes
          .slice(0, idx + 1)
          .map((pathStr) => this._renderStrokeElement(pathStr, '#4f46e5', 'stroke-pop'))
          .join('');
        const stepNote = this.strokeData.steps?.[idx] || `${idx + 1} / ${this.expectedStrokes}획`;
        this._emitProgress(`▶️ 획순 시범: ${stepNote}`);
      }, idx * 580);
      this.demoTimers.push(t);
    });

    const endTimer = setTimeout(() => {
      if (this.destroyed) return;
      this.animatingDemo = false;
      this.currentStrokeIdx = savedIdx;
      this.completed = savedDone;
      this._renderVectorScene(false);
      this._emitProgress('시범을 확인했으니 번호 순서대로 따라 써보세요!');
    }, this.strokeData.strokes.length * 580 + 650);
    this.demoTimers.push(endTimer);
  }

  setOptions({ showGhost, showHintMarker, showPictogram }) {
    if (typeof showGhost === 'boolean') this.showGhost = showGhost;
    if (typeof showHintMarker === 'boolean') this.showHintMarker = showHintMarker;
    if (typeof showPictogram === 'boolean') this.showPictogram = showPictogram;
    this._renderPictogramLayer();
    if (this.strokeData) this._renderVectorScene(false);
    else this._renderFallbackScene();
  }

  reset() {
    this._clearTimers();
    this.animatingDemo = false;
    this.currentStrokeIdx = 0;
    this.completed = false;
    this.mistakeStreak = 0;
    this.fallbackDrawnPaths = [];
    this._clearLiveInk();
    if (this.strokeData) this._renderVectorScene(false);
    else this._renderFallbackScene();
    this._emitProgress('처음부터 다시 순서대로 써보세요!');
  }

  _clearTimers() {
    this.demoTimers.forEach((t) => clearTimeout(t));
    this.demoTimers = [];
  }

  destroy() {
    this.destroyed = true;
    this._clearTimers();
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
    }
  }
}
