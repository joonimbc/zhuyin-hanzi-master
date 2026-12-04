// 100% 로컬 IndexedDB 프린트물 사진 & 과목별 오답노트 저장소
// 모든 프린트물 사진은 서버에 영구 저장되지 않고 오직 사용자의 기기(브라우저 IndexedDB)에만 보관됩니다.

const DB_NAME = 'zhuyin_worksheets_db_v1';
const DB_VERSION = 1;
const STORE_NAME = 'worksheets';

export const WORKSHEET_SUBJECTS = [
  { id: '國語', label: '國語 (국어)', icon: '📖', color: '#4f46e5' },
  { id: '數學', label: '數學 (수학)', icon: '🔢', color: '#0284c7' },
  { id: '生活', label: '生活 (생활)', icon: '🌱', color: '#059669' },
  { id: '自然社會', label: '自然·社會', icon: '🌏', color: '#d97706' },
  { id: '其他', label: '기타 과목', icon: '📄', color: '#64748b' }
];

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('이 브라우저는 로컬 IndexedDB 저장소를 지원하지 않습니다.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
        store.createIndex('subject', 'subject', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB 열기 실패'));
  });
}

export async function listWorksheets() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveWorksheet(worksheet) {
  const db = await openDb();
  const record = {
    id: worksheet.id || `ws_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: worksheet.createdAt || Date.now(),
    subject: worksheet.subject || '國語',
    title: worksheet.title || '프린트물',
    score: worksheet.score || '',
    summaryKo: worksheet.summaryKo || '',
    imageDataUrl: worksheet.imageDataUrl || '',
    items: Array.isArray(worksheet.items) ? worksheet.items : []
  };

  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
  return record;
}

export async function deleteWorksheet(id) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function updateWorksheetItem(worksheetId, itemIndex, patch) {
  const all = await listWorksheets();
  const target = all.find((w) => w.id === worksheetId);
  if (!target || !target.items || !target.items[itemIndex]) return null;
  target.items[itemIndex] = { ...target.items[itemIndex], ...patch };
  return saveWorksheet(target);
}

export async function appendWorksheetItem(worksheetId, newItem) {
  const all = await listWorksheets();
  const target = all.find((w) => w.id === worksheetId);
  if (!target) return null;
  target.items = [...(target.items || []), newItem];
  return saveWorksheet(target);
}

/**
 * 이미지 파일을 적정 해상도(최대 1600px, JPEG 0.82)로 압축·회전하여
 * 로컬 IndexedDB 용량을 아끼고 OCR/분석 품질을 최적화합니다.
 */
export function processImageToDataUrl(fileOrDataUrl, { rotateDeg = 0, maxSide = 1600, quality = 0.82 } = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const rad = ((rotateDeg % 360) * Math.PI) / 180;
        const swap = Math.abs(rotateDeg % 180) === 90;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        const scale = Math.min(1, maxSide / Math.max(w, h));
        w = Math.round(w * scale);
        h = Math.round(h * scale);

        const canvas = document.createElement('canvas');
        canvas.width = swap ? h : w;
        canvas.height = swap ? w : h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(rad);
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('이미지를 불러오지 못했습니다.'));

    if (typeof fileOrDataUrl === 'string') {
      img.src = fileOrDataUrl;
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        img.src = String(reader.result || '');
      };
      reader.onerror = () => reject(new Error('파일 읽기에 실패했습니다.'));
      reader.readAsDataURL(fileOrDataUrl);
    }
  });
}

// 각 문항의 groupBbox(큰 문제 전체)와 bbox(소문제 위치)를 브라우저 로컬 Canvas로 잘라
// 1) cropDataUrl: 큰 문제 전체가 보이면서 해당 소문제 영역이 하이라이트된 캡처
// 2) focusCropDataUrl: 해당 소문제만 크게 확대한 집중 캡처
// 두 가지를 모두 생성해 로컬 IndexedDB에 저장합니다.
export function cropWorksheetRegions(imageDataUrl, items = []) {
  const validBox = (raw) => {
    if (!Array.isArray(raw) || raw.length !== 4) return null;
    const nums = raw.map(Number);
    if (nums.some((n) => !Number.isFinite(n))) return null;
    const [ymin, xmin, ymax, xmax] = nums;
    if (ymax <= ymin || xmax <= xmin) return null;
    return [
      Math.max(0, Math.min(1000, ymin)),
      Math.max(0, Math.min(1000, xmin)),
      Math.max(0, Math.min(1000, ymax)),
      Math.max(0, Math.min(1000, xmax))
    ];
  };

  const renderCrop = (img, W, H, box, { pad = 22, maxW = 920, highlightBox = null, isWrong = false } = {}) => {
    const ymin = Math.max(0, box[0] - pad);
    const xmin = Math.max(0, box[1] - pad);
    const ymax = Math.min(1000, box[2] + pad);
    const xmax = Math.min(1000, box[3] + pad);

    const sx = Math.round((xmin / 1000) * W);
    const sy = Math.round((ymin / 1000) * H);
    const sw = Math.max(24, Math.round(((xmax - xmin) / 1000) * W));
    const sh = Math.max(24, Math.round(((ymax - ymin) / 1000) * H));

    const scale = Math.min(1, maxW / sw);
    const cw = Math.max(24, Math.round(sw * scale));
    const ch = Math.max(24, Math.round(sh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);

    if (highlightBox) {
      const hx1 = ((Math.max(xmin, highlightBox[1] - 6) - xmin) / (xmax - xmin)) * cw;
      const hy1 = ((Math.max(ymin, highlightBox[0] - 6) - ymin) / (ymax - ymin)) * ch;
      const hx2 = ((Math.min(xmax, highlightBox[3] + 6) - xmin) / (xmax - xmin)) * cw;
      const hy2 = ((Math.min(ymax, highlightBox[2] + 6) - ymin) / (ymax - ymin)) * ch;
      if (hx2 > hx1 + 6 && hy2 > hy1 + 6) {
        ctx.save();
        ctx.fillStyle = isWrong ? 'rgba(239, 68, 68, 0.12)' : 'rgba(79, 70, 229, 0.11)';
        ctx.strokeStyle = isWrong ? '#dc2626' : '#4f46e5';
        ctx.lineWidth = Math.max(2.5, Math.round(cw * 0.004));
        ctx.fillRect(hx1, hy1, hx2 - hx1, hy2 - hy1);
        ctx.strokeRect(hx1, hy1, hx2 - hx1, hy2 - hy1);
        ctx.restore();
      }
    }
    return canvas.toDataURL('image/jpeg', 0.82);
  };

  return new Promise((resolve) => {
    if (!imageDataUrl || !Array.isArray(items) || !items.length) {
      resolve(items);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const W = img.naturalWidth || img.width;
        const H = img.naturalHeight || img.height;
        const out = items.map((it) => {
          const subBox = validBox(it.bbox);
          const grpBox = validBox(it.groupBbox);
          const mainBox = grpBox || subBox;
          if (!mainBox) return it;

          // groupBbox가 subBox보다 확실히 큰 복합 문제인지 판별
          const isSubInsideGroup =
            Boolean(grpBox && subBox) &&
            (grpBox[2] - grpBox[0]) * (grpBox[3] - grpBox[1]) >
              (subBox[2] - subBox[0]) * (subBox[3] - subBox[1]) * 1.25;

          const cropDataUrl = renderCrop(img, W, H, mainBox, {
            pad: 24,
            maxW: 960,
            highlightBox: isSubInsideGroup ? subBox : null,
            isWrong: it.status === 'wrong'
          });
          const focusCropDataUrl = isSubInsideGroup
            ? renderCrop(img, W, H, subBox, { pad: 24, maxW: 900 })
            : cropDataUrl;

          return { ...it, cropDataUrl, focusCropDataUrl, hasSubFocus: isSubInsideGroup };
        });
        resolve(out);
      } catch {
        resolve(items);
      }
    };
    img.onerror = () => resolve(items);
    img.src = imageDataUrl;
  });
}
