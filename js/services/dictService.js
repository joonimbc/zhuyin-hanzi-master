// 무AI 초고속 양방향 주음·한자 사전 색인(방안 A) 및 로컬 손글씨 필기 인식 엔진(방안 B)
import { ZHUYIN_SYMBOLS, parseZhuyinSyllable, getSymbolInfo } from '../data/zhuyinData.js';
import { getZhuyinStrokeGuide } from '../data/zhuyinStrokeData.js';
import { HW_DIM, HW_CHARS, HW_STROKES, HW_FEATURES_B64 } from '../data/handwritingIndex.js';

let dictIndex = null;
let hwMatrix = null;
let hwNorms = null;

function stripPinyinTone(py) {
  return String(py || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ü/g, 'v')
    .toLowerCase();
}

/**
 * 2,500+ 한자 배열로부터 정방향(번체·간체) 및 역방향(주음 성조포함·성조무관) 해시 색인 구축
 */
export function buildDictionaryIndex(allHanzi) {
  const byTrad = new Map();
  const bySimp = new Map();
  const byExactZhuyin = new Map();
  const byTonelessZhuyin = new Map();

  for (const item of allHanzi) {
    byTrad.set(item.trad, item);

    if (!bySimp.has(item.simp)) bySimp.set(item.simp, []);
    bySimp.get(item.simp).push(item);

    const zy = item.zhuyin.trim();
    if (!byExactZhuyin.has(zy)) byExactZhuyin.set(zy, []);
    byExactZhuyin.get(zy).push(item);

    const parsed = parseZhuyinSyllable(zy);
    const toneless = parsed.phonetic;
    if (toneless) {
      if (!byTonelessZhuyin.has(toneless)) byTonelessZhuyin.set(toneless, []);
      byTonelessZhuyin.get(toneless).push({ item, toneNumber: parsed.toneNumber });
    }
  }

  // 성조순(1성 -> 2성 -> 3성 -> 4성 -> 경성) 및 빈도/ID순 정렬
  for (const list of byTonelessZhuyin.values()) {
    list.sort((a, b) => a.toneNumber - b.toneNumber || a.item.id - b.item.id);
  }

  dictIndex = {
    allHanzi,
    byTrad,
    bySimp,
    byExactZhuyin,
    byTonelessZhuyin
  };
  return dictIndex;
}

function isZhuyinChar(ch) {
  const code = ch.codePointAt(0) || 0;
  return (code >= 0x3105 && code <= 0x312f) || ch === 'ˊ' || ch === 'ˇ' || ch === 'ˋ' || ch === '˙' || ch === 'ˉ';
}

function isCjkHanzi(ch) {
  const code = ch.codePointAt(0) || 0;
  return (code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf);
}

/**
 * 주음부호만 입력하든, 한자(번체·간체·단어·문장)만 입력하든, 한국어 뜻/병음을 입력하든 즉시 결과 반환
 */
export function queryLocalDictionary(rawQuery, allHanzi) {
  if (!dictIndex || dictIndex.allHanzi.length !== allHanzi.length) {
    buildDictionaryIndex(allHanzi);
  }

  const q = String(rawQuery || '').trim();
  if (!q) {
    return { mode: 'empty', query: '', symbolHit: null, sentenceBreakdown: null, results: [] };
  }

  const chars = Array.from(q);
  const hasZhuyin = chars.some(isZhuyinChar);
  const cjkChars = chars.filter(isCjkHanzi);

  // 1) 주음부호 입력 검색 (예: "ㄅ", "ㄒㄩㄝ", "ㄒㄩㄝˊ")
  if (hasZhuyin) {
    const compactZy = q.replace(/\s+/g, '');
    const symbolHit = compactZy.length === 1 ? getSymbolInfo(compactZy) : null;

    const hasExplicitTone = /[ˊˇˋ˙ˉ]/.test(compactZy);
    const parsed = parseZhuyinSyllable(compactZy);
    const cleanTarget = compactZy.replace('ˉ', '');

    let results = [];
    if (hasExplicitTone) {
      results = [...(dictIndex.byExactZhuyin.get(cleanTarget) || [])];
    } else if (parsed.phonetic) {
      // 성조를 안 적었으면 1~4성·경성 한자를 모두 성조순으로 묶어 반환!
      const exactToneless = (dictIndex.byTonelessZhuyin.get(parsed.phonetic) || []).map((x) => x.item);
      results = [...exactToneless];

      // 만약 성모만 눌렀거나 일부만 입력 중(예: "ㄒ" 또는 "ㄒㄩ")이면 전방 일치 한자도 추가 추천
      if (results.length < 30) {
        const seen = new Set(results.map((r) => r.id));
        for (const [phon, arr] of dictIndex.byTonelessZhuyin.entries()) {
          if (phon.startsWith(parsed.phonetic) && phon !== parsed.phonetic) {
            for (const { item } of arr) {
              if (!seen.has(item.id)) {
                seen.add(item.id);
                results.push(item);
                if (results.length >= 60) break;
              }
            }
          }
          if (results.length >= 60) break;
        }
      }
    }

    return {
      mode: 'zhuyin',
      query: q,
      hasExplicitTone,
      symbolHit,
      sentenceBreakdown: null,
      results: results.slice(0, 80)
    };
  }

  // 2) 한자(번체·간체·단어·문장) 입력 검색 (예: "學", "学", "學校", "我愛臺灣")
  if (cjkChars.length > 0) {
    const matchedItems = [];
    const seenIds = new Set();
    const breakdown = [];

    for (const ch of cjkChars) {
      const tradHit = dictIndex.byTrad.get(ch);
      const simpHits = dictIndex.bySimp.get(ch) || [];
      const primary = tradHit || simpHits[0] || null;

      breakdown.push({
        inputChar: ch,
        entry: primary
      });

      if (tradHit && !seenIds.has(tradHit.id)) {
        seenIds.add(tradHit.id);
        matchedItems.push(tradHit);
      }
      for (const sh of simpHits) {
        if (!seenIds.has(sh.id)) {
          seenIds.add(sh.id);
          matchedItems.push(sh);
        }
      }
    }

    // 활용 단어에 해당 한자가 포함된 연관 단어도 보강
    if (cjkChars.length === 1 && matchedItems.length < 20) {
      const targetCh = cjkChars[0];
      for (const h of allHanzi) {
        if (!seenIds.has(h.id) && h.word && h.word.includes(targetCh)) {
          seenIds.add(h.id);
          matchedItems.push(h);
          if (matchedItems.length >= 24) break;
        }
      }
    }

    return {
      mode: 'hanzi',
      query: q,
      symbolHit: null,
      sentenceBreakdown: cjkChars.length >= 1 ? breakdown : null,
      results: matchedItems
    };
  }

  // 3) 한국어 뜻·훈음 또는 알파벳 병음 검색 (예: "배우다", "배울 학", "학교", "xue")
  const lower = q.toLowerCase();
  const exactMatches = [];
  const partialMatches = [];

  for (const h of allHanzi) {
    const pyPlain = stripPinyinTone(h.pinyin);
    const hun = h.korHunEum || '';
    const mean = h.meaning || '';
    const wMean = h.wordMeaning || '';

    if (
      hun === q ||
      hun.endsWith(` ${q}`) ||
      pyPlain === lower ||
      h.pinyin.toLowerCase() === lower ||
      wMean === q
    ) {
      exactMatches.push(h);
    } else if (
      hun.includes(q) ||
      mean.includes(q) ||
      wMean.includes(q) ||
      (lower.length >= 2 && pyPlain.startsWith(lower))
    ) {
      partialMatches.push(h);
    }
  }

  return {
    mode: 'text',
    query: q,
    symbolHit: null,
    sentenceBreakdown: null,
    results: [...exactMatches, ...partialMatches].slice(0, 60)
  };
}

// ============================================================================
// 무AI 로컬 손글씨 필기 인식기 (방안 B — 6x6 밀도 + 4x4x4 방향 히스토그램 + 획수 가중치)
// ============================================================================
function ensureHwIndexDecoded() {
  if (hwMatrix) return;
  const binStr = atob(HW_FEATURES_B64);
  const count = HW_CHARS.length;
  hwMatrix = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    hwMatrix[i] = binStr.charCodeAt(i);
  }
  hwNorms = new Float32Array(count);
  for (let idx = 0; idx < count; idx++) {
    let sumSq = 0;
    const base = idx * HW_DIM;
    for (let d = 0; d < HW_DIM; d++) {
      const v = hwMatrix[base + d];
      sumSq += v * v;
    }
    hwNorms[idx] = Math.sqrt(sumSq) || 1;
  }
}

function extractQueryFeatureFromStrokes(strokesPolylines, canvasSize) {
  const S = 64;
  const off = document.createElement('canvas');
  off.width = S;
  off.height = S;
  const ctx = off.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  const scaleTo64 = S / Math.max(1, canvasSize);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const poly of strokesPolylines) {
    if (!poly || !poly.length) continue;
    ctx.beginPath();
    ctx.moveTo(poly[0].x * scaleTo64, poly[0].y * scaleTo64);
    if (poly.length === 1) {
      ctx.lineTo(poly[0].x * scaleTo64 + 0.5, poly[0].y * scaleTo64 + 0.5);
    } else {
      for (let i = 1; i < poly.length; i++) {
        ctx.lineTo(poly[i].x * scaleTo64, poly[i].y * scaleTo64);
      }
    }
    ctx.stroke();
  }

  const img = ctx.getImageData(0, 0, S, S).data;
  let minX = S, maxX = -1, minY = S, maxY = -1;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const a = img[(y * S + x) * 4 + 3] / 255;
      if (a > 0.2) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX) return null;

  const G = 32;
  const bw = Math.max(1, maxX - minX + 1);
  const bh = Math.max(1, maxY - minY + 1);
  const span = Math.max(bw, bh, S * 0.18);
  const normScale = 26.0 / span;
  const cx = (minX + maxX) / 2.0;
  const cy = (minY + maxY) / 2.0;

  const norm = Array.from({ length: G }, () => new Float32Array(G));
  for (let ny = 0; ny < G; ny++) {
    const sy = Math.round((ny - 15.5) / normScale + cy);
    if (sy >= 0 && sy < S) {
      for (let nx = 0; nx < G; nx++) {
        const sx = Math.round((nx - 15.5) / normScale + cx);
        if (sx >= 0 && sx < S) {
          norm[ny][nx] = img[(sy * S + sx) * 4 + 3] / 255 > 0.25 ? 1.0 : 0.0;
        }
      }
    }
  }

  // 3x3 blur
  const blur = Array.from({ length: G }, () => new Float32Array(G));
  for (let y = 0; y < G; y++) {
    for (let x = 0; x < G; x++) {
      let s = 0, cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const yy = y + dy, xx = x + dx;
          if (yy >= 0 && yy < G && xx >= 0 && xx < G) {
            s += norm[yy][xx];
            cnt++;
          }
        }
      }
      blur[y][x] = s / cnt;
    }
  }

  const spatial = new Float32Array(36);
  for (let y = 0; y < G; y++) {
    const gy = Math.min(5, Math.floor((y * 6) / G));
    for (let x = 0; x < G; x++) {
      const gx = Math.min(5, Math.floor((x * 6) / G));
      spatial[gy * 6 + gx] += blur[y][x];
    }
  }

  const orient = new Float32Array(64);
  for (let y = 1; y < G - 1; y++) {
    const cellY = Math.min(3, Math.floor((y * 4) / G));
    for (let x = 1; x < G - 1; x++) {
      const gx =
        -norm[y - 1][x - 1] + norm[y - 1][x + 1] -
        2 * norm[y][x - 1] + 2 * norm[y][x + 1] -
        norm[y + 1][x - 1] + norm[y + 1][x + 1];
      const gy =
        -norm[y - 1][x - 1] - 2 * norm[y - 1][x] - norm[y - 1][x + 1] +
        norm[y + 1][x - 1] + 2 * norm[y + 1][x] + norm[y + 1][x + 1];
      const mag = Math.hypot(gx, gy);
      if (mag < 0.15) continue;

      const tx = -gy;
      const ty = gx;
      let ang = Math.atan2(ty, tx) % Math.PI;
      if (ang < 0) ang += Math.PI;

      const binPos = (ang / Math.PI) * 4.0;
      const b0 = Math.floor(binPos) % 4;
      const b1 = (b0 + 1) % 4;
      const frac = binPos - Math.floor(binPos);
      const cellX = Math.min(3, Math.floor((x * 4) / G));
      const baseIdx = (cellY * 4 + cellX) * 4;
      orient[baseIdx + b0] += mag * (1.0 - frac);
      orient[baseIdx + b1] += mag * frac;
    }
  }

  let normS = 0, normO = 0;
  for (let i = 0; i < 36; i++) normS += spatial[i] * spatial[i];
  for (let i = 0; i < 64; i++) normO += orient[i] * orient[i];
  normS = Math.sqrt(normS) || 1;
  normO = Math.sqrt(normO) || 1;

  const vec = new Float32Array(HW_DIM);
  for (let i = 0; i < 36; i++) vec[i] = (spatial[i] / normS) * 0.9;
  for (let i = 0; i < 64; i++) vec[36 + i] = (orient[i] / normO) * 1.1;

  let qNorm = 0;
  for (let i = 0; i < HW_DIM; i++) qNorm += vec[i] * vec[i];
  qNorm = Math.sqrt(qNorm) || 1;

  return { vec, qNorm };
}

/**
 * 캔버스에 그린 획 좌표 배열로부터 상위 후보 글자(한자 + 주음부호) 반환
 */
export function recognizeHandwrittenChar(strokesPolylines, canvasSize, { targetScope = 'all', topK = 10 } = {}) {
  if (!strokesPolylines || !strokesPolylines.length) return [];
  ensureHwIndexDecoded();

  const extracted = extractQueryFeatureFromStrokes(strokesPolylines, canvasSize);
  if (!extracted) return [];
  const { vec, qNorm } = extracted;

  const nStrokes = strokesPolylines.length;
  const totalCount = HW_CHARS.length;
  const candidates = [];

  for (let idx = 0; idx < totalCount; idx++) {
    const ch = HW_CHARS[idx];
    const isZy = idx >= 2500;
    if (targetScope === 'hanzi' && isZy) continue;
    if (targetScope === 'zhuyin' && !isZy) continue;

    const base = idx * HW_DIM;
    let dot = 0;
    for (let d = 0; d < HW_DIM; d++) {
      dot += vec[d] * hwMatrix[base + d];
    }
    const cos = dot / (qNorm * hwNorms[idx]);

    const expSt = isZy ? (getZhuyinStrokeGuide(ch)?.strokeCount || 2) : HW_STROKES[idx];
    const stDiff = Math.abs(nStrokes - expSt);
    const strokeBonus = 0.13 * Math.exp(-(stDiff * stDiff) / 3.2);

    candidates.push({
      char: ch,
      isZhuyin: isZy,
      score: cos + strokeBonus
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, topK);
}
