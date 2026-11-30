// 주음부호(ㄅㄆㄇㄈ / Bopomofo) 37자 + 5성조 완전 학습 데이터
// 성모 21자, 개음(결합모음 매개) 3자, 운모 13자 (총 37자)

export const ZHUYIN_TONES = [
  {
    id: 'tone1',
    mark: 'ˉ',
    displayMark: '(무표기 / ˉ)',
    number: 1,
    name: '제1성 (음평)',
    contour: '55 ━━━',
    pitchDesc: '도~솔 중 높은 음(솔)을 평평하고 길게 유지',
    tip: '음높이가 흔들리거나 끝이 떨어지지 않게 일정하게 쭉 뻗어주세요.',
    example: { hanzi: '媽', simp: '妈', zhuyin: 'ㄇㄚ', meaning: '엄마' }
  },
  {
    id: 'tone2',
    mark: 'ˊ',
    displayMark: 'ˊ',
    number: 2,
    name: '제2성 (양평)',
    contour: '35 ╱',
    pitchDesc: '중간 음에서 높은 음으로 "네?" 하고 묻듯 매끄럽게 상승',
    tip: '초반에 너무 낮게 깔지 말고 중간 높이에서 단번에 힘있게 끌어올리세요.',
    example: { hanzi: '麻', simp: '麻', zhuyin: 'ㄇㄚˊ', meaning: '삼(마), 저리다' }
  },
  {
    id: 'tone3',
    mark: 'ˇ',
    displayMark: 'ˇ',
    number: 3,
    name: '제3성 (상성)',
    contour: '214 ╲╱ (실전 반3성: 21 ╲)',
    pitchDesc: '낮은 음으로 꾹 눌렀다가 살짝 올라감 (대만 실전에서는 낮게 내리는 반3성이 핵심!)',
    tip: '한국인이 끝을 너무 높이 올려 2성과 헷갈리기 쉽습니다. 목을 낮게 깔아주는 데 집중하세요!',
    example: { hanzi: '馬', simp: '马', zhuyin: 'ㄇㄚˇ', meaning: '말(馬)' }
  },
  {
    id: 'tone4',
    mark: 'ˋ',
    displayMark: 'ˋ',
    number: 4,
    name: '제4성 (거성)',
    contour: '51 ╲',
    pitchDesc: '가장 높은 음에서 아래로 단호하고 빠르게 뚝 떨어짐',
    tip: '화난 것처럼 세게 소리치기보다, 높은 시작점에서 빠르게 꽂아 내리세요.',
    example: { hanzi: '罵', simp: '骂', zhuyin: 'ㄇㄚˋ', meaning: '꾸짖다' }
  },
  {
    id: 'tone5',
    mark: '˙',
    displayMark: '˙ (글자 위/앞 점)',
    number: 5,
    name: '경성 (輕聲)',
    contour: '• (짧고 가볍게)',
    pitchDesc: '앞 글자에 기대어 힘 빼고 짧게 톡 찍듯 발음 (주음부호에서는 맨 앞/위에 ˙ 표시)',
    tip: '길게 끌지 말고 박자를 절반으로 줄여 가볍게 얹어주세요.',
    example: { hanzi: '嗎', simp: '吗', zhuyin: '˙ㄇㄚ', meaning: '~입니까?' }
  }
];

export const ZHUYIN_GROUPS = [
  { id: 'all', label: '전체 37자', desc: '성모 21 + 개음 3 + 운모 13' },
  { id: 'initial', label: '성모 (21)', desc: '첫소리 자음 역할' },
  { id: 'medial', label: '개음 (3)', desc: '성모와 운모를 잇는 반모음(ㄧ·ㄨ·ㄩ)' },
  { id: 'final', label: '운모 (13)', desc: '가운데/끝소리 모음·받침 역할' }
];

export const ZHUYIN_SYMBOLS = [
  // === 1. 입술소리 (순음 脣音) ===
  {
    symbol: 'ㄅ',
    type: 'initial',
    subGroup: '입술소리 (순음)',
    pinyin: 'b',
    readSound: 'ㄅㄛ (보)',
    koreanApprox: 'ㅂ (된소리 ㅃ에 가까운 무기음)',
    originHanzi: '包 (쌀 포)',
    mnemonic: '보자기(包)의 윗부분 모양 → "보자기 ㄅ(ㅂ)"',
    articulation: '두 입술을 붙였다 떼며 바람을 거의 내보내지 않고 깔끔하게 발음합니다.',
    commonMistake: '한국어 첫소리 "ㅂ"처럼 바람을 섞으면 ㄆ(p)로 들릴 수 있으니 약간 "ㅃ" 느낌으로 단단하게 내세요.',
    sample: { hanzi: '爸', simp: '爸', zhuyin: 'ㄅㄚˋ', meaning: '아빠 (4성)' }
  },
  {
    symbol: 'ㄆ',
    type: 'initial',
    subGroup: '입술소리 (순음)',
    pinyin: 'p',
    readSound: 'ㄆㄛ (포)',
    koreanApprox: 'ㅍ (거센 입술소리)',
    originHanzi: '攴 (칠 복)',
    mnemonic: '숫자 5나 파이(π) 비슷 + 툭 치는 모양 → "팡! 터지는 ㄆ(ㅍ)"',
    articulation: '입앞에 휴지를 대면 확 흔들릴 정도로 두 입술 사이로 바람을 강하게 터뜨립니다.',
    commonMistake: '바람 세기가 약하면 ㄅ과 구별되지 않습니다. 숨을 확실히 뱉어주세요.',
    sample: { hanzi: '朋', simp: '朋', zhuyin: 'ㄆㄥˊ', meaning: '벗 붕 / 친구 (2성)' }
  },
  {
    symbol: 'ㄇ',
    type: 'initial',
    subGroup: '입술소리 (순음)',
    pinyin: 'm',
    readSound: 'ㄇㄛ (모)',
    koreanApprox: 'ㅁ',
    originHanzi: '冪 (덮을 멱)',
    mnemonic: '모자나 터널 입구 모양(ㅁ 윗부분) → "모자 쓴 ㄇ(ㅁ)"',
    articulation: '입술을 다물고 코로 울림을 내보내며 부드럽게 발음합니다.',
    commonMistake: '한국어 "ㅁ"과 거의 같아 가장 발음하기 편한 소리입니다.',
    sample: { hanzi: '媽', simp: '妈', zhuyin: 'ㄇㄚ', meaning: '엄마 (1성)' }
  },
  {
    symbol: 'ㄈ',
    type: 'initial',
    subGroup: '입술소리 (순음)',
    pinyin: 'f',
    readSound: 'ㄈㄛ (포/fo)',
    koreanApprox: '영어 f (순치음)',
    originHanzi: '匚 (상자 방)',
    mnemonic: '오른쪽이 뚫린 상자 모양, 영어 F를 뒤집은 듯한 직각 → "바람 부는 ㄈ(f)"',
    articulation: '윗니 끝을 아랫입술에 살짝 대고 그 틈으로 바람을 스치듯 내보냅니다.',
    commonMistake: '두 입술을 붙여서 한국어 "ㅍ"으로 내면 틀립니다! 반드시 "윗니 + 아랫입술" 마찰음으로 내세요.',
    sample: { hanzi: '飛', simp: '飞', zhuyin: 'ㄈㄟ', meaning: '날 비 / 날다 (1성)' }
  },

  // === 2. 혀끝소리 (설첨음 舌尖音) ===
  {
    symbol: 'ㄉ',
    type: 'initial',
    subGroup: '혀끝소리 (설첨음)',
    pinyin: 'd',
    readSound: 'ㄉㄜ (더)',
    koreanApprox: 'ㄷ (된소리 ㄸ에 가까운 무기음)',
    originHanzi: '刀 (칼 도)',
    mnemonic: '칼 도(刀)에서 삐침이 합쳐진 모양 → "도(刀)의 ㄉ(ㄷ)"',
    articulation: '혀끝을 윗잇몸에 단단히 댔다가 떼며 바람 없이 깔끔하게 발음합니다.',
    commonMistake: '바람이 새면 ㄊ(t)로 들립니다. "따/떠"처럼 긴장감 있게 시작하세요.',
    sample: { hanzi: '大', simp: '大', zhuyin: 'ㄉㄚˋ', meaning: '클 대 / 크다 (4성)' }
  },
  {
    symbol: 'ㄊ',
    type: 'initial',
    subGroup: '혀끝소리 (설첨음)',
    pinyin: 't',
    readSound: 'ㄊㄜ (터)',
    koreanApprox: 'ㅌ (거센 혀끝소리)',
    originHanzi: '突/子 (아이 자 거꾸로)',
    mnemonic: '우산이나 돛대(t) 모양 → "타고 오르는 ㄊ(ㅌ)"',
    articulation: '혀끝을 윗잇몸에서 떼면서 강한 바람을 내뿜습니다.',
    commonMistake: '끝모음 "ㄜ"와 결합할 때 "트어"처럼 입을 자연스럽게 반쯤 열어주세요.',
    sample: { hanzi: '他', simp: '他', zhuyin: 'ㄊㄚ', meaning: '그 / 다른 타 (1성)' }
  },
  {
    symbol: 'ㄋ',
    type: 'initial',
    subGroup: '혀끝소리 (설첨음)',
    pinyin: 'n',
    readSound: 'ㄋㄜ (너)',
    koreanApprox: 'ㄴ',
    originHanzi: '乃 (이에 내)',
    mnemonic: '한자 乃(내)의 왼쪽 획 → "내(乃) 이름의 ㄋ(ㄴ)"',
    articulation: '혀끝을 윗잇몸에 붙이고 콧소리로 울려 발음합니다.',
    commonMistake: 'ㄌ(l)과 구별되도록 코 울림(비음)을 분명하게 넣어주세요.',
    sample: { hanzi: '你', simp: '你', zhuyin: 'ㄋㄧˇ', meaning: '너 니 / 당신 (3성)' }
  },
  {
    symbol: 'ㄌ',
    type: 'initial',
    subGroup: '혀끝소리 (설첨음)',
    pinyin: 'l',
    readSound: 'ㄌㄜ (러)',
    koreanApprox: 'ㄹ (영어 l 설측음)',
    originHanzi: '力 (힘 력)',
    mnemonic: '힘 력(力) 글자 모양 그대로! → "힘 력(力)의 ㄌ(ㄹ)"',
    articulation: '혀끝을 윗잇몸에 가볍게 튕기며 혀 양옆으로 공기를 흘려보냅니다.',
    commonMistake: '권설음 ㄖ(r)처럼 혀를 말지 말고, 혀끝을 윗잇몸에 또렷하게 닿았다 떼세요.',
    sample: { hanzi: '來', simp: '来', zhuyin: 'ㄌㄞˊ', meaning: '올 래 / 오다 (2성)' }
  },

  // === 3. 혀뿌리소리 (설근음 舌根音) ===
  {
    symbol: 'ㄍ',
    type: 'initial',
    subGroup: '혀뿌리소리 (설근음)',
    pinyin: 'g',
    readSound: 'ㄍㄜ (거)',
    koreanApprox: 'ㄱ (된소리 ㄲ에 가까운 무기음)',
    originHanzi: '巜 (도랑 괴)',
    mnemonic: '기역(ㄱ) 두 개가 나란히 꺾인 모양 → "쌍기역 느낌 ㄍ(ㄱ/ㄲ)"',
    articulation: '혀뿌리를 여린입천장에 붙였다 떼며 바람 없이 깔끔하게 소리냅니다.',
    commonMistake: '바람을 섞지 말고 "꺼/까"에 가깝게 맑은 무기음으로 내세요.',
    sample: { hanzi: '國', simp: '国', zhuyin: 'ㄍㄨㄛˊ', meaning: '나라 국 (2성)' }
  },
  {
    symbol: 'ㄎ',
    type: 'initial',
    subGroup: '혀뿌리소리 (설근음)',
    pinyin: 'k',
    readSound: 'ㄎㄜ (커)',
    koreanApprox: 'ㅋ (거센 혀뿌리소리)',
    originHanzi: '丂 (공교할 교)',
    mnemonic: '한글 "ㅋ" 아래가 살짝 꺾인 모양! → "모양도 소리도 ㄎ(ㅋ)"',
    articulation: '혀뿌리에서 목 밖으로 거센 숨을 탁 터뜨리며 내보냅니다.',
    commonMistake: '목에 과도하게 가래 끓는 마찰을 주면 ㄏ(h)가 되니 깔끔하게 터뜨리세요.',
    sample: { hanzi: '看', simp: '看', zhuyin: 'ㄎㄢˋ', meaning: '볼 간 / 보다 (4성)' }
  },
  {
    symbol: 'ㄏ',
    type: 'initial',
    subGroup: '혀뿌리소리 (설근음)',
    pinyin: 'h',
    readSound: 'ㄏㄜ (허)',
    koreanApprox: 'ㅎ (목 안쪽 마찰음)',
    originHanzi: '厂 (기슭 한)',
    mnemonic: '언덕 기슭 한(厂) 그대로! → "한(厂)숨 쉬듯 하~ ㄏ(ㅎ)"',
    articulation: '혀뿌리를 여린입천장 가까이 대고 목 안쪽에서 따뜻한 입김을 불듯 마찰시킵니다.',
    commonMistake: '한국어 "ㅎ"보다 목 뒤쪽 마찰이 조금 더 깊고 선명합니다.',
    sample: { hanzi: '好', simp: '好', zhuyin: 'ㄏㄠˇ', meaning: '좋을 호 / 좋다 (3성)' }
  },

  // === 4. 혓바닥소리 (설면음 舌面音 - ㄧ·ㄩ와만 결합!) ===
  {
    symbol: 'ㄐ',
    type: 'initial',
    subGroup: '혓바닥소리 (설면음)',
    pinyin: 'j',
    readSound: 'ㄐㄧ (지)',
    koreanApprox: 'ㅈ (된소리 ㅉ에 가까운 무기음)',
    originHanzi: '糾 (얽힐 규)',
    mnemonic: '수직선에 갈고리가 걸린 모양 → "집게로 집는 ㄐ(ㅈ/ㅉ)"',
    articulation: '혀끝은 아랫니 뒤에 두고, 혓바닥 앞면을 입천장에 넓게 붙였다 뗍니다.',
    commonMistake: '항상 ㄧ(i) 또는 ㄩ(ü) 모음과만 결합합니다! 입꼬리를 살짝 옆으로 당기며 또렷하게 내세요.',
    sample: { hanzi: '家', simp: '家', zhuyin: 'ㄐㄧㄚ', meaning: '집 가 (1성)' }
  },
  {
    symbol: 'ㄑ',
    type: 'initial',
    subGroup: '혓바닥소리 (설면음)',
    pinyin: 'q',
    readSound: 'ㄑㄧ (치)',
    koreanApprox: 'ㅊ (거센 혓바닥소리)',
    originHanzi: '巛 (내 천)',
    mnemonic: '부등호(<)처럼 날카롭게 꺾인 화살촉 → "칙! 바람 새는 ㄑ(ㅊ)"',
    articulation: 'ㄐ과 같은 혀 위치에서 바람을 강하게 내뿜으며 마찰·파열시킵니다.',
    commonMistake: '혀를 말면 ㄔ(ch)가 됩니다! 혀끝은 반드시 아랫니 뒤에 고정하세요.',
    sample: { hanzi: '七', simp: '七', zhuyin: 'ㄑㄧ', meaning: '일곱 칠 (1성)' }
  },
  {
    symbol: 'ㄒ',
    type: 'initial',
    subGroup: '혓바닥소리 (설면음)',
    pinyin: 'x',
    readSound: 'ㄒㄧ (시)',
    koreanApprox: 'ㅅ ("시" 할 때의 부드러운 ㅅ)',
    originHanzi: '下 (아래 하)',
    mnemonic: '아래 하(下)에서 점 하나 뺀 모양(ㅜ 비슷) → "시원하게 내려가는 ㄒ(ㅅ)"',
    articulation: '혀끝을 아랫니 뒤에 대고 혓바닥과 입천장 사이로 맑은 바람 소리를 냅니다.',
    commonMistake: 'ㄕ(권설음)나 ㄙ(치음)와 구분되도록 입을 살짝 옆으로 미소 짓듯 펴주세요.',
    sample: { hanzi: '學', simp: '学', zhuyin: 'ㄒㄩㄝˊ', meaning: '배울 학 / 배우다 (2성)' }
  },

  // === 5. 혀말이소리 (권설음 翹舌音) ===
  {
    symbol: 'ㄓ',
    type: 'initial',
    subGroup: '혀말이소리 (권설음)',
    pinyin: 'zh',
    readSound: 'ㄓ (즈r)',
    koreanApprox: '혀 말아 내는 ㅈ/ㅉ',
    originHanzi: '之 (갈 지)',
    mnemonic: '갈 지(之)의 옛 글자 모양 → "지(之)의 혀말이 ㄓ(zh)"',
    articulation: '혀끝을 단단한 입천장(경구개) 앞쪽으로 살짝 들어 올려 붙였다 뗍니다. 단독 음절로도 쓰입니다!',
    commonMistake: '혀를 너무 과하게 목구멍까지 말지 말고, 윗잇몸 바로 뒤 움푹 들어간 천장에 혀끝을 세우세요.',
    sample: { hanzi: '知', simp: '知', zhuyin: 'ㄓ', meaning: '알 지 / 알다 (1성)' }
  },
  {
    symbol: 'ㄔ',
    type: 'initial',
    subGroup: '혀말이소리 (권설음)',
    pinyin: 'ch',
    readSound: 'ㄔ (츠r)',
    koreanApprox: '혀 말아 내는 ㅊ',
    originHanzi: '彳 (조금 걸을 척)',
    mnemonic: '두인변(彳) 모양 그대로! → "척척 걸으며 ㄔ(ch)"',
    articulation: 'ㄓ 위치에서 혀끝을 들어 올린 채 강한 바람을 터뜨립니다.',
    commonMistake: 'ㄑ(치)이나 ㄘ(츠)와 섞이지 않도록 입술을 약간 앞으로 내밀며 굵은 바람 소리를 내세요.',
    sample: { hanzi: '吃', simp: '吃', zhuyin: 'ㄔ', meaning: '먹을 흘 / 먹다 (1성)' }
  },
  {
    symbol: 'ㄕ',
    type: 'initial',
    subGroup: '혀말이소리 (권설음)',
    pinyin: 'sh',
    readSound: 'ㄕ (스r)',
    koreanApprox: '혀 말아 내는 영어 sh 비슷',
    originHanzi: '尸 (주검 시)',
    mnemonic: '주검 시(尸) 한자 그대로! → "시(尸)의 권설음 ㄕ(sh)"',
    articulation: '혀끝을 입천장 쪽으로 들어 올린 상태에서 그 틈으로 바람을 내보냅니다.',
    commonMistake: 'ㄙ(s)와 구별이 핵심! "師(ㄕ)"와 "四(ㄙˋ)"를 번갈아 발음하며 혀 높이를 느껴보세요.',
    sample: { hanzi: '十', simp: '十', zhuyin: 'ㄕˊ', meaning: '열 십 / 10 (2성)' }
  },
  {
    symbol: 'ㄖ',
    type: 'initial',
    subGroup: '혀말이소리 (권설음)',
    pinyin: 'r',
    readSound: 'ㄖ (르r)',
    koreanApprox: '영어 r + 부드러운 마찰 울림',
    originHanzi: '日 (날 일)',
    mnemonic: '날 일(日)에서 가운데 획만 뺀 네모! → "일(日)요일의 ㄖ(r)"',
    articulation: 'ㄕ 위치에서 혀끝을 입천장에 닿지 않게 띄우고 성대를 울려 부드럽게 공명시킵니다.',
    commonMistake: 'ㄌ(l)처럼 혀가 잇몸에 닿으면 안 됩니다! 혀가 공중에 떠 있어야 합니다.',
    sample: { hanzi: '人', simp: '人', zhuyin: 'ㄖㄣˊ', meaning: '사람 인 (2성)' }
  },

  // === 6. 앞니소리 (설치음 舌齒音) ===
  {
    symbol: 'ㄗ',
    type: 'initial',
    subGroup: '앞니소리 (설치음)',
    pinyin: 'z',
    readSound: 'ㄗ (쯔)',
    koreanApprox: '혀 펴고 앞니 뒤에서 내는 ㅉ',
    originHanzi: '卩 (병부 절)',
    mnemonic: '무릎 꿇은 병부 절(卩) 모양 → "절(卩)의 앞니소리 ㄗ(z)"',
    articulation: '혀를 평평하게 펴서 혀끝을 윗니 뒷면에 살짝 대었다 떼며 짧고 맑게 발음합니다.',
    commonMistake: '혀가 위로 들리면 ㄓ(zh)가 됩니다. 앞니 사이로 얇고 날카로운 소리를 만드세요.',
    sample: { hanzi: '字', simp: '字', zhuyin: 'ㄗˋ', meaning: '글자 자 (4성)' }
  },
  {
    symbol: 'ㄘ',
    type: 'initial',
    subGroup: '앞니소리 (설치음)',
    pinyin: 'c',
    readSound: 'ㄘ (츠)',
    koreanApprox: '앞니 사이로 바람 빼는 ㅊ ("츠")',
    originHanzi: '七 (일곱 칠 변형)',
    mnemonic: '일곱 칠(七)과 닮았지만 위가 트인 모양 → "츠~ 바람 새는 ㄘ(c)"',
    articulation: 'ㄗ 위치(윗니 뒤)에서 강한 바람을 치아 사이로 새어 나가게 합니다.',
    commonMistake: 'ㄑ(치)은 "이" 모음 계열, ㄘ(츠)는 "으/아/오" 계열 앞니 파찰음입니다.',
    sample: { hanzi: '菜', simp: '菜', zhuyin: 'ㄘㄞˋ', meaning: '나물 채 / 요리 (4성)' }
  },
  {
    symbol: 'ㄙ',
    type: 'initial',
    subGroup: '앞니소리 (설치음)',
    pinyin: 's',
    readSound: 'ㄙ (쓰)',
    koreanApprox: '앞니 사이 ㅅ/ㅆ ("쓰")',
    originHanzi: '私 (사사로울 사의 옛글자 厶)',
    mnemonic: '마늘 모(厶) 삼각형 모양 → "사(私)사로울 사의 ㄙ(s)"',
    articulation: '위아래 앞니를 가까이 대고 혀끝을 이 뒤에 둔 채 "쓰~" 하고 맑은 마찰음을 냅니다.',
    commonMistake: '대만 중국어에서는 ㄕ와 ㄙ 구분을 명확히 연습하면 발음이 훨씬 또렷해집니다.',
    sample: { hanzi: '四', simp: '四', zhuyin: 'ㄙˋ', meaning: '넉 사 / 4 (4성)' }
  },

  // === 7. 개음 / 결합운모 매개모음 (介音 3자) ===
  {
    symbol: 'ㄧ',
    type: 'medial',
    subGroup: '개음 (매개모음)',
    pinyin: 'i / yi',
    readSound: 'ㄧ (이)',
    koreanApprox: 'ㅣ (이)',
    originHanzi: '一 (한 일)',
    mnemonic: '한 일(一)을 세로(또는 가로) 획 하나로! → "일(一)은 소리도 ㄧ(이)!"',
    articulation: '입꼬리를 양옆으로 당기고 혀를 높게 들어 "이" 하고 맑게 소리냅니다. 세로쓰기 시 ─, 가로쓰기 시 │로 보입니다.',
    commonMistake: '단독으로도 쓰이고(一 ㄧ), ㄐ·ㄑ·ㄒ 뒤나 복운모(ㄧㄚ, ㄧㄠ, ㄧㄢ 등)의 연결고리로도 활약합니다.',
    sample: { hanzi: '一', simp: '一', zhuyin: 'ㄧ', meaning: '한 일 / 숫자 1 (1성)' }
  },
  {
    symbol: 'ㄨ',
    type: 'medial',
    subGroup: '개음 (매개모음)',
    pinyin: 'u / wu',
    readSound: 'ㄨ (우)',
    koreanApprox: 'ㅜ (우)',
    originHanzi: '五 (다섯 오의 옛글자 乂)',
    mnemonic: '알파벳 X 모양 = 옛 한자 다섯 오(五/乂) → "오(wu)보다 입 모아 ㄨ(우)!"',
    articulation: '입술을 동그랗게 앞으로 쭉 내밀어 "우" 소리를 냅니다.',
    commonMistake: '한국어 "우"보다 입술을 더 작고 둥글게 오므려야 ㄨㄛ(워), ㄨㄢ(완) 결합이 정확해집니다.',
    sample: { hanzi: '五', simp: '五', zhuyin: 'ㄨˇ', meaning: '다섯 오 / 숫자 5 (3성)' }
  },
  {
    symbol: 'ㄩ',
    type: 'medial',
    subGroup: '개음 (매개모음)',
    pinyin: 'ü / yu',
    readSound: 'ㄩ (위)',
    koreanApprox: '입술 오므린 채 내는 "위" (독일어 ü)',
    originHanzi: '凵 (입 벌릴 감 / 그릇 모양)',
    mnemonic: '위가 열린 어항/컵 모양(凵) → "입술을 컵처럼 동그랗게 모아 ㄩ(위)!"',
    articulation: '먼저 "이(ㄧ)" 소리를 길게 내면서, 혀 위치는 그대로 두고 입술만 동그랗게 오므려 보세요!',
    commonMistake: '한국어 "위(wi)"처럼 입술이 처음에 둥글었다가 옆으로 펴지면 틀립니다! 처음부터 끝까지 입술을 둥글게 고정하세요.',
    sample: { hanzi: '魚', simp: '鱼', zhuyin: 'ㄩˊ', meaning: '물고기 어 (2성)' }
  },

  // === 8. 단운모 (單韻母 4자) ===
  {
    symbol: 'ㄚ',
    type: 'final',
    subGroup: '단운모',
    pinyin: 'a',
    readSound: 'ㄚ (아)',
    koreanApprox: 'ㅏ (크게 벌린 아)',
    originHanzi: '丫 (갈래 아)',
    mnemonic: '나뭇가지가 두 갈래로 벌어진 모양(丫), 입을 아~ 벌린 모습 → "아~ 벌리는 ㄚ(아)"',
    articulation: '한국어 "아"보다 입을 위아래로 시원하게 더 크게 열어 밝게 소리냅니다.',
    commonMistake: '입을 작게 벌리면 어두운 소리가 납니다. 치과에서 "아~" 하듯 활짝 여세요.',
    sample: { hanzi: '八', simp: '八', zhuyin: 'ㄅㄚ', meaning: '여덟 팔 / 숫자 8 (1성)' }
  },
  {
    symbol: 'ㄛ',
    type: 'final',
    subGroup: '단운모',
    pinyin: 'o',
    readSound: 'ㄛ (오)',
    koreanApprox: 'ㅗ (입술 둥근 오/워 사이)',
    originHanzi: '呵 (숨 내쉴 가 오른쪽 ㄎ 변형)',
    mnemonic: '숫자 5의 윗부분 같은 갈고리 → "오! 놀라는 ㄛ(오)"',
    articulation: '입술을 둥글게 모아 "오" 소리를 내며, 대만식에서는 ㄅ·ㄆ·ㄇ·ㄈ 뒤(ㄅㄛ, ㄆㄛ, ㄇㄛ, ㄈㄛ)에서 깔끔한 "오/워"로 발음됩니다.',
    commonMistake: 'ㄜ(어)와 헷갈리지 않게 입술의 둥근 모양을 유지하세요.',
    sample: { hanzi: '我', simp: '我', zhuyin: 'ㄨㄛˇ', meaning: '나 아 / 나 (3성)' }
  },
  {
    symbol: 'ㄜ',
    type: 'final',
    subGroup: '단운모',
    pinyin: 'e',
    readSound: 'ㄜ (어/으어)',
    koreanApprox: 'ㅡ에서 ㅓ로 자연스럽게 이어지는 소리',
    originHanzi: 'ㄛ에서 가로획이 뻗은 파생 글자',
    mnemonic: 'ㄛ에 왼쪽 머리가 더 붙은 모양 → "어? 하고 묻는 ㄜ(으어)"',
    articulation: '입술을 둥글리지 않고 자연스럽게 반쯤 벌린 채 목 뒤쪽에서 "으어" 하고 소리냅니다.',
    commonMistake: '단순한 한국어 "어"보다 혀뿌리가 살짝 뒤에 있어 "으어" 느낌이 납니다.',
    sample: { hanzi: '哥', simp: '哥', zhuyin: 'ㄍㄜ', meaning: '형 가 / 오빠·형 (1성)' }
  },
  {
    symbol: 'ㄝ',
    type: 'final',
    subGroup: '단운모',
    pinyin: 'ê / ie / üe',
    readSound: 'ㄝ (에)',
    koreanApprox: 'ㅔ/ㅐ (에)',
    originHanzi: '也 (어조사 야)',
    mnemonic: '한자 也(야)의 윤곽 축소판 → "예(ㄧㄝ)! 대답하는 ㄝ(에)"',
    articulation: '주로 ㄧㄝ(예: 姐 ㄐㄧㄝˇ)나 ㄩㄝ(웨: 月 ㄩㄝˋ, 學 ㄒㄩㄝˊ) 결합운모에서 맑은 "에" 소리를 담당합니다.',
    commonMistake: 'ㄜ(으어)와 완전히 다른 앞쪽 모음("에")입니다!',
    sample: { hanzi: '月', simp: '月', zhuyin: 'ㄩㄝˋ', meaning: '달 월 (4성)' }
  },

  // === 9. 복운모 (複韻母 4자) ===
  {
    symbol: 'ㄞ',
    type: 'final',
    subGroup: '복운모',
    pinyin: 'ai',
    readSound: 'ㄞ (아이)',
    koreanApprox: 'ㅏ + ㅣ (아이)',
    originHanzi: '亥 (돼지 해)',
    mnemonic: '한자 해(亥)의 윗부분 축약 → "아이(ㄞ) 좋아! 愛(ㄞˋ)"',
    articulation: 'ㄚ(아)를 크고 선명하게 낸 뒤 자연스럽게 ㄧ(이)로 미끄러지듯 마무리합니다.',
    commonMistake: '한국어 단모음 "애"로 뭉개지 말고 "아→이" 이중모음 변화를 살려주세요.',
    sample: { hanzi: '愛', simp: '爱', zhuyin: 'ㄞˋ', meaning: '사랑 애 (4성)' }
  },
  {
    symbol: 'ㄟ',
    type: 'final',
    subGroup: '복운모',
    pinyin: 'ei',
    readSound: 'ㄟ (에이)',
    koreanApprox: 'ㅔ + ㅣ (에이)',
    originHanzi: '飛 (날 비의 날개 획)',
    mnemonic: '미끄럼틀처럼 비스듬히 꺾여 내려오는 획 → "에이(ㄟ)~ 미끄럼틀"',
    articulation: '"에"에서 시작해 입꼬리를 당기며 "이"로 매끄럽게 이어집니다.',
    commonMistake: 'ㄨ와 만나면 ㄨㄟ(웨이: 對 ㄉㄨㄟˋ, 會 ㄏㄨㄟˋ)가 됩니다. 병음(ui)과 달리 주음부호는 ㄨ+ㄟ로 표기해 실제 발음과 일치합니다!',
    sample: { hanzi: '北', simp: '北', zhuyin: 'ㄅㄟˇ', meaning: '북녘 북 (3성)' }
  },
  {
    symbol: 'ㄠ',
    type: 'final',
    subGroup: '복운모',
    pinyin: 'ao',
    readSound: 'ㄠ (아오)',
    koreanApprox: 'ㅏ + ㅗ (아오)',
    originHanzi: '幺 (작을 요)',
    mnemonic: '작을 요(幺) 한자 그대로! → "아오(ㄠ)~ 귀여운 꼬마(幺)"',
    articulation: '입을 크게 벌려 "아"로 시작한 뒤 입술을 둥글게 모아 "오/우"로 닫아줍니다.',
    commonMistake: 'ㄧ와 결합하면 ㄧㄠ(야오: 要 ㄧㄠˋ, 小 ㄒㄧㄠˇ)가 됩니다.',
    sample: { hanzi: '早', simp: '早', zhuyin: 'ㄗㄠˇ', meaning: '일찍 조 / 아침 (3성)' }
  },
  {
    symbol: 'ㄡ',
    type: 'final',
    subGroup: '복운모',
    pinyin: 'ou',
    readSound: 'ㄡ (오우)',
    koreanApprox: 'ㅓ/ㅗ + ㅜ (오우)',
    originHanzi: '又 (또 우)',
    mnemonic: '또 우(又) 한자 그대로! → "오우(ㄡ)! 또 만났네"',
    articulation: '"오"에서 시작해 입술을 더 좁게 오므리며 "우"로 부드럽게 끝맺습니다.',
    commonMistake: 'ㄧ와 만나면 ㄧㄡ(요우: 有 ㄧㄡˇ, 六 ㄌㄧㄡˋ)! 병음(iu)은 가운데 o를 생략하지만 주음부호는 ㄧ+ㄡ 그대로 써서 발음 실수가 줄어듭니다.',
    sample: { hanzi: '口', simp: '口', zhuyin: 'ㄎㄡˇ', meaning: '입 구 (3성)' }
  },

  // === 10. 비운모 (鼻韻母 4자 - ㄴ 받침 vs ㅇ 받침 구분!) ===
  {
    symbol: 'ㄢ',
    type: 'final',
    subGroup: '비운모 (ㄴ/ㅇ 받침)',
    pinyin: 'an',
    readSound: 'ㄢ (안 / 옌)',
    koreanApprox: 'ㅏ + ㄴ (안) / ㄧ뒤에선 "옌"',
    originHanzi: 'ㄢ (꽃봉오리 함 圅 옛글자)',
    mnemonic: '둥근 그릇 안에 씨앗이 담긴 모양 → "안(ㄢ)쪽에 쏙! ㄴ받침"',
    articulation: '끝소리에 반드시 혀끝을 윗잇몸에 딱 붙여서 "ㄴ" 받침으로 마무리합니다.',
    commonMistake: '중요 규칙! ㄧㄢ(예: 天 ㄊㄧㄢ)은 "이안"이 아니라 **"티옌(ㄧ+ㄝ+ㄴ)"**으로 소리납니다!',
    sample: { hanzi: '三', simp: '三', zhuyin: 'ㄙㄢ', meaning: '석 삼 / 숫자 3 (1성)' }
  },
  {
    symbol: 'ㄣ',
    type: 'final',
    subGroup: '비운모 (ㄴ/ㅇ 받침)',
    pinyin: 'en / in / un / ün',
    readSound: 'ㄣ (언)',
    koreanApprox: 'ㅓ + ㄴ (언)',
    originHanzi: '隺/隱 (숨을 은 옛글자 획)',
    mnemonic: '번개 표시(ㄣ) 모양 → "언(ㄣ)제 번개가 칠까! ㄴ받침"',
    articulation: '"어" 모음 뒤 혀끝을 윗잇몸에 붙여 깔끔한 ㄴ 받침을 만듭니다.',
    commonMistake: 'ㄧㄣ은 "인"(今 ㄐㄧㄣ), ㄨㄣ은 "원/운"(問 ㄨㄣˋ), ㄩㄣ은 "윈"이 됩니다. 주음부호 조합 원리가 매우 직관적입니다!',
    sample: { hanzi: '門', simp: '门', zhuyin: 'ㄇㄣˊ', meaning: '문 문 (2성)' }
  },
  {
    symbol: 'ㄤ',
    type: 'final',
    subGroup: '비운모 (ㄴ/ㅇ 받침)',
    pinyin: 'ang',
    readSound: 'ㄤ (앙)',
    koreanApprox: 'ㅏ + ㅇ (앙)',
    originHanzi: '尢 (절름발이 왕)',
    mnemonic: '절름발이 왕(尢) 한자 그대로! → "왕(尢)의 웅장한 ㅇ받침 ㄤ(앙)"',
    articulation: '입을 크게 벌리고 혀뿌리를 뒤로 당기며 코와 입안 전체를 넓게 울리는 "앙" 소리를 냅니다.',
    commonMistake: 'ㄢ(안-혀끝 붙임)과 ㄤ(앙-입 벌린 채 콧소리)의 차이를 확실히 구분하세요.',
    sample: { hanzi: '上', simp: '上', zhuyin: 'ㄕㄤˋ', meaning: '위 상 (4성)' }
  },
  {
    symbol: 'ㄥ',
    type: 'final',
    subGroup: '비운모 (ㄴ/ㅇ 받침)',
    pinyin: 'eng / ing / ong',
    readSound: 'ㄥ (엉)',
    koreanApprox: 'ㅓ + ㅇ (엉)',
    originHanzi: '肱 (팔뚝 굉 옛글자)',
    mnemonic: 'ㄣ보다 각지게 꺾여 울림통이 열린 모양 → "엉~(ㄥ) 울리는 ㅇ받침"',
    articulation: '"어" 뒤에서 혀끝이 잇몸에 닿지 않게 두고 콧소리로 깊게 울립니다.',
    commonMistake: '대만 발음 팁: ㄨㄥ은 단독이면 "웡", 성모 뒤(東 ㄉㄨㄥ, 中 ㄓㄨㄥ)에서는 "뚱/쭝(ong)"으로 발음됩니다!',
    sample: { hanzi: '風', simp: '风', zhuyin: 'ㄈㄥ', meaning: '바람 풍 (1성)' }
  },

  // === 11. 권설운모 (捲舌韻母 1자) ===
  {
    symbol: 'ㄦ',
    type: 'final',
    subGroup: '권설운모',
    pinyin: 'er',
    readSound: 'ㄦ (얼)',
    koreanApprox: '혀를 말아 올리는 "얼" (영어 er)',
    originHanzi: '兒 (아이 아의 아랫부분 儿)',
    mnemonic: '어진 사람 인 발(儿) 한자 그대로! → "아이 아(兒)의 ㄦ(얼)!"',
    articulation: '"어" 소리를 내면서 동시에 혀끝을 입천장 중앙을 향해 공중으로 둥글게 말아 올립니다.',
    commonMistake: '한국어 "얼"처럼 혀끝이 윗잇몸에 닿으면(ㄹ 받침) 안 됩니다! 혀가 입천장에 닿지 않게 허공에서 말아주세요.',
    sample: { hanzi: '二', simp: '二', zhuyin: 'ㄦˋ', meaning: '두 이 / 숫자 2 (4성)' }
  }
];

const INITIAL_SET = new Set(ZHUYIN_SYMBOLS.filter((s) => s.type === 'initial').map((s) => s.symbol));
const MEDIAL_SET = new Set(ZHUYIN_SYMBOLS.filter((s) => s.type === 'medial').map((s) => s.symbol));
const FINAL_SET = new Set(ZHUYIN_SYMBOLS.filter((s) => s.type === 'final').map((s) => s.symbol));
const TONE_SET = new Set(['ˊ', 'ˇ', 'ˋ', '˙']);

/**
 * 주음부호 문자열(예: "ㄒㄩㄝˊ", "˙ㄇㄚ", "ㄓ")을 성모·개음·운모·성조로 정확히 분해합니다.
 * 대만식 세로 표기(글자 오른쪽 옆 루비 표기) 렌더링 및 조음 분석에 모두 활용됩니다.
 */
export function parseZhuyinSyllable(raw) {
  const cleaned = (raw || '').trim();
  let tone = '';
  let initial = '';
  let medial = '';
  let final = '';

  const chars = Array.from(cleaned);
  const phoneticChars = [];

  for (const ch of chars) {
    if (TONE_SET.has(ch)) {
      tone = ch;
    } else if (ch !== 'ˉ' && ch !== ' ') {
      phoneticChars.push(ch);
    }
  }

  for (const ch of phoneticChars) {
    if (INITIAL_SET.has(ch) && !initial) {
      initial = ch;
    } else if (MEDIAL_SET.has(ch) && !medial) {
      // 개음(ㄧ,ㄨ,ㄩ)이 단독 운모로 쓰였는지, 뒤에 다른 운모가 오는지 판별
      medial = ch;
    } else if (FINAL_SET.has(ch)) {
      final = ch;
    }
  }

  // 만약 개음만 있고 운모가 없다면(예: ㄋㄧˇ, ㄨˇ, ㄩˊ), 발음 코칭상 개음이 중심 모음(운모) 역할도 수행
  const toneNumber =
    tone === 'ˊ' ? 2 : tone === 'ˇ' ? 3 : tone === 'ˋ' ? 4 : tone === '˙' ? 5 : 1;

  return {
    raw: cleaned,
    phonetic: phoneticChars.join(''),
    phoneticList: phoneticChars,
    initial,
    medial,
    final,
    tone,
    toneNumber
  };
}

export function getSymbolInfo(symbol) {
  return ZHUYIN_SYMBOLS.find((item) => item.symbol === symbol) || null;
}
