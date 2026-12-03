// 무AI 초고속 양방향 주음·한자 사전 색인(방안 A) 및 로컬 손글씨 필기 인식 엔진(방안 B)
import { ZHUYIN_SYMBOLS, parseZhuyinSyllable, getSymbolInfo } from '../data/zhuyinData.js';
import { getZhuyinStrokeGuide } from '../data/zhuyinStrokeData.js';
import { HW_DIM, HW_CHARS, HW_STROKES, HW_FEATURES_B64 } from '../data/handwritingIndex.js';
import { ELEMENTARY_WORDS } from '../data/elementaryWords.js?v=28';
import { PHRASE_BRIDGE_DATA } from '../data/phraseBridgeData.js?v=28';
import { TAIWAN_CHUNKS } from '../data/chunkData.js?v=28';

let dictIndex = null;
let wordIndex = null;
let hwMatrix = null;
let hwNorms = null;
let mmahMatcher = null;
let mmahLoadingPromise = null;

// 한국어 중국어 발음(음차) → 병음 매핑 ("워쓰", "쓰", "처", "니하오" 등 즉시 검색 지원)
const KOR_PHONETIC_TO_PINYIN = {
  '아': ['a', 'e'], '아이': ['ai'], '안': ['an'], '앙': ['ang'], '아오': ['ao'],
  '바': ['ba'], '빠': ['ba', 'pa'], '바이': ['bai'], '빠이': ['bai', 'pai'], '반': ['ban'], '빤': ['ban', 'pan'],
  '방': ['bang'], '빵': ['bang', 'pang'], '바오': ['bao'], '빠오': ['bao', 'pao'], '베이': ['bei'], '뻬이': ['bei', 'pei'],
  '번': ['ben'], '뻔': ['ben', 'pen'], '벙': ['beng'], '비': ['bi'], '삐': ['bi', 'pi'], '볜': ['bian'], '뺸': ['bian'],
  '뱌오': ['biao'], '볘': ['bie'], '빈': ['bin'], '빙': ['bing'], '보': ['bo'], '뽀': ['bo', 'po'], '부': ['bu'], '뿌': ['bu', 'pu'],
  '차': ['cha', 'ca'], '차이': ['cai', 'chai'], '찬': ['can', 'chan'], '창': ['cang', 'chang'], '차오': ['cao', 'chao'],
  '처': ['che', 'ce'], '천': ['chen', 'cen'], '청': ['cheng', 'ceng'], '츠': ['chi', 'ci'], '치': ['qi', 'chi'],
  '충': ['chong', 'cong'], '초우': ['chou', 'cou'], '추': ['chu', 'cu'], '추이': ['chui', 'cui'], '춘': ['chun', 'cun'], '춰': ['chuo', 'cuo'],
  '다': ['da'], '따': ['da', 'ta'], '다이': ['dai'], '따이': ['dai', 'tai'], '단': ['dan'], '딴': ['dan', 'tan'],
  '당': ['dang'], '땅': ['dang', 'tang'], '다오': ['dao'], '따오': ['dao', 'tao'], '더': ['de'], '떠': ['de', 'te'],
  '덩': ['deng'], '떵': ['deng', 'teng'], '디': ['di'], '띠': ['di', 'ti'], '뎬': ['dian'], '뗸': ['dian', 'tian'],
  '댜오': ['diao'], '뎨': ['die'], '딩': ['ding'], '띵': ['ding', 'ting'], '둥': ['dong'], '뚱': ['dong', 'tong'],
  '도': ['dou', 'duo'], '도우': ['dou'], '또우': ['dou', 'tou'], '두': ['du'], '뚜': ['du', 'tu'], '돤': ['duan'], '뛘': ['duan'],
  '뒈이': ['dui'], '뛔이': ['dui', 'tui'], '둔': ['dun'], '둬': ['duo'], '뚸': ['duo', 'tuo'],
  '어': ['e'], '얼': ['er'], '은': ['en'],
  '파': ['fa', 'pa'], '판': ['fan', 'pan'], '팡': ['fang', 'pang'], '페이': ['fei', 'pei'], '펀': ['fen', 'pen'],
  '펑': ['feng', 'peng'], '포': ['fo', 'po'], '푸': ['fu', 'pu'],
  '거': ['ge'], '꺼': ['ge', 'ke'], '가': ['ga'], '까': ['ga', 'ka'], '가이': ['gai'], '까이': ['gai', 'kai'],
  '간': ['gan'], '깐': ['gan', 'kan'], '강': ['gang'], '깡': ['gang', 'kang'], '가오': ['gao'], '까오': ['gao', 'kao'],
  '게이': ['gei'], '께이': ['gei'], '건': ['gen'], '껀': ['gen', 'ken'], '겅': ['geng'], '공': ['gong'], '꽁': ['gong', 'kong'],
  '고우': ['gou'], '꼬우': ['gou', 'kou'], '구': ['gu'], '꾸': ['gu', 'ku'], '과': ['gua'], '꽈': ['gua', 'kua'],
  '과이': ['guai'], '관': ['guan'], '꽌': ['guan', 'kuan'], '광': ['guang'], '궤이': ['gui'], '궈': ['guo'], '꿔': ['guo', 'kuo'],
  '하': ['ha'], '하이': ['hai'], '한': ['han'], '항': ['hang'], '하오': ['hao'], '하우': ['hao'], '허': ['he'], '헤이': ['hei'],
  '헌': ['hen'], '헝': ['heng'], '훙': ['hong'], '호우': ['hou'], '후': ['hu'], '화': ['hua'], '화이': ['huai'],
  '환': ['huan'], '황': ['huang'], '후이': ['hui'], '훼이': ['hui'], '훈': ['hun'], '훠': ['huo'],
  '지': ['ji', 'zhi'], '찌': ['ji', 'zhi'], '자': ['jia', 'zha', 'za'], '쟈': ['jia'], '쨔': ['jia'],
  '젠': ['jian'], '졘': ['jian'], '장': ['jiang', 'zhang', 'zang'], '쟝': ['jiang'], '자오': ['jiao', 'zhao', 'zao'], '쟈오': ['jiao'],
  '제': ['jie', 'zhe'], '졔': ['jie'], '지에': ['jie'], '진': ['jin'], '찐': ['jin'], '징': ['jing'], '찡': ['jing'],
  '주': ['ju', 'zhu', 'zu'], '쥐': ['ju'], '쮜': ['ju'], '줴': ['jue'], '쥔': ['jun'], '지우': ['jiu'], '지오': ['jiu'],
  '카': ['ka'], '카이': ['kai'], '칸': ['kan'], '캉': ['kang'], '카오': ['kao'], '커': ['ke'], '컨': ['ken'], '컹': ['keng'],
  '쿵': ['kong'], '코우': ['kou'], '쿠': ['ku'], '콰': ['kua'], '콰이': ['kuai'], '콴': ['kuan'], '쾅': ['kuang'], '퀘이': ['kui'], '쿤': ['kun'], '쿼': ['kuo'],
  '라': ['la'], '라이': ['lai'], '란': ['lan'], '랑': ['lang'], '라오': ['lao'], '러': ['le'], '레이': ['lei'], '렁': ['leng'],
  '리': ['li'], '랴': ['lia'], '롄': ['lian'], '량': ['liang'], '랴오': ['liao'], '례': ['lie'], '린': ['lin'], '링': ['ling'],
  '류': ['liu'], '리우': ['liu'], '룽': ['long'], '로우': ['lou'], '루': ['lu', 'lv'], '뤼': ['lv'], '롼': ['luan'], '룬': ['lun'], '뤄': ['luo'],
  '마': ['ma'], '마이': ['mai'], '만': ['man'], '망': ['mang'], '마오': ['mao'], '머': ['me'], '메이': ['mei'], '먼': ['men'],
  '멍': ['meng'], '미': ['mi'], '몐': ['mian'], '먀오': ['miao'], '몌': ['mie'], '민': ['min'], '밍': ['ming'], '모': ['mo'], '모우': ['mou'], '무': ['mu'],
  '나': ['na'], '나이': ['nai'], '난': ['nan'], '낭': ['nang'], '나오': ['nao'], '너': ['ne'], '네이': ['nei'], '넌': ['nen'],
  '넝': ['neng'], '니': ['ni'], '녠': ['nian'], '냥': ['niang'], '냐오': ['niao'], '녜': ['nie'], '닌': ['nin'], '닝': ['ning'],
  '뉴': ['niu'], '니우': ['niu'], '눙': ['nong'], '누': ['nu'], '뉘': ['nv'], '놘': ['nuan'], '눠': ['nuo'],
  '오': ['o', 'ou'], '어우': ['ou'],
  '파이': ['pai'], '피': ['pi'], '폔': ['pian'], '퍄오': ['piao'], '펴': ['pie'], '핀': ['pin'], '핑': ['ping'],
  '치아': ['qia'], '쳰': ['qian'], '치엔': ['qian'], '창': ['qiang', 'chang'], '챵': ['qiang'], '챠오': ['qiao'],
  '쳬': ['qie'], '친': ['qin'], '칭': ['qing'], '충': ['qiong', 'chong'], '치우': ['qiu'], '취': ['qu'], '츄': ['qu'], '취안': ['quan'], '췐': ['quan'], '취에': ['que'], '췬': ['qun'],
  '란': ['ran', 'lan'], '랑': ['rang', 'lang'], '라오': ['rao', 'lao'], '러': ['re', 'le'], '런': ['ren'], '렁': ['reng', 'leng'],
  '르': ['ri'], '룽': ['rong', 'long'], '로우': ['rou', 'lou'], '루': ['ru', 'lu'], '롼': ['ruan', 'luan'], '루이': ['rui'], '룬': ['run', 'lun'], '뤄': ['ruo', 'luo'],
  '사': ['sa', 'sha'], '사이': ['sai'], '산': ['san', 'shan'], '상': ['shang', 'sang'], '쌍': ['shang'],
  '사오': ['sao', 'shao'], '샤오': ['xiao', 'shao'], '서': ['se', 'she'], '셔': ['she'], '선': ['sen', 'shen'], '션': ['shen'],
  '성': ['seng', 'sheng'], '셩': ['sheng'], '쓰': ['shi', 'si'], '스': ['shi', 'si'], '시': ['xi', 'shi', 'si'],
  '쇼우': ['shou'], '서우': ['shou', 'sou'], '수': ['shu', 'su'], '슈': ['shu', 'xu'], '슈아': ['shua'], '슈아이': ['shuai'],
  '슈안': ['shuan'], '슈앙': ['shuang'], '쉐이': ['shui', 'shei'], '수이': ['shui', 'sui'], '슌': ['shun'], '슈오': ['shuo'], '숴': ['shuo'],
  '숭': ['song'], '쑤': ['su'], '쏸': ['suan'], '쑨': ['sun'], '숴': ['suo', 'shuo'],
  '타': ['ta'], '타이': ['tai'], '탄': ['tan'], '탕': ['tang'], '타오': ['tao'], '터': ['te'], '텅': ['teng'],
  '티': ['ti'], '톄': ['tie'], '톈': ['tian'], '티엔': ['tian'], '탸오': ['tiao'], '팅': ['ting'], '퉁': ['tong'],
  '토우': ['tou'], '투': ['tu'], '퇀': ['tuan'], '투이': ['tui'], '퇴이': ['tui'], '툰': ['tun'], '퉈': ['tuo'],
  '와': ['wa'], '와이': ['wai'], '완': ['wan'], '왕': ['wang'], '웨이': ['wei'], '원': ['wen'], '웡': ['weng'], '워': ['wo'], '우': ['wu'],
  '샤': ['xia'], '셴': ['xian'], '시엔': ['xian'], '샹': ['xiang'], '시앙': ['xiang'], '셰': ['xie'], '쎼': ['xie'],
  '신': ['xin'], '싱': ['xing'], '슝': ['xiong'], '시우': ['xiu'], '슈': ['xu', 'shu'], '쉬': ['xu'], '쉬안': ['xuan'], '쒄': ['xuan'], '쉐': ['xue'], '쉬에': ['xue'], '쉰': ['xun'],
  '야': ['ya'], '옌': ['yan'], '이엔': ['yan'], '양': ['yang'], '야오': ['yao'], '예': ['ye'], '이': ['yi'], '인': ['yin'], '잉': ['ying'],
  '융': ['yong'], '용': ['yong'], '요우': ['you'], '여우': ['you'], '유': ['you', 'yu'], '위': ['yu'], '위안': ['yuan'], '왠': ['yuan'], '위에': ['yue'], '웨': ['yue'], '윈': ['yun'],
  '짜': ['za', 'zha'], '짜이': ['zai', 'zhai'], '재': ['zai'], '짠': ['zan', 'zhan'], '짱': ['zang', 'zhang'], '짜오': ['zao', 'zhao'],
  '저': ['zhe', 'ze'], '쩌': ['zhe', 'ze'], '전': ['zhen', 'zen'], '쩐': ['zhen', 'zen'], '정': ['zheng', 'zeng'], '쩡': ['zheng', 'zeng'],
  '즈': ['zhi', 'zi'], '쯔': ['zhi', 'zi'], '중': ['zhong', 'zong'], '쫑': ['zhong', 'zong'], '저우': ['zhou', 'zou'], '쩌우': ['zhou', 'zou'],
  '쭈': ['zhu', 'zu'], '주아': ['zhua'], '주아이': ['zhuai'], '주안': ['zhuan', 'zuan'], '주앙': ['zhuang'], '주이': ['zhui', 'zui'], '준': ['zhun', 'zun'], '주오': ['zhuo', 'zuo'], '줘': ['zhuo', 'zuo']
};

function expandKoreanPhoneticToPinyins(korText) {
  const clean = String(korText || '').replace(/\s+/g, '');
  if (!clean || !/^[가-힣]+$/.test(clean)) return [];

  // 1) 전체가 단일 음절 매핑에 있는 경우 (예: "쓰", "처", "워", "하오")
  if (KOR_PHONETIC_TO_PINYIN[clean]) {
    return [KOR_PHONETIC_TO_PINYIN[clean]];
  }

  // 2) 다음절 한글 발음 분절 (예: "워쓰" -> ["워", "쓰"], "니하오" -> ["니", "하오"])
  const segments = [];
  let i = 0;
  while (i < clean.length) {
    if (i + 2 <= clean.length && KOR_PHONETIC_TO_PINYIN[clean.slice(i, i + 2)]) {
      segments.push(KOR_PHONETIC_TO_PINYIN[clean.slice(i, i + 2)]);
      i += 2;
    } else if (KOR_PHONETIC_TO_PINYIN[clean[i]]) {
      segments.push(KOR_PHONETIC_TO_PINYIN[clean[i]]);
      i += 1;
    } else {
      return [];
    }
  }
  return segments;
}

/**
 * Make Me a Hanzi (MMAH) 9,500자 획순 벡터 손글씨 인식 모델 비동기 선로딩
 * looseness=0.38 설정으로 흘려쓰기·획 연결·비정자 필기도 유연하게 허용합니다.
 */
export function preloadHandwritingModel() {
  if (mmahMatcher) return Promise.resolve(true);
  if (mmahLoadingPromise) return mmahLoadingPromise;
  if (typeof window === 'undefined' || !window.HanziLookup) {
    return Promise.resolve(false);
  }

  mmahLoadingPromise = new Promise((resolve) => {
    try {
      window.HanziLookup.init('mmah', './vendor/mmah.json', (ok) => {
        if (ok && window.HanziLookup.data && window.HanziLookup.data.mmah) {
          try {
            mmahMatcher = new window.HanziLookup.Matcher('mmah', 0.38);
            resolve(true);
            return;
          } catch {}
        }
        mmahLoadingPromise = null;
        resolve(false);
      });
    } catch {
      mmahLoadingPromise = null;
      resolve(false);
    }
  });
  return mmahLoadingPromise;
}

export function isStrokeVectorModelReady() {
  return Boolean(mmahMatcher);
}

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

function formatWordDisplayMeaning(item) {
  if (item.meaning) return item.meaning;
  if (item.kind === 'idiom') return `대만 초등 ${item.grade}학년 관용구·성어`;
  if (item.kind === 'phrase') return `대만 초등 ${item.grade}학년 실전 구문`;
  return `대만 초등 ${item.grade}학년 교과서 어휘`;
}

function hasKoreanChar(str) {
  return /[\uac00-\ud7a3]/.test(String(str || ''));
}

function classifyWordKind(word, explicitKind = null) {
  if (explicitKind) return explicitKind;
  const len = Array.from(String(word || '')).length;
  if (len >= 4) return 'idiom';
  if (len === 3) return 'phrase';
  return 'word';
}

function ensureWordIndex(allHanzi) {
  if (!dictIndex || dictIndex.allHanzi.length !== allHanzi.length) {
    buildDictionaryIndex(allHanzi);
  }
  if (wordIndex) return wordIndex;

  const byChar = new Map();
  const byWord = new Map();

  // 1) 큐레이션된 구문·관용구·성어 브리지 데이터를 최우선 맵으로 구성
  const bridgeMap = new Map();
  for (const row of PHRASE_BRIDGE_DATA) {
    const [phrase, zhuyin, meaning, nuance, exampleZh, exampleKo, grade, kind] = row;
    bridgeMap.set(phrase, {
      word: phrase,
      zhuyin: zhuyin || '',
      meaning: meaning || '',
      nuance: nuance || '',
      exampleZh: exampleZh || '',
      exampleKo: exampleKo || '',
      grade: Number(grade) || 4,
      kind: classifyWordKind(phrase, kind),
      hasRichContext: true
    });
  }

  const entries = [];
  const registerEntry = (rawObj) => {
    if (!rawObj.word || byWord.has(rawObj.word)) return;
    const zyCompact = String(rawObj.zhuyin || '').replace(/\s+/g, '');
    const zyToneless = zyCompact.replace(/[ˊˇˋ˙ˉ]/g, '');
    const obj = {
      word: rawObj.word,
      zhuyin: rawObj.zhuyin || '',
      zyCompact,
      zyToneless,
      meaning: rawObj.meaning || '',
      nuance: rawObj.nuance || '',
      exampleZh: rawObj.exampleZh || '',
      exampleKo: rawObj.exampleKo || '',
      grade: Number(rawObj.grade) || 6,
      kind: classifyWordKind(rawObj.word, rawObj.kind),
      hasRichContext: Boolean(rawObj.hasRichContext),
      hasKor: hasKoreanChar(rawObj.meaning)
    };
    byWord.set(obj.word, obj);
    entries.push(obj);

    const seenCh = new Set();
    for (const ch of Array.from(obj.word)) {
      if (seenCh.has(ch)) continue;
      seenCh.add(ch);
      if (!byChar.has(ch)) byChar.set(ch, []);
      byChar.get(ch).push(obj);
    }
  };

  // 2) ELEMENTARY_WORDS 등록 (bridgeMap에 한국어 해설·예문이 있으면 자동 업그레이드)
  for (const [word, zhuyin, meaning, grade] of ELEMENTARY_WORDS) {
    const rich = bridgeMap.get(word);
    if (rich) {
      registerEntry({
        ...rich,
        zhuyin: rich.zhuyin || zhuyin || '',
        grade: Math.min(rich.grade, Number(grade) || rich.grade)
      });
    } else {
      registerEntry({
        word,
        zhuyin: zhuyin || '',
        meaning: meaning || '',
        grade: Number(grade) || 6
      });
    }
  }

  // 3) ELEMENTARY_WORDS에 없던 큐레이션 관용구·구문도 모두 색인에 추가
  for (const rich of bridgeMap.values()) {
    registerEntry(rich);
  }

  // 글자별 색인 정렬: 저학년 우선 + 같은 학년 내에서는 한국어 해설/예문이 있는 유용한 표현 우선
  for (const list of byChar.values()) {
    list.sort((a, b) => {
      if (a.grade !== b.grade) return a.grade - b.grade;
      if (a.hasRichContext !== b.hasRichContext) return a.hasRichContext ? -1 : 1;
      if (a.hasKor !== b.hasKor) return a.hasKor ? -1 : 1;
      return Array.from(a.word).length - Array.from(b.word).length;
    });
  }

  wordIndex = { entries, byChar, byWord };
  return wordIndex;
}

/**
 * 특정 한자와 함께 만들 수 있는 초등 1~6학년 단어·구문·관용구를 저학년순으로 반환
 * kind: 'all' | 'word' (2자) | 'phrase_idiom' (3~4자 이상 구문·관용구)
 */
export function getElementaryWordsForChar(char, allHanzi, { limit = 40, kind = 'all' } = {}) {
  if (!char) return [];
  const wi = ensureWordIndex(allHanzi);
  let raw = wi.byChar.get(char) || [];
  if (kind === 'word') {
    raw = raw.filter((item) => item.kind === 'word');
  } else if (kind === 'phrase_idiom') {
    raw = raw.filter((item) => item.kind === 'phrase' || item.kind === 'idiom');
  }
  return raw.slice(0, limit).map((item) => ({
    ...item,
    displayMeaning: formatWordDisplayMeaning(item)
  }));
}

/**
 * 특정 한자 또는 단어가 포함된 대만 실전 회화 청크(문장 덩어리) 검색
 */
export function getChunksForQuery(query, { limit = 8 } = {}) {
  const q = String(query || '').trim();
  if (!q) return [];
  const lower = q.toLowerCase();
  const hits = [];
  for (const c of TAIWAN_CHUNKS) {
    if (
      c.trad.includes(q) ||
      (c.kor && c.kor.toLowerCase().includes(lower)) ||
      (c.literal && c.literal.toLowerCase().includes(lower))
    ) {
      hits.push(c);
      if (hits.length >= limit) break;
    }
  }
  return hits;
}

/**
 * 단어/관용구 1개의 실제 뜻·뉘앙스·예문·연관 청크를 반환 (교과서 어휘 탭 & 상세 시트용)
 */
export function getWordContextDetail(word, allHanzi, fallbackZhuyin = '') {
  const w = String(word || '').trim();
  if (!w) return null;
  const wi = ensureWordIndex(allHanzi);
  const found = wi.byWord.get(w);
  const kind = found ? found.kind : classifyWordKind(w);

  // 예문이 아직 없는 일반 2자 단어는 대만 실전 청크에서 해당 단어가 쓰인 실제 문장 자동 매칭
  let exampleZh = found?.exampleZh || '';
  let exampleKo = found?.exampleKo || '';
  if (!exampleZh) {
    const chunkHit = TAIWAN_CHUNKS.find((c) => c.trad.includes(w));
    if (chunkHit) {
      exampleZh = chunkHit.trad;
      exampleKo = chunkHit.kor;
    }
  }

  // 글자별 연관 구문/관용구 최대 6개 수집
  const relatedIdioms = [];
  const seenRel = new Set([w]);
  for (const ch of Array.from(w)) {
    const list = (wi.byChar.get(ch) || []).filter(
      (item) => (item.kind === 'phrase' || item.kind === 'idiom') && !seenRel.has(item.word)
    );
    for (const item of list.slice(0, 3)) {
      if (seenRel.has(item.word)) continue;
      seenRel.add(item.word);
      relatedIdioms.push({ ...item, displayMeaning: formatWordDisplayMeaning(item) });
      if (relatedIdioms.length >= 6) break;
    }
    if (relatedIdioms.length >= 6) break;
  }

  return {
    word: w,
    zhuyin: found?.zhuyin || fallbackZhuyin || '',
    meaning: found?.meaning || '',
    displayMeaning: found ? formatWordDisplayMeaning(found) : '',
    nuance: found?.nuance || '',
    exampleZh,
    exampleKo,
    grade: found?.grade || 1,
    kind,
    hasRichContext: Boolean(found?.hasRichContext || exampleZh),
    relatedIdioms
  };
}

/**
 * 옥편 단어 통합 검색 (번체/간체 단어 · 주음부호 · 한국어 뜻 · 한글 발음/병음 지원, 저학년순 정렬)
 */
export function searchElementaryWords(rawQuery, allHanzi, { limit = 36 } = {}) {
  const q = String(rawQuery || '').trim();
  if (!q) return [];
  const wi = ensureWordIndex(allHanzi);
  const byTrad = dictIndex?.byTrad;
  const bySimp = dictIndex?.bySimp;

  const chars = Array.from(q);
  const hasZhuyin = chars.some(isZhuyinChar);
  const cjkChars = chars.filter(isCjkHanzi);

  const exact = [];
  const partial = [];
  const seen = new Set();

  const pushMatch = (bucket, item) => {
    if (seen.has(item.word)) return;
    seen.add(item.word);
    bucket.push({
      ...item,
      displayMeaning: formatWordDisplayMeaning(item)
    });
  };

  // 1) 주음부호 단어 검색 (예: "ㄍㄨㄥ ㄔㄜ", "ㄕㄤˋ ㄅㄢ", "ㄏㄨㄛˇ")
  if (hasZhuyin) {
    const compact = q.replace(/\s+/g, '');
    const hasTone = /[ˊˇˋ˙ˉ]/.test(compact);
    const clean = compact.replace(/ˉ/g, '');
    const toneless = clean.replace(/[ˊˇˋ˙]/g, '');
    for (const item of wi.entries) {
      if (hasTone) {
        if (item.zyCompact === clean) pushMatch(exact, item);
        else if (item.zyCompact.includes(clean)) pushMatch(partial, item);
      } else if (toneless) {
        if (item.zyToneless === toneless) pushMatch(exact, item);
        else if (item.zyToneless.includes(toneless)) pushMatch(partial, item);
      }
      if (exact.length + partial.length >= limit * 2) break;
    }
    return [...exact, ...partial].slice(0, limit);
  }

  // 2) 한자(번체·간체) 단어 검색 (예: "火車", "公車", "学校", "車")
  if (cjkChars.length > 0) {
    // 간체 입력 시 번체로 변환한 검색어도 함께 생성
    const tradQuery = cjkChars
      .map((ch) => {
        if (byTrad?.has(ch)) return ch;
        const sh = bySimp?.get(ch);
        return sh && sh[0] ? sh[0].trad : ch;
      })
      .join('');

    for (const item of wi.entries) {
      if (item.word === q || item.word === tradQuery) {
        pushMatch(exact, item);
      } else if (item.word.includes(q) || item.word.includes(tradQuery)) {
        pushMatch(partial, item);
      }
      if (exact.length + partial.length >= limit * 2) break;
    }
    return [...exact, ...partial].slice(0, limit);
  }

  // 3) 한국어 뜻 또는 중국어 한글 음차 단어 검색 (예: "버스", "기차", "출근", "워쓰", "니하오")
  const lower = q.toLowerCase();
  for (const item of wi.entries) {
    if (!item.meaning) continue;
    const mLower = item.meaning.toLowerCase();
    if (mLower === lower) {
      pushMatch(exact, item);
    } else if (mLower.includes(lower)) {
      pushMatch(partial, item);
    }
    if (exact.length + partial.length >= limit * 2) break;
  }

  // 한글 음차 2음절 이상(예: "워쓰" -> 我是, "니하오" -> 你好) 매칭
  const phoneticSegments = expandKoreanPhoneticToPinyins(q);
  if (phoneticSegments.length >= 2 && byTrad) {
    for (const item of wi.entries) {
      const wChars = Array.from(item.word);
      if (wChars.length !== phoneticSegments.length) continue;
      let ok = true;
      for (let i = 0; i < wChars.length; i++) {
        const h = byTrad.get(wChars[i]);
        if (!h || !phoneticSegments[i].includes(stripPinyinTone(h.pinyin))) {
          ok = false;
          break;
        }
      }
      if (ok) pushMatch(exact, item);
      if (exact.length + partial.length >= limit * 2) break;
    }
  }

  return [...exact, ...partial].slice(0, limit);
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
      wordResults: searchElementaryWords(q, allHanzi, { limit: 24 }),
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
      wordResults: searchElementaryWords(q, allHanzi, { limit: 30 }),
      results: matchedItems
    };
  }

  // 3) 한국어 뜻·훈음, 알파벳 병음, 또는 중국어 한글 음차("쓰", "워쓰", "처", "니하오") 검색
  const lower = q.toLowerCase();
  const exactMatches = [];
  const phoneticMatches = [];
  const partialMatches = [];
  const seenTextIds = new Set();

  // 3-A) 한글 음차(중국어 발음) 매칭 (예: "쓰" -> shi/si, "처" -> che, "워쓰" -> wo + shi)
  const phoneticSegments = expandKoreanPhoneticToPinyins(q);
  const singlePhoneticSet = phoneticSegments.length === 1 ? new Set(phoneticSegments[0]) : null;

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
      if (!seenTextIds.has(h.id)) {
        seenTextIds.add(h.id);
        exactMatches.push(h);
      }
    } else if (singlePhoneticSet && singlePhoneticSet.has(pyPlain)) {
      if (!seenTextIds.has(h.id)) {
        seenTextIds.add(h.id);
        phoneticMatches.push(h);
      }
    } else if (
      hun.includes(q) ||
      mean.includes(q) ||
      wMean.includes(q) ||
      (lower.length >= 2 && pyPlain.startsWith(lower))
    ) {
      if (!seenTextIds.has(h.id)) {
        seenTextIds.add(h.id);
        partialMatches.push(h);
      }
    }
  }

  // 다음절 한글 음차 (예: "워쓰" -> 我, 是 / "니하오" -> 你, 好) 각 음절별 대표 한자 상위 매칭
  if (phoneticSegments.length >= 2) {
    for (const pyList of phoneticSegments) {
      const segSet = new Set(pyList);
      let added = 0;
      for (const h of allHanzi) {
        if (segSet.has(stripPinyinTone(h.pinyin)) && !seenTextIds.has(h.id)) {
          seenTextIds.add(h.id);
          phoneticMatches.push(h);
          added++;
          if (added >= 6) break;
        }
      }
    }
  }

  return {
    mode: 'text',
    query: q,
    symbolHit: null,
    sentenceBreakdown: null,
    wordResults: searchElementaryWords(q, allHanzi, { limit: 30 }),
    results: [...exactMatches, ...phoneticMatches, ...partialMatches].slice(0, 60)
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
 * - 1순위: HanziLookupJS(MMAH 9,500자 획순 벡터 모델) + 대만 번체 초등한자 우선 가중치
 * - 2순위: 주음부호(4획 이하) 및 모델 로딩 중 오프라인 비트맵 폴백
 */
export function recognizeHandwrittenChar(strokesPolylines, canvasSize, { targetScope = 'all', topK = 10 } = {}) {
  if (!strokesPolylines || !strokesPolylines.length) return [];

  // 1) MMAH 9,500자 획순 벡터 모델이 준비되었고 한자 검색을 포함하는 경우 (정확도 대폭 향상!)
  if (mmahMatcher && targetScope !== 'zhuyin' && window.HanziLookup) {
    const rawStrokes = strokesPolylines
      .filter((poly) => poly && poly.length > 0)
      .map((poly) => {
        if (poly.length === 1) {
          const p = poly[0];
          return [
            [Math.round(p.x), Math.round(p.y)],
            [Math.round(p.x + 2), Math.round(p.y + 2)]
          ];
        }
        return poly.map((p) => [Math.round(p.x), Math.round(p.y)]);
      });

    if (rawStrokes.length) {
      let rawMatches = [];
      try {
        const analyzed = new window.HanziLookup.AnalyzedCharacter(rawStrokes);
        mmahMatcher.match(analyzed, 36, (matches) => {
          rawMatches = matches || [];
        });
      } catch {
        rawMatches = [];
      }

      if (rawMatches.length) {
        const tradMap = dictIndex?.byTrad || null;
        const scoreMap = new Map();

        // (A) 유연한 획순 벡터 모델(MMAH looseness=0.38) 점수 반영
        for (const m of rawMatches) {
          const ch = m.character;
          if (!ch) continue;
          const prev = scoreMap.get(ch) || { mmah: 0, shape: 0, isZhuyin: false };
          prev.mmah = Math.max(prev.mmah, Math.max(0, Math.min(1, m.score || 0)));
          scoreMap.set(ch, prev);
        }

        // (B) 획순·연결필기 무관 2D 형상(Spatial+HOG) 앙상블 점수 합산 (흘려쓰기·획순 오류 보완!)
        const shapeHits = recognizeWithBitmapFallback(strokesPolylines, canvasSize, {
          targetScope: 'hanzi',
          topK: 28
        });
        for (const sh of shapeHits) {
          if (!sh.char) continue;
          const prev = scoreMap.get(sh.char) || { mmah: 0, shape: 0, isZhuyin: false };
          // shape score는 대략 0.45~1.05 범위이므로 0..1로 정규화
          prev.shape = Math.max(prev.shape, Math.max(0, Math.min(1, sh.score)));
          scoreMap.set(sh.char, prev);
        }

        const scored = [];
        for (const [ch, st] of scoreMap.entries()) {
          const dictEntry = tradMap ? tradMap.get(ch) : null;
          const inTwDict = Boolean(dictEntry);
          const levelBoost = dictEntry ? Math.max(0.05, 0.16 - (dictEntry.level - 1) * 0.018) : 0;
          // 두 모델 모두 높으면 시너지, 흘려써서 획순이 틀어져도 형상 점수로 구제!
          const combined =
            st.mmah > 0 && st.shape > 0
              ? st.mmah * 0.56 + st.shape * 0.44 + 0.06
              : st.mmah > 0
                ? st.mmah * 0.88
                : st.shape * 0.78;
          scored.push({
            char: ch,
            isZhuyin: false,
            score: combined + levelBoost,
            inDict: inTwDict
          });
        }

        // 4획 이하이고 전체 모드일 때는 주음부호 상위 1~2개도 보조 후보로 합산
        if (targetScope === 'all' && rawStrokes.length <= 4) {
          const zyFallback = recognizeWithBitmapFallback(strokesPolylines, canvasSize, {
            targetScope: 'zhuyin',
            topK: 2
          });
          for (const z of zyFallback) {
            if (z.score > 0.78 && !scoreMap.has(z.char)) {
              scored.push({ char: z.char, isZhuyin: true, score: z.score * 0.72, inDict: true });
            }
          }
        }

        scored.sort((a, b) => b.score - a.score);
        return scored.slice(0, topK);
      }
    }
  } else if (!mmahMatcher && !mmahLoadingPromise) {
    preloadHandwritingModel();
  }

  // 2) 주음 전용 또는 모델 로딩 직전 폴백
  return recognizeWithBitmapFallback(strokesPolylines, canvasSize, { targetScope, topK });
}

function recognizeWithBitmapFallback(strokesPolylines, canvasSize, { targetScope = 'all', topK = 10 } = {}) {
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
