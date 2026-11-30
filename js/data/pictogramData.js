// Feature 1: 뿌리 상형·지사문자 SVG 일러스트 오버레이 & 214 부수 시각 아이콘 사전
// 모든 SVG는 viewBox="0 0 100 100" 기준이며, 따라쓰기 패드 배경에 은은하게 겹쳐져
// "사물 그림이 어떻게 한자 획이 되었는지" 직관적으로 체득하게 돕습니다.

export const ROOT_PICTOGRAM_SVGS = {
  '山': {
    title: '우뚝 솟은 세 봉우리 산맥',
    evo: '⛰️ 세 개의 산봉우리 능선 → 가운데 높은 봉우리(丨)와 좌우 봉우리(凵) → 山',
    svg: `
      <polygon points="50,12 28,82 72,82" fill="#86efac" opacity="0.55"/>
      <polygon points="22,34 6,82 40,82" fill="#4ade80" opacity="0.5"/>
      <polygon points="78,32 60,82 94,82" fill="#4ade80" opacity="0.5"/>
      <path d="M43,34 L50,12 L57,34 Z" fill="#ffffff" opacity="0.7"/>
      <rect x="8" y="79" width="84" height="6" rx="3" fill="#15803d" opacity="0.35"/>
    `
  },
  '水': {
    title: '굽이쳐 흐르는 시냇물과 물방울',
    evo: '🌊 가운데 본류 물줄기(亅)와 양옆으로 튀는 물보라 → 水 (부수로는 삼수변 氵)',
    svg: `
      <path d="M50,10 Q56,35 48,55 Q44,75 50,90" fill="none" stroke="#38bdf8" stroke-width="12" stroke-linecap="round" opacity="0.45"/>
      <path d="M26,34 Q18,48 22,68" fill="none" stroke="#7dd3fc" stroke-width="8" stroke-linecap="round" opacity="0.55"/>
      <path d="M74,30 Q82,48 78,70" fill="none" stroke="#7dd3fc" stroke-width="8" stroke-linecap="round" opacity="0.55"/>
      <circle cx="20" cy="28" r="4" fill="#0ea5e9" opacity="0.45"/>
      <circle cx="82" cy="62" r="4.5" fill="#0ea5e9" opacity="0.45"/>
    `
  },
  '火': {
    title: '활활 타오르는 모닥불과 불티',
    evo: '🔥 가운데 솟구치는 큰 불길(人)과 양옆에 튀는 불꽃 두 점 → 火 (아래에 붙으면 연화발 灬)',
    svg: `
      <path d="M50,12 C68,38 78,56 76,84 C60,72 40,72 24,84 C22,56 32,38 50,12 Z" fill="#fca5a5" opacity="0.48"/>
      <path d="M50,30 C60,48 64,62 62,82 C54,75 46,75 38,82 C36,62 40,48 50,30 Z" fill="#fde047" opacity="0.55"/>
      <circle cx="22" cy="36" r="5" fill="#fb923c" opacity="0.55"/>
      <circle cx="78" cy="36" r="5" fill="#fb923c" opacity="0.55"/>
    `
  },
  '木': {
    title: '가지와 줄기, 땅속 뿌리가 뻗은 나무',
    evo: '🌳 가로 가지(一) + 곧은 기둥(丨) + 좌우로 뻗은 뿌리(八) → 木',
    svg: `
      <circle cx="50" cy="30" r="24" fill="#86efac" opacity="0.48"/>
      <circle cx="32" cy="36" r="15" fill="#4ade80" opacity="0.4"/>
      <circle cx="68" cy="36" r="15" fill="#4ade80" opacity="0.4"/>
      <rect x="45" y="24" width="10" height="58" rx="4" fill="#a16207" opacity="0.42"/>
      <path d="M50,56 L22,84 M50,56 L78,84" stroke="#a16207" stroke-width="6" stroke-linecap="round" opacity="0.38"/>
    `
  },
  '林': {
    title: '나무 두 그루가 나란히 선 수풀',
    evo: '🌲🌳 나무(木) + 나무(木)가 모여 울창한 숲을 이룬 모습 → 林',
    svg: `
      <circle cx="30" cy="32" r="18" fill="#86efac" opacity="0.5"/>
      <rect x="27" y="32" width="6" height="50" rx="3" fill="#a16207" opacity="0.4"/>
      <circle cx="70" cy="30" r="20" fill="#4ade80" opacity="0.5"/>
      <rect x="67" y="30" width="6" height="52" rx="3" fill="#a16207" opacity="0.4"/>
    `
  },
  '森': {
    title: '나무 세 그루가 빽빽하게 들어선 깊은 숲',
    evo: '🌲🌳🌲 위아래로 나무(木) 세 그루가 가득 찬 원시림 → 森',
    svg: `
      <circle cx="50" cy="24" r="16" fill="#4ade80" opacity="0.5"/>
      <circle cx="28" cy="60" r="16" fill="#86efac" opacity="0.5"/>
      <circle cx="72" cy="60" r="16" fill="#86efac" opacity="0.5"/>
      <rect x="47" y="24" width="6" height="24" fill="#a16207" opacity="0.38"/>
      <rect x="25" y="60" width="6" height="24" fill="#a16207" opacity="0.38"/>
      <rect x="69" y="60" width="6" height="24" fill="#a16207" opacity="0.38"/>
    `
  },
  '日': {
    title: '하늘에 둥글게 떠서 빛나는 태양',
    evo: '☀️ 둥근 해의 테두리(囗)와 중심의 흑점·빛 에너지(一) → 日',
    svg: `
      <circle cx="50" cy="50" r="28" fill="#fde047" opacity="0.55"/>
      <circle cx="50" cy="50" r="18" fill="#facc15" opacity="0.45"/>
      <g stroke="#f59e0b" stroke-width="4" stroke-linecap="round" opacity="0.45">
        <line x1="50" y1="10" x2="50" y2="18"/><line x1="50" y1="82" x2="50" y2="90"/>
        <line x1="10" y1="50" x2="18" y2="50"/><line x1="82" y1="50" x2="90" y2="50"/>
        <line x1="22" y1="22" x2="28" y2="28"/><line x1="72" y1="72" x2="78" y2="78"/>
        <line x1="78" y1="22" x2="72" y2="28"/><line x1="28" y1="72" x2="22" y2="78"/>
      </g>
    `
  },
  '月': {
    title: '밤하늘에 걸린 초승달과 달무늬',
    evo: '🌙 갸름하게 휜 초승달 윤곽과 안쪽 그림자 줄무늬 두 개 → 月',
    svg: `
      <path d="M58,14 C34,20 26,52 38,84 C56,78 68,54 58,14 Z" fill="#fde68a" opacity="0.6"/>
      <circle cx="24" cy="24" r="2.5" fill="#818cf8" opacity="0.5"/>
      <circle cx="78" cy="30" r="3" fill="#818cf8" opacity="0.5"/>
    `
  },
  '人': {
    title: '두 다리로 성큼 걸어가는 사람의 옆모습',
    evo: '🚶 앞발(ノ)과 뒷발(乀)을 딛고 서 있는 사람 → 人 (왼쪽 부수로는 인변 亻)',
    svg: `
      <circle cx="52" cy="16" r="9" fill="#93c5fd" opacity="0.6"/>
      <path d="M50,26 L24,84 M48,46 L76,84" stroke="#60a5fa" stroke-width="10" stroke-linecap="round" opacity="0.45"/>
    `
  },
  '大': {
    title: '양팔과 두 다리를 활짝 벌린 큰 사람',
    evo: '🙆 사람(人)이 양팔(一)까지 크게 벌려 "크다!"를 온몸으로 표현 → 大',
    svg: `
      <circle cx="50" cy="14" r="8" fill="#fdba74" opacity="0.65"/>
      <line x1="14" y1="36" x2="86" y2="36" stroke="#fb923c" stroke-width="9" stroke-linecap="round" opacity="0.45"/>
      <path d="M50,23 L22,86 M50,42 L78,86" stroke="#fb923c" stroke-width="9" stroke-linecap="round" opacity="0.45"/>
    `
  },
  '小': {
    title: '잘게 부서진 작은 모래알 세 개',
    evo: '✨ 가운데 작은 알갱이와 양옆의 미세한 점 두 개 → 小',
    svg: `
      <circle cx="50" cy="48" r="8" fill="#a5b4fc" opacity="0.55"/>
      <circle cx="24" cy="58" r="6" fill="#c7d2fe" opacity="0.65"/>
      <circle cx="76" cy="58" r="6" fill="#c7d2fe" opacity="0.65"/>
    `
  },
  '口': {
    title: '말하고 먹는 사람의 벌린 입',
    evo: '👄 윗입술과 아랫입술을 네모나게 벌려 웃는 입 모양 → 口',
    svg: `
      <rect x="22" y="24" width="56" height="52" rx="18" fill="#fda4af" opacity="0.5"/>
      <rect x="30" y="32" width="40" height="36" rx="10" fill="#fff1f2" opacity="0.65"/>
    `
  },
  '目': {
    title: '눈꺼풀과 눈동자를 세로로 세운 눈',
    evo: '👁️ 원래 가로로 그린 눈(👁️)을 세로로 90도 세워 눈동자 칸을 나눈 모양 → 目',
    svg: `
      <ellipse cx="50" cy="50" rx="22" ry="38" fill="#bae6fd" opacity="0.5"/>
      <circle cx="50" cy="50" r="12" fill="#38bdf8" opacity="0.55"/>
      <circle cx="50" cy="50" r="5" fill="#0284c7" opacity="0.5"/>
    `
  },
  '耳': {
    title: '소리를 모으는 귓바퀴와 귓불',
    evo: '👂 옆에서 본 사람 귀의 주름과 귓불 윤곽을 본뜬 모양 → 耳',
    svg: `
      <path d="M34,20 C68,14 74,52 58,72 C50,82 36,80 36,68" fill="none" stroke="#fdba74" stroke-width="12" stroke-linecap="round" opacity="0.5"/>
      <path d="M44,36 C56,36 58,54 46,60" fill="none" stroke="#fb923c" stroke-width="6" stroke-linecap="round" opacity="0.5"/>
    `
  },
  '手': {
    title: '다섯 손가락을 쫙 편 손바닥',
    evo: '✋ 손가락 마디 가로선들과 가운데 손목 줄기(亅) → 手 (왼쪽 부수로는 재방변 扌)',
    svg: `
      <rect x="34" y="42" width="32" height="34" rx="12" fill="#fed7aa" opacity="0.6"/>
      <g stroke="#fdba74" stroke-width="7" stroke-linecap="round" opacity="0.6">
        <line x1="36" y1="44" x2="28" y2="24"/><line x1="45" y1="42" x2="43" y2="18"/>
        <line x1="54" y1="42" x2="56" y2="18"/><line x1="63" y1="44" x2="72" y2="26"/>
        <line x1="34" y1="56" x2="20" y2="48"/>
      </g>
    `
  },
  '心': {
    title: '두근거리는 심장과 혈관',
    evo: '❤️ 심장 주머니 받침(乚)과 심방·혈관 세 점(丶) → 心 (왼쪽 부수로는 심방변 忄)',
    svg: `
      <path d="M50,82 C20,62 16,34 32,24 C42,18 50,28 50,34 C50,28 58,18 68,24 C84,34 80,62 50,82 Z" fill="#fda4af" opacity="0.5"/>
    `
  },
  '女': {
    title: '두 손을 다소곳이 모으고 앉은 여인',
    evo: '👩 두 팔을 교차해 무릎 꿇고 단정히 앉은 모습 → 女',
    svg: `
      <circle cx="50" cy="16" r="8" fill="#f9a8d4" opacity="0.6"/>
      <path d="M48,26 L32,56 L68,78 M68,40 L28,80" fill="none" stroke="#f472b6" stroke-width="8" stroke-linecap="round" opacity="0.45"/>
    `
  },
  '子': {
    title: '강보에 싸여 두 팔을 벌린 아기',
    evo: '👶 동그란 아기 머리(了 윗부분)와 파닥거리는 양팔(一) → 子',
    svg: `
      <circle cx="50" cy="24" r="13" fill="#fde68a" opacity="0.65"/>
      <line x1="18" y1="52" x2="82" y2="52" stroke="#fbbf24" stroke-width="9" stroke-linecap="round" opacity="0.48"/>
      <rect x="42" y="38" width="16" height="44" rx="8" fill="#fcd34d" opacity="0.5"/>
    `
  },
  '門': {
    title: '양쪽으로 마주 닫힌 두 짝 대문',
    evo: '🚪 왼쪽 문짝과 오른쪽 문짝이 나란히 서 있는 출입문 → 門',
    svg: `
      <rect x="16" y="16" width="31" height="70" rx="4" fill="#d6d3d1" stroke="#a8a29e" stroke-width="3" opacity="0.55"/>
      <rect x="53" y="16" width="31" height="70" rx="4" fill="#d6d3d1" stroke="#a8a29e" stroke-width="3" opacity="0.55"/>
      <circle cx="41" cy="52" r="3" fill="#78716c" opacity="0.6"/>
      <circle cx="59" cy="52" r="3" fill="#78716c" opacity="0.6"/>
    `
  },
  '雨': {
    title: '하늘 구름 아래로 후두둑 떨어지는 빗방울',
    evo: '🌧️ 하늘(一)과 구름 장막(冂) 아래 네 줄기 빗방울(丶×4) → 雨',
    svg: `
      <path d="M24,34 Q24,18 42,20 Q52,12 66,20 Q80,20 78,34 Z" fill="#93c5fd" opacity="0.6"/>
      <g fill="#38bdf8" opacity="0.55">
        <circle cx="34" cy="54" r="4"/><circle cx="34" cy="72" r="4"/>
        <circle cx="66" cy="54" r="4"/><circle cx="66" cy="72" r="4"/>
      </g>
    `
  },
  '田': {
    title: '논두렁으로 반듯하게 나뉜 네 칸 논밭',
    evo: '🌾 바둑판처럼 물길과 둑(十)을 낸 경작지 → 田',
    svg: `
      <rect x="18" y="18" width="64" height="64" rx="6" fill="#bef264" opacity="0.48"/>
      <line x1="50" y1="18" x2="50" y2="82" stroke="#65a30d" stroke-width="5" opacity="0.4"/>
      <line x1="18" y1="50" x2="82" y2="50" stroke="#65a30d" stroke-width="5" opacity="0.4"/>
    `
  },
  '土': {
    title: '평평한 땅 위로 볼록 솟아오른 흙무더기',
    evo: '🌱 땅바닥(아래 긴 一) 위로 흙더미·새싹(十)이 솟은 모양 → 土',
    svg: `
      <path d="M30,76 Q50,24 70,76 Z" fill="#d97706" opacity="0.35"/>
      <rect x="14" y="74" width="72" height="10" rx="5" fill="#92400e" opacity="0.4"/>
    `
  },
  '魚': {
    title: '비늘 덮인 몸통과 지느러미를 가진 물고기',
    evo: '🐟 뾰족한 머리(⺈) + 비늘 몸통(田) + 꼬리지느러미(灬)를 세워 그린 그림 → 魚',
    svg: `
      <polygon points="50,12 32,34 68,34" fill="#67e8f9" opacity="0.55"/>
      <ellipse cx="50" cy="52" rx="22" ry="22" fill="#22d3ee" opacity="0.45"/>
      <polygon points="50,72 26,88 74,88" fill="#06b6d4" opacity="0.48"/>
    `
  },
  '馬': {
    title: '바람에 휘날리는 갈기와 네 다리로 달리는 말',
    evo: '🐎 말의 눈·갈기(윗부분) + 등허리 + 네 다리(灬)와 꼬리 → 馬',
    svg: `
      <path d="M30,18 L66,18 L62,54 L76,58 L72,84 L28,84 Z" fill="#fcd34d" opacity="0.42"/>
      <path d="M26,22 L18,34 M26,34 L18,46" stroke="#d97706" stroke-width="5" stroke-linecap="round" opacity="0.45"/>
    `
  },
  '鳥': {
    title: '부리와 깃털, 발톱을 가진 새',
    evo: '🐦 머리 위의 깃(㇒) + 눈 있는 머리(日 변형) + 날개와 네 발톱(灬) → 鳥',
    svg: `
      <circle cx="48" cy="28" r="14" fill="#93c5fd" opacity="0.55"/>
      <polygon points="34,26 22,30 34,34" fill="#fb923c" opacity="0.65"/>
      <ellipse cx="52" cy="56" rx="22" ry="18" fill="#60a5fa" opacity="0.45"/>
    `
  },
  '車': {
    title: '위에서 내려다본 양쪽 바퀴와 수레 몸체',
    evo: '🛞 가운데 수레 칸(日)과 굴대 축(丨), 위아래 바퀴(一·一) → 車',
    svg: `
      <circle cx="50" cy="50" r="24" fill="#cbd5e1" opacity="0.5"/>
      <rect x="28" y="34" width="44" height="32" rx="6" fill="#94a3b8" opacity="0.45"/>
      <line x1="50" y1="12" x2="50" y2="88" stroke="#64748b" stroke-width="6" opacity="0.4"/>
    `
  },
  '中': {
    title: '과녁의 정중앙을 꿰뚫은 깃대',
    evo: '🎯 네모난 과녁(口)의 한가운데를 세로 깃대(丨)가 정확히 관통한 지사문자 → 中',
    svg: `
      <circle cx="50" cy="50" r="28" fill="#fecaca" opacity="0.48"/>
      <circle cx="50" cy="50" r="14" fill="#f87171" opacity="0.45"/>
      <line x1="50" y1="10" x2="50" y2="90" stroke="#ef4444" stroke-width="5" stroke-dasharray="4,3" opacity="0.45"/>
    `
  },
  '上': {
    title: '기준선 위에 올라가 있는 표시',
    evo: '⬆️ 바닥 기준선(아래 긴 一) 위쪽에 표시(丨+짧은 가로)를 찍은 지사문자 → 上',
    svg: `
      <rect x="14" y="74" width="72" height="8" rx="4" fill="#94a3b8" opacity="0.55"/>
      <polygon points="50,18 32,44 68,44" fill="#60a5fa" opacity="0.5"/>
    `
  },
  '下': {
    title: '기준선 아래로 내려간 표시',
    evo: '⬇️ 천장 기준선(위 긴 一) 아래쪽에 표시(丨+점)를 달아놓은 지사문자 → 下',
    svg: `
      <rect x="14" y="18" width="72" height="8" rx="4" fill="#94a3b8" opacity="0.55"/>
      <polygon points="50,82 32,54 68,54" fill="#60a5fa" opacity="0.5"/>
    `
  },
  '休': {
    title: '사람(亻)이 나무(木) 그늘에 기대어 쉬는 모습',
    evo: '🚶+🌳 일하던 사람(亻)이 시원한 나무(木) 옆에 앉아 휴식하는 회의문자 → 休',
    svg: `
      <circle cx="66" cy="30" r="20" fill="#86efac" opacity="0.5"/>
      <rect x="63" y="32" width="7" height="52" rx="3" fill="#a16207" opacity="0.4"/>
      <circle cx="28" cy="32" r="8" fill="#93c5fd" opacity="0.6"/>
      <path d="M28,42 L28,82" stroke="#60a5fa" stroke-width="9" stroke-linecap="round" opacity="0.5"/>
    `
  },
  '明': {
    title: '해(日)와 달(月)이 나란히 비추는 눈부신 밝음',
    evo: '☀️+🌙 낮을 밝히는 해(日)와 밤을 밝히는 달(月)이 만나 환하게 밝다 → 明',
    svg: `
      <circle cx="30" cy="48" r="18" fill="#fde047" opacity="0.58"/>
      <path d="M72,22 C54,28 50,56 58,80 C74,74 82,52 72,22 Z" fill="#fef08a" opacity="0.65"/>
    `
  },
  '好': {
    title: '엄마(女)가 아기(子)를 따뜻하게 안고 있는 모습',
    evo: '👩+👶 어머니(女) 품에 아이(子)가 안겨 있는 세상에서 가장 좋은 장면 → 好',
    svg: `
      <circle cx="32" cy="28" r="12" fill="#f9a8d4" opacity="0.55"/>
      <circle cx="68" cy="34" r="10" fill="#fde68a" opacity="0.65"/>
      <path d="M50,76 C30,60 28,44 50,48 C72,44 70,60 50,76 Z" fill="#fda4af" opacity="0.42"/>
    `
  },
  '安': {
    title: '든든한 집 지붕(宀) 아래 사람(女)이 있어 편안함',
    evo: '🏠+👩 비바람을 막아주는 지붕(宀) 안에 가족이 머무니 안전하고 편안하다 → 安',
    svg: `
      <polygon points="50,12 14,38 86,38" fill="#93c5fd" opacity="0.55"/>
      <circle cx="50" cy="58" r="18" fill="#fbcfe8" opacity="0.5"/>
    `
  },
  '看': {
    title: '눈(目) 위에 손(手)으로 햇빛을 가리고 멀리 바라봄',
    evo: '✋+👁️ 위쪽은 손(手의 변형), 아래쪽은 눈(目)! 손차양을 하고 살피는 모습 → 看',
    svg: `
      <path d="M22,34 Q50,18 78,30" fill="none" stroke="#fdba74" stroke-width="10" stroke-linecap="round" opacity="0.6"/>
      <ellipse cx="52" cy="64" rx="18" ry="20" fill="#bae6fd" opacity="0.55"/>
      <circle cx="52" cy="64" r="7" fill="#38bdf8" opacity="0.6"/>
    `
  },
  '家': {
    title: '지붕(宀) 아래 귀한 가축 돼지(豕)까지 함께 사는 집',
    evo: '🏠+🐖 옛날 농경 사회에서 지붕(宀) 아래 재산인 돼지(豕)를 기르던 보금자리 → 家',
    svg: `
      <polygon points="50,12 12,38 88,38" fill="#a5b4fc" opacity="0.55"/>
      <rect x="24" y="38" width="52" height="44" rx="8" fill="#fed7aa" opacity="0.45"/>
    `
  },
  '牛': {
    title: '양쪽으로 둥글게 솟은 뿔을 가진 소의 얼굴',
    evo: '🐂 정면에서 본 소의 휘어진 뿔(ノ+一)과 긴 얼굴(丨) → 牛',
    svg: `
      <path d="M24,26 Q28,44 50,42 Q72,44 76,26" fill="none" stroke="#d97706" stroke-width="8" stroke-linecap="round" opacity="0.5"/>
      <ellipse cx="50" cy="56" rx="18" ry="22" fill="#fde68a" opacity="0.55"/>
    `
  },
  '羊': {
    title: '양쪽으로 둥글게 말린 두 뿔과 온순한 양의 얼굴',
    evo: '🐑 위쪽 두 점(丷)이 양의 두 뿔, 가로선 세 개가 얼굴과 코 모양 → 羊',
    svg: `
      <circle cx="34" cy="20" r="8" fill="#cbd5e1" opacity="0.65"/>
      <circle cx="66" cy="20" r="8" fill="#cbd5e1" opacity="0.65"/>
      <circle cx="50" cy="52" r="24" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="3" opacity="0.7"/>
    `
  },
  '貝': {
    title: '입을 벌린 보물 조개껍데기(고대 화폐)',
    evo: '🐚 조개껍데기 줄무늬(目)와 아래로 삐져나온 발 두 개(八) → 돈·재물의 부수 貝!',
    svg: `
      <ellipse cx="50" cy="44" rx="22" ry="26" fill="#fde68a" opacity="0.58"/>
      <path d="M38,72 L26,86 M62,72 L74,86" stroke="#f59e0b" stroke-width="7" stroke-linecap="round" opacity="0.5"/>
    `
  },
  '竹': {
    title: '마디마다 뾰족한 잎이 아래로 드리운 대나무',
    evo: '🎋 나란히 선 대나무 두 줄기와 처진 댓잎 모양 → 竹 (위쪽에 붙으면 대중머리 ⺮)',
    svg: `
      <line x1="32" y1="20" x2="32" y2="84" stroke="#4ade80" stroke-width="8" stroke-linecap="round" opacity="0.55"/>
      <line x1="68" y1="20" x2="68" y2="84" stroke="#4ade80" stroke-width="8" stroke-linecap="round" opacity="0.55"/>
      <path d="M32,26 L18,40 M32,26 L46,36 M68,26 L54,38 M68,26 L84,36" stroke="#22c55e" stroke-width="5" stroke-linecap="round" opacity="0.55"/>
    `
  },
  '電': {
    title: '먹구름 비(雨) 속에서 꼬리가 번쩍이는 번개',
    evo: '⛈️⚡ 비구름(雨) 아래 하늘을 가르는 번갯불 꼬리(乚)가 뻗어 나오는 모습 → 電',
    svg: `
      <path d="M22,30 Q26,16 48,18 Q68,14 78,30 Z" fill="#93c5fd" opacity="0.58"/>
      <polygon points="54,36 36,62 52,62 44,86 68,54 52,54" fill="#facc15" opacity="0.65"/>
    `
  }
};
