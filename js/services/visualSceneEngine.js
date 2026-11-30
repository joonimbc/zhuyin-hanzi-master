// 2,500자 전 범위 지원: 상형·회의·형성 컬러 SVG 그림 합성 엔진 (Zero-Click Dual-Coding Visuals)
// 1순위: 전용 상형·장면 SVG 일러스트 (ROOT_PICTOGRAM_SVGS + 확장 구체어 장면)
// 2순위: 한자의 실제 부수 위치(좌/우/상/하/에워싸기)에 맞춰 [뜻 그림 SVG 부품] + [보조/소리 시각 모티프]를 자동 공간 합성!

import { ROOT_PICTOGRAM_SVGS } from '../data/pictogramData.js';
import { HANZI_ETYMOLOGY } from '../data/etymologyData.js';

// 핵심 시각 모티프 프리미티브 (0..100 좌표계, 원하는 위치·크기로 배치 가능)
const SVG_MOTIFS = {
  sun: `<circle cx="50" cy="50" r="24" fill="#fde047"/><circle cx="50" cy="50" r="15" fill="#facc15"/><g stroke="#f59e0b" stroke-width="4" stroke-linecap="round"><line x1="50" y1="14" x2="50" y2="21"/><line x1="50" y1="79" x2="50" y2="86"/><line x1="14" y1="50" x2="21" y2="50"/><line x1="79" y1="50" x2="86" y2="50"/><line x1="25" y1="25" x2="30" y2="30"/><line x1="70" y1="70" x2="75" y2="75"/><line x1="75" y1="25" x2="70" y2="30"/><line x1="30" y1="70" x2="25" y2="75"/></g>`,
  moon: `<path d="M58,16 C34,22 26,54 40,84 C58,78 70,54 58,16 Z" fill="#fde68a"/><circle cx="28" cy="28" r="3" fill="#818cf8"/><circle cx="74" cy="34" r="3.5" fill="#818cf8"/>`,
  water: `<path d="M48,14 Q58,36 46,56 Q40,74 50,88" fill="none" stroke="#38bdf8" stroke-width="11" stroke-linecap="round"/><circle cx="26" cy="30" r="6" fill="#7dd3fc"/><circle cx="24" cy="56" r="7" fill="#38bdf8"/><path d="M26,84 Q34,70 22,68" fill="none" stroke="#0ea5e9" stroke-width="7" stroke-linecap="round"/>`,
  fire: `<path d="M50,14 C68,38 76,56 74,84 C58,72 42,72 26,84 C24,56 32,38 50,14 Z" fill="#fca5a5"/><path d="M50,32 C60,48 64,62 62,82 C54,75 46,75 38,82 C36,62 40,48 50,32 Z" fill="#fde047"/>`,
  tree: `<circle cx="50" cy="32" r="23" fill="#86efac"/><circle cx="34" cy="38" r="14" fill="#4ade80"/><circle cx="66" cy="38" r="14" fill="#4ade80"/><rect x="45" y="32" width="10" height="52" rx="4" fill="#a16207"/>`,
  grass: `<path d="M26,76 Q24,42 12,28 M26,76 Q32,44 42,32 M68,76 Q62,42 54,30 M68,76 Q74,44 86,28" fill="none" stroke="#22c55e" stroke-width="7" stroke-linecap="round"/><rect x="14" y="74" width="72" height="7" rx="3.5" fill="#86efac"/>`,
  flower: `<g fill="#f9a8d4"><circle cx="50" cy="26" r="12"/><circle cx="70" cy="40" r="12"/><circle cx="62" cy="62" r="12"/><circle cx="38" cy="62" r="12"/><circle cx="30" cy="40" r="12"/></g><circle cx="50" cy="45" r="11" fill="#fde047"/><line x1="50" y1="66" x2="50" y2="90" stroke="#22c55e" stroke-width="6" stroke-linecap="round"/>`,
  mountain: `<polygon points="50,14 26,82 74,82" fill="#86efac"/><polygon points="24,36 8,82 42,82" fill="#4ade80"/><polygon points="76,34 58,82 92,82" fill="#4ade80"/>`,
  earth: `<path d="M26,76 Q50,28 74,76 Z" fill="#fcd34d"/><rect x="12" y="72" width="76" height="11" rx="5" fill="#b45309" opacity="0.7"/>`,
  stone: `<polygon points="28,32 58,22 82,42 76,78 22,78 16,52" fill="#cbd5e1" stroke="#94a3b8" stroke-width="3"/>`,
  field: `<rect x="18" y="18" width="64" height="64" rx="7" fill="#bef264"/><line x1="50" y1="18" x2="50" y2="82" stroke="#65a30d" stroke-width="5"/><line x1="18" y1="50" x2="82" y2="50" stroke="#65a30d" stroke-width="5"/>`,
  person: `<circle cx="50" cy="20" r="11" fill="#93c5fd"/><path d="M50,33 L50,60 M50,42 L28,56 M50,42 L72,56 M50,60 L32,86 M50,60 L68,86" stroke="#3b82f6" stroke-width="8" stroke-linecap="round"/>`,
  woman: `<circle cx="50" cy="20" r="11" fill="#f9a8d4"/><polygon points="50,32 28,68 72,68" fill="#fbcfe8"/><path d="M40,68 L36,86 M60,68 L64,86" stroke="#ec4899" stroke-width="6" stroke-linecap="round"/>`,
  child: `<circle cx="50" cy="26" r="14" fill="#fde68a"/><line x1="20" y1="50" x2="80" y2="50" stroke="#f59e0b" stroke-width="8" stroke-linecap="round"/><rect x="38" y="40" width="24" height="40" rx="10" fill="#fcd34d"/>`,
  mouth: `<rect x="20" y="26" width="60" height="48" rx="18" fill="#fda4af"/><rect x="30" y="35" width="40" height="30" rx="10" fill="#fff1f2"/>`,
  speech: `<rect x="14" y="18" width="72" height="50" rx="16" fill="#bae6fd"/><polygon points="32,66 22,84 46,66" fill="#bae6fd"/><line x1="28" y1="36" x2="72" y2="36" stroke="#0284c7" stroke-width="5" stroke-linecap="round"/><line x1="28" y1="50" x2="58" y2="50" stroke="#0284c7" stroke-width="5" stroke-linecap="round"/>`,
  eye: `<ellipse cx="50" cy="50" rx="34" ry="22" fill="#bae6fd"/><circle cx="50" cy="50" r="13" fill="#0284c7"/><circle cx="54" cy="46" r="4" fill="#ffffff"/>`,
  ear: `<path d="M36,20 C70,14 76,54 58,74 C48,84 34,80 36,68" fill="none" stroke="#fdba74" stroke-width="11" stroke-linecap="round"/><path d="M44,38 C56,38 58,54 46,60" fill="none" stroke="#ea580c" stroke-width="5" stroke-linecap="round"/>`,
  hand: `<rect x="32" y="42" width="36" height="36" rx="12" fill="#fed7aa"/><g stroke="#fb923c" stroke-width="6.5" stroke-linecap="round"><line x1="35" y1="44" x2="28" y2="22"/><line x1="45" y1="42" x2="44" y2="16"/><line x1="55" y1="42" x2="56" y2="16"/><line x1="65" y1="44" x2="72" y2="24"/><line x1="32" y1="56" x2="18" y2="48"/></g>`,
  foot: `<ellipse cx="48" cy="60" rx="18" ry="26" fill="#fed7aa"/><g fill="#fb923c"><circle cx="34" cy="28" r="5"/><circle cx="44" cy="24" r="5"/><circle cx="54" cy="25" r="4.5"/><circle cx="63" cy="29" r="4"/></g>`,
  road: `<polygon points="38,16 62,16 86,86 14,86" fill="#cbd5e1"/><line x1="50" y1="22" x2="50" y2="82" stroke="#ffffff" stroke-width="4" stroke-dasharray="8,7"/>`,
  heart: `<path d="M50,82 C20,62 16,34 32,24 C42,18 50,28 50,34 C50,28 58,18 68,24 C84,34 80,62 50,82 Z" fill="#fda4af"/>`,
  roof: `<polygon points="50,12 10,44 90,44" fill="#93c5fd"/><rect x="22" y="44" width="56" height="40" rx="6" fill="#e0e7ff"/>`,
  gate: `<rect x="16" y="16" width="31" height="70" rx="4" fill="#fde68a" stroke="#d97706" stroke-width="2.5"/><rect x="53" y="16" width="31" height="70" rx="4" fill="#fde68a" stroke="#d97706" stroke-width="2.5"/>`,
  rain: `<path d="M22,34 Q24,18 44,20 Q56,12 70,20 Q82,20 80,34 Z" fill="#93c5fd"/><g stroke="#38bdf8" stroke-width="5" stroke-linecap="round"><line x1="32" y1="46" x2="26" y2="66"/><line x1="50" y1="46" x2="44" y2="66"/><line x1="68" y1="46" x2="62" y2="66"/></g>`,
  ice: `<g stroke="#38bdf8" stroke-width="5" stroke-linecap="round"><line x1="50" y1="16" x2="50" y2="84"/><line x1="20" y1="33" x2="80" y2="67"/><line x1="80" y1="33" x2="20" y2="67"/></g>`,
  gold: `<polygon points="30,28 70,28 84,74 16,74" fill="#fde047" stroke="#eab308" stroke-width="3"/><path d="M36,40 L64,40" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>`,
  shell: `<ellipse cx="50" cy="46" rx="24" ry="26" fill="#fde68a" stroke="#f59e0b" stroke-width="3"/><circle cx="50" cy="46" r="10" fill="#facc15"/>`,
  silk: `<ellipse cx="50" cy="34" rx="18" ry="14" fill="#ddd6fe"/><ellipse cx="50" cy="56" rx="18" ry="14" fill="#c4b5fd"/><path d="M42,70 L32,86 M58,70 L68,86" stroke="#8b5cf6" stroke-width="5" stroke-linecap="round"/>`,
  clothes: `<polygon points="32,20 68,20 86,40 74,52 66,44 66,84 34,84 34,44 26,52 14,40" fill="#a5b4fc"/>`,
  food: `<path d="M20,52 A30,28 0 0,0 80,52 Z" fill="#fca5a5"/><ellipse cx="50" cy="50" rx="28" ry="12" fill="#fef9c3"/><path d="M38,28 Q42,20 38,14 M52,26 Q56,18 52,12 M64,28 Q68,20 64,14" fill="none" stroke="#cbd5e1" stroke-width="4" stroke-linecap="round"/>`,
  bamboo: `<line x1="34" y1="16" x2="34" y2="86" stroke="#4ade80" stroke-width="8" stroke-linecap="round"/><line x1="66" y1="16" x2="66" y2="86" stroke="#4ade80" stroke-width="8" stroke-linecap="round"/><path d="M34,28 L20,40 M66,28 L80,40" stroke="#16a34a" stroke-width="5" stroke-linecap="round"/>`,
  knife: `<path d="M62,14 L74,22 L42,68 L28,60 Z" fill="#cbd5e1"/><rect x="24" y="62" width="14" height="22" rx="4" transform="rotate(28 31 73)" fill="#a16207"/>`,
  power: `<path d="M28,56 Q28,28 54,28 L66,42 Q48,48 52,68 L28,68 Z" fill="#fdba74"/><circle cx="64" cy="32" r="10" fill="#fb923c"/>`,
  bow: `<path d="M36,14 C72,28 72,72 36,86" fill="none" stroke="#b45309" stroke-width="7" stroke-linecap="round"/><line x1="36" y1="14" x2="36" y2="86" stroke="#94a3b8" stroke-width="3"/>`,
  car: `<rect x="18" y="36" width="64" height="28" rx="8" fill="#93c5fd"/><path d="M28,36 L36,22 L64,22 L72,36 Z" fill="#bfdbfe"/><circle cx="32" cy="68" r="9" fill="#475569"/><circle cx="68" cy="68" r="9" fill="#475569"/>`,
  boat: `<polygon points="14,58 86,58 72,78 28,78" fill="#fdba74"/><polygon points="48,18 48,54 74,50" fill="#bae6fd"/>`,
  horse: `<path d="M30,20 L64,20 L60,54 L76,58 L72,84 L28,84 Z" fill="#fcd34d"/><path d="M26,24 L18,36 M26,36 L18,48" stroke="#d97706" stroke-width="5" stroke-linecap="round"/>`,
  fish: `<polygon points="50,14 32,34 68,34" fill="#67e8f9"/><ellipse cx="50" cy="54" rx="20" ry="20" fill="#22d3ee"/><polygon points="50,72 28,86 72,86" fill="#06b6d4"/>`,
  bird: `<circle cx="46" cy="30" r="14" fill="#93c5fd"/><polygon points="32,28 20,32 32,36" fill="#fb923c"/><ellipse cx="54" cy="58" rx="22" ry="16" fill="#60a5fa"/>`,
  bug: `<circle cx="50" cy="28" r="12" fill="#86efac"/><ellipse cx="50" cy="58" rx="16" ry="22" fill="#4ade80"/><path d="M42,18 L34,10 M58,18 L66,10" stroke="#16a34a" stroke-width="4" stroke-linecap="round"/>`,
  dog: `<circle cx="48" cy="36" r="18" fill="#fde68a"/><ellipse cx="32" cy="28" rx="6" ry="12" fill="#d97706"/><ellipse cx="64" cy="28" rx="6" ry="12" fill="#d97706"/><circle cx="48" cy="42" r="4" fill="#78350f"/>`,
  sick: `<rect x="18" y="48" width="64" height="28" rx="6" fill="#e2e8f0"/><circle cx="34" cy="40" r="10" fill="#fecaca"/><path d="M56,24 L56,40 M48,32 L64,32" stroke="#ef4444" stroke-width="5" stroke-linecap="round"/>`,
  altar: `<rect x="22" y="24" width="56" height="9" rx="4" fill="#fca5a5"/><rect x="30" y="38" width="40" height="7" rx="3" fill="#fda4af"/><rect x="45" y="45" width="10" height="38" fill="#fca5a5"/>`,
  jade: `<polygon points="50,14 80,44 50,86 20,44" fill="#6ee7b7"/><polygon points="50,14 66,44 50,86 34,44" fill="#a7f3d0"/>`,
  net: `<rect x="18" y="22" width="64" height="56" rx="6" fill="none" stroke="#94a3b8" stroke-width="4"/><path d="M38,22 L38,78 M60,22 L60,78 M18,42 L82,42 M18,60 L82,60" stroke="#cbd5e1" stroke-width="3"/>`,
  jar: `<rect x="36" y="18" width="28" height="10" rx="3" fill="#fdba74"/><ellipse cx="50" cy="56" rx="24" ry="28" fill="#fed7aa"/>`,
  sound: `<circle cx="36" cy="66" r="12" fill="#a5b4fc"/><path d="M46,66 L46,22 L74,30 L74,42 L46,34" fill="#818cf8"/><circle cx="70" cy="60" r="10" fill="#a5b4fc"/>`,
  book: `<rect x="20" y="20" width="28" height="60" rx="4" fill="#bfdbfe"/><rect x="52" y="20" width="28" height="60" rx="4" fill="#93c5fd"/><line x1="48" y1="22" x2="48" y2="78" stroke="#3b82f6" stroke-width="4"/>`,
  wind: `<path d="M16,36 Q52,26 74,36 Q84,42 74,48 Q64,52 60,44 M14,58 Q56,48 82,58 M24,74 Q54,68 70,76" fill="none" stroke="#7dd3fc" stroke-width="6" stroke-linecap="round"/>`
};

// 214 강희자전 부수 -> 가장 직관적인 SVG 모티프 키 & 배치 방향 매핑
const RADICAL_TO_MOTIF = {
  '一': ['earth', 'full'], '丨': ['bamboo', 'full'], '丶': ['fire', 'full'], '丿': ['grass', 'full'],
  '乙': ['silk', 'full'], '亅': ['knife', 'full'], '二': ['earth', 'full'], '亠': ['roof', 'top'],
  '人': ['person', 'left'], '儿': ['person', 'bottom'], '入': ['roof', 'top'], '八': ['hand', 'top'],
  '冂': ['gate', 'full'], '冖': ['roof', 'top'], '冫': ['ice', 'left'], '几': ['book', 'full'],
  '凵': ['jar', 'bottom'], '刀': ['knife', 'right'], '力': ['power', 'right'], '勹': ['hand', 'full'],
  '匕': ['knife', 'right'], '匚': ['jar', 'left'], '匸': ['jar', 'left'], '十': ['field', 'full'],
  '卜': ['altar', 'right'], '卩': ['person', 'right'], '厂': ['mountain', 'left'], '厶': ['jade', 'full'],
  '又': ['hand', 'right'], '口': ['mouth', 'left'], '囗': ['field', 'full'], '土': ['earth', 'left'],
  '士': ['person', 'top'], '夂': ['foot', 'bottom'], '夊': ['foot', 'bottom'], '夕': ['moon', 'left'],
  '大': ['person', 'top'], '女': ['woman', 'left'], '子': ['child', 'left'], '宀': ['roof', 'top'],
  '寸': ['hand', 'right'], '小': ['jade', 'top'], '尢': ['foot', 'left'], '尸': ['roof', 'top'],
  '屮': ['grass', 'top'], '山': ['mountain', 'left'], '巛': ['water', 'full'], '工': ['power', 'left'],
  '己': ['person', 'full'], '巾': ['clothes', 'left'], '干': ['knife', 'full'], '幺': ['silk', 'left'],
  '广': ['roof', 'top'], '廴': ['road', 'bottom'], '廾': ['hand', 'bottom'], '弋': ['bow', 'right'],
  '弓': ['bow', 'left'], '彐': ['hand', 'full'], '彡': ['flower', 'right'], '彳': ['road', 'left'],
  '心': ['heart', 'left'], '戈': ['knife', 'right'], '戶': ['gate', 'top'], '手': ['hand', 'left'],
  '支': ['tree', 'right'], '攴': ['hand', 'right'], '文': ['book', 'full'], '斗': ['jar', 'right'],
  '斤': ['knife', 'right'], '方': ['road', 'left'], '无': ['wind', 'full'], '日': ['sun', 'left'],
  '曰': ['speech', 'top'], '月': ['moon', 'left'], '木': ['tree', 'left'], '欠': ['mouth', 'right'],
  '止': ['foot', 'bottom'], '歹': ['sick', 'left'], '殳': ['power', 'right'], '毋': ['woman', 'full'],
  '比': ['person', 'full'], '毛': ['bird', 'left'], '氏': ['person', 'full'], '气': ['wind', 'top'],
  '水': ['water', 'left'], '火': ['fire', 'left'], '爪': ['hand', 'top'], '父': ['person', 'top'],
  '爻': ['net', 'full'], '爿': ['tree', 'left'], '片': ['book', 'left'], '牙': ['mouth', 'left'],
  '牛': ['horse', 'left'], '犬': ['dog', 'left'], '玄': ['jade', 'full'], '玉': ['jade', 'left'],
  '瓜': ['flower', 'full'], '瓦': ['jar', 'right'], '甘': ['food', 'full'], '生': ['grass', 'full'],
  '用': ['field', 'full'], '田': ['field', 'left'], '疋': ['foot', 'left'], '疒': ['sick', 'top'],
  '癶': ['foot', 'top'], '白': ['sun', 'left'], '皮': ['clothes', 'left'], '皿': ['food', 'bottom'],
  '目': ['eye', 'left'], '矛': ['knife', 'left'], '矢': ['bow', 'left'], '石': ['stone', 'left'],
  '示': ['altar', 'left'], '禸': ['foot', 'bottom'], '禾': ['grass', 'left'], '穴': ['roof', 'top'],
  '立': ['person', 'left'], '竹': ['bamboo', 'top'], '米': ['food', 'left'], '糸': ['silk', 'left'],
  '缶': ['jar', 'left'], '网': ['net', 'top'], '羊': ['dog', 'left'], '羽': ['bird', 'top'],
  '老': ['person', 'top'], '而': ['person', 'full'], '耒': ['tree', 'left'], '耳': ['ear', 'left'],
  '聿': ['book', 'full'], '肉': ['heart', 'left'], '臣': ['eye', 'left'], '自': ['person', 'top'],
  '至': ['road', 'left'], '臼': ['hand', 'top'], '舌': ['mouth', 'left'], '舛': ['foot', 'bottom'],
  '舟': ['boat', 'left'], '艮': ['stone', 'right'], '色': ['flower', 'right'], '艸': ['flower', 'top'],
  '虍': ['dog', 'top'], '虫': ['bug', 'left'], '血': ['heart', 'left'], '行': ['road', 'full'],
  '衣': ['clothes', 'left'], '襾': ['roof', 'top'], '見': ['eye', 'right'], '角': ['knife', 'left'],
  '言': ['speech', 'left'], '谷': ['mountain', 'left'], '豆': ['food', 'left'], '豕': ['dog', 'bottom'],
  '豸': ['dog', 'left'], '貝': ['shell', 'left'], '赤': ['fire', 'left'], '走': ['foot', 'bottom'],
  '足': ['foot', 'left'], '身': ['person', 'left'], '車': ['car', 'left'], '辛': ['knife', 'right'],
  '辰': ['sun', 'full'], '辵': ['road', 'bottom'], '邑': ['roof', 'right'], '酉': ['jar', 'left'],
  '釆': ['grass', 'left'], '里': ['field', 'left'], '金': ['gold', 'left'], '長': ['bamboo', 'left'],
  '門': ['gate', 'full'], '阜': ['mountain', 'left'], '隶': ['hand', 'right'], '隹': ['bird', 'right'],
  '雨': ['rain', 'top'], '青': ['grass', 'left'], '非': ['bird', 'top'], '面': ['person', 'left'],
  '革': ['clothes', 'left'], '韋': ['clothes', 'left'], '韭': ['grass', 'bottom'], '音': ['sound', 'left'],
  '頁': ['person', 'right'], '風': ['wind', 'full'], '飛': ['bird', 'full'], '食': ['food', 'left'],
  '首': ['person', 'left'], '香': ['flower', 'left'], '馬': ['horse', 'left'], '骨': ['sick', 'left'],
  '高': ['roof', 'top'], '髟': ['person', 'top'], '鬥': ['knife', 'full'], '鬯': ['jar', 'full'],
  '鬼': ['person', 'left'], '魚': ['fish', 'left'], '鳥': ['bird', 'right'], '鹵': ['stone', 'left'],
  '鹿': ['horse', 'top'], '麥': ['grass', 'left'], '麻': ['grass', 'top'], '黃': ['sun', 'full'],
  '黍': ['grass', 'left'], '黑': ['stone', 'left'], '黹': ['silk', 'left'], '黽': ['bug', 'bottom'],
  '鼎': ['food', 'full'], '鼓': ['sound', 'left'], '鼠': ['dog', 'left'], '鼻': ['person', 'left'],
  '齊': ['grass', 'full'], '齒': ['mouth', 'left'], '龍': ['bird', 'full'], '龜': ['fish', 'full'],
  '龠': ['sound', 'full']
};

/**
 * 2,500자 중 어떤 한자가 들어와도 직관적인 컬러 SVG 그림(패드 오버레이용 + 상단 썸네일 카드용)을 즉시 생성합니다!
 */
export function getCharacterVisualScene(tradChar) {
  // 1) 전용 상형·회의 SVG 아트가 있는 경우 최우선 사용
  if (ROOT_PICTOGRAM_SVGS[tradChar]) {
    const p = ROOT_PICTOGRAM_SVGS[tradChar];
    return {
      isDirectRoot: true,
      title: p.title,
      evo: p.evo,
      padSvg: p.svg,
      cardSvg: `<g opacity="0.95">${p.svg}</g>`
    };
  }

  // 2) 2,500자 전체: 부수(뜻 그림) + 결합 부품(보조 그림/소리 블록)을 실제 공간 배치에 맞춰 컬러 SVG 장면으로 합성!
  const etym = HANZI_ETYMOLOGY[tradChar];
  const radBase = etym ? etym[1] : '一';
  const radVar = etym ? etym[2] : radBase;
  const radKor = etym ? etym[4] : '';
  const compCh = etym ? etym[5] : '';
  const compZy = etym ? etym[6] : '';
  const story = etym ? etym[8] : '';

  const [motifKey, pos] = RADICAL_TO_MOTIF[radBase] || ['jade', 'full'];
  const radSvg = SVG_MOTIFS[motifKey] || SVG_MOTIFS.jade;

  // 결합 부품(compCh)도 자체 모티프가 있는지 확인 (예: 晴 = 日(sun) + 青(grass), 淚 = 水(water) + 目(eye), 語 = 言(speech) + 吾)
  let compSvg = '';
  if (compCh) {
    if (ROOT_PICTOGRAM_SVGS[compCh]) {
      compSvg = ROOT_PICTOGRAM_SVGS[compCh].svg;
    } else {
      const compEtym = HANZI_ETYMOLOGY[compCh];
      const compRad = compEtym ? compEtym[1] : compCh;
      const [cMotif] = RADICAL_TO_MOTIF[compRad] || [null];
      if (cMotif && cMotif !== motifKey && SVG_MOTIFS[cMotif]) {
        compSvg = SVG_MOTIFS[cMotif];
      }
    }
  }

  let composedCardSvg = '';
  let composedPadSvg = '';

  if (compSvg && pos === 'left') {
    composedCardSvg = `
      <g transform="translate(2, 12) scale(0.52)">${radSvg}</g>
      <g transform="translate(46, 14) scale(0.52)">${compSvg}</g>
    `;
    composedPadSvg = `
      <g opacity="0.46" transform="translate(0, 12) scale(0.50)">${radSvg}</g>
      <g opacity="0.42" transform="translate(46, 12) scale(0.52)">${compSvg}</g>
    `;
  } else if (compSvg && pos === 'right') {
    composedCardSvg = `
      <g transform="translate(2, 14) scale(0.52)">${compSvg}</g>
      <g transform="translate(46, 12) scale(0.52)">${radSvg}</g>
    `;
    composedPadSvg = `
      <g opacity="0.42" transform="translate(0, 12) scale(0.52)">${compSvg}</g>
      <g opacity="0.46" transform="translate(46, 12) scale(0.50)">${radSvg}</g>
    `;
  } else if (compSvg && pos === 'top') {
    composedCardSvg = `
      <g transform="translate(22, 0) scale(0.54)">${radSvg}</g>
      <g transform="translate(22, 44) scale(0.54)">${compSvg}</g>
    `;
    composedPadSvg = `
      <g opacity="0.46" transform="translate(22, 0) scale(0.52)">${radSvg}</g>
      <g opacity="0.42" transform="translate(22, 44) scale(0.54)">${compSvg}</g>
    `;
  } else if (compSvg && pos === 'bottom') {
    composedCardSvg = `
      <g transform="translate(22, 2) scale(0.52)">${compSvg}</g>
      <g transform="translate(18, 46) scale(0.56)">${radSvg}</g>
    `;
    composedPadSvg = `
      <g opacity="0.42" transform="translate(22, 2) scale(0.52)">${compSvg}</g>
      <g opacity="0.46" transform="translate(18, 46) scale(0.56)">${radSvg}</g>
    `;
  } else {
    // 부수 그림을 중심 배경으로 배치 + 소리 부품이 있으면 우하단 배지로 시각화
    composedCardSvg = `
      <g transform="translate(6, 6) scale(0.88)">${radSvg}</g>
      ${
        compCh
          ? `<rect x="54" y="58" width="40" height="34" rx="9" fill="#eff6ff" stroke="#93c5fd" stroke-width="2.5"/>
             <text x="74" y="82" text-anchor="middle" font-size="22" font-weight="900" fill="#1d4ed8" font-family="sans-serif">${compCh}</text>`
          : ''
      }
    `;
    composedPadSvg =
      pos === 'left'
        ? `<g opacity="0.45" transform="translate(-4, 10) scale(0.62)">${radSvg}</g>`
        : pos === 'top'
          ? `<g opacity="0.45" transform="translate(18, -4) scale(0.62)">${radSvg}</g>`
          : pos === 'bottom'
            ? `<g opacity="0.45" transform="translate(18, 38) scale(0.62)">${radSvg}</g>`
            : `<g opacity="0.42" transform="translate(8, 8) scale(0.84)">${radSvg}</g>`;
  }

  return {
    isDirectRoot: false,
    title: `${radKor}(${radVar})${compCh ? ` + ${compCh}(${compZy})` : ''} 시각 이미지`,
    evo: story,
    padSvg: composedPadSvg,
    cardSvg: composedCardSvg
  };
}
