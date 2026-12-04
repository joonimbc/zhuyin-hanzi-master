// 📝 프린트물 스캔 · 과목별 로컬 보관함 · 자동 오답노트 뷰 모듈
import { WORKSHEET_SUBJECTS } from '../services/worksheetStore.js?v=34';
import { getLocalGeminiKey } from '../services/worksheetAnalyzer.js?v=34';

function getSubjectMeta(id) {
  return WORKSHEET_SUBJECTS.find((s) => s.id === id) || WORKSHEET_SUBJECTS[0];
}

function formatDateShort(ts) {
  try {
    const d = new Date(ts);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch {
    return '';
  }
}

function renderVocabChips(vocabList, escapeHtml) {
  if (!Array.isArray(vocabList) || !vocabList.length) return '';
  return `
    <div class="ws-vocab-row">
      ${vocabList
        .map(
          (v) => `
        <button type="button" class="ws-vocab-chip" data-action="ws-speak" data-text="${escapeHtml(v.word || '')}">
          <span class="zh-font ws-v-w">${escapeHtml(v.word || '')}</span>
          ${v.zhuyin ? `<span class="zh-font ws-v-z">${escapeHtml(v.zhuyin)}</span>` : ''}
          ${v.ko ? `<span class="ws-v-k">${escapeHtml(v.ko)}</span>` : ''}
        </button>`
        )
        .join('')}
    </div>
  `;
}

function renderWorksheetItemCard(wsId, item, idx, { renderRubyAnnotatedSentence, escapeHtml, showSource = null }) {
  const statusMap = {
    correct: { cls: 'good', label: '✅ 맞음' },
    wrong: { cls: 'fix', label: '❌ 틀림' },
    unanswered: { cls: 'warn', label: '⬜ 미풀이' }
  };
  const st = statusMap[item.status] || statusMap.correct;

  return `
    <div class="ws-item-card status-${escapeHtml(item.status || 'correct')} ${item.mastered ? 'mastered' : ''}">
      <div class="ws-item-head">
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          ${showSource ? `<span class="badge primary">${escapeHtml(showSource.subjectIcon)} ${escapeHtml(showSource.title)}</span>` : ''}
          <span class="badge">${escapeHtml(item.no || `${idx + 1}번`)}</span>
          <button type="button" class="badge ${st.cls}" style="border:none; cursor:pointer;"
                  title="누르면 맞음/틀림 상태 변경"
                  data-action="ws-cycle-status" data-ws="${escapeHtml(wsId)}" data-idx="${idx}">
            ${st.label} ↻
          </button>
          ${item.mastered ? '<span class="badge good">🎯 복습완료</span>' : ''}
        </div>
        <div style="display:flex; gap:5px; flex-shrink:0;">
          ${
            item.zh
              ? `<button type="button" class="chip-action" data-action="ws-speak" data-text="${escapeHtml(item.zh)}">🔊 듣기</button>
                 <button type="button" class="chip-action" data-action="ws-speak-slow" data-text="${escapeHtml(item.zh)}">🐢</button>`
              : ''
          }
        </div>
      </div>

      ${
        item.cropDataUrl
          ? `<div class="ws-crop-wrap" data-action="ws-zoom-crop" data-ws="${escapeHtml(wsId)}" data-idx="${idx}" data-view="${item.hasSubFocus ? 'focus' : 'group'}" title="터치하면 소문제가 크게 확대됩니다">
               <img src="${item.cropDataUrl}" alt="전체 문제 캡처" class="ws-crop-img" />
               <span class="ws-crop-zoom-badge">${item.hasSubFocus ? '🔎 터치 시 소문제 줌인' : '🔍 터치하여 확대'}</span>
             </div>`
          : ''
      }

      ${
        item.zh
          ? `<div class="passage-ruby-row" style="margin-top:8px;">${renderRubyAnnotatedSentence(item.zh, { showZhuyin: true })}</div>`
          : ''
      }

      ${
        item.ko
          ? `<div class="ws-item-ko">🇰🇷 ${escapeHtml(item.ko)}</div>`
          : ''
      }

      ${renderVocabChips(item.vocab, escapeHtml)}

      ${
        item.studentAnswer || item.correctAnswer
          ? `
        <div class="ws-answer-compare">
          ${item.studentAnswer ? `<span class="ws-ans-mine">내 답: <strong class="zh-font">${escapeHtml(item.studentAnswer)}</strong></span>` : ''}
          ${item.correctAnswer ? `<span class="ws-ans-right">정답: <strong class="zh-font">${escapeHtml(item.correctAnswer)}</strong></span>` : ''}
        </div>`
          : ''
      }

      ${
        item.explanation
          ? `<div class="ws-item-exp">💡 ${escapeHtml(item.explanation)}</div>`
          : ''
      }

      ${
        item.status === 'wrong'
          ? `
        <div class="ws-item-foot">
          ${
            showSource
              ? `<button type="button" class="chip-action" data-action="ws-open-detail" data-id="${escapeHtml(wsId)}">🖼️ 원본 프린트 보기</button>`
              : '<span></span>'
          }
          <button type="button" class="chip-action ${item.mastered ? 'active' : ''}"
                  data-action="ws-toggle-mastered" data-ws="${escapeHtml(wsId)}" data-idx="${idx}">
            ${item.mastered ? '✅ 복습 완료됨' : '⬜ 복습 완료 체크'}
          </button>
        </div>`
          : ''
      }
    </div>
  `;
}

export function renderWorksheetTab(ui, { renderRubyAnnotatedSentence, escapeHtml, hasServerKey }) {
  const worksheets = ui.worksheets || [];
  const totalMistakes = worksheets.reduce(
    (sum, ws) => sum + (ws.items || []).filter((it) => it.status === 'wrong').length,
    0
  );
  const unreviewedMistakes = worksheets.reduce(
    (sum, ws) => sum + (ws.items || []).filter((it) => it.status === 'wrong' && !it.mastered).length,
    0
  );

  // 프린트물 상세 화면
  if (ui.wsActiveId) {
    const ws = worksheets.find((w) => w.id === ui.wsActiveId);
    if (ws) {
      const meta = getSubjectMeta(ws.subject);
      const wrongCount = (ws.items || []).filter((it) => it.status === 'wrong').length;
      return `
        <div class="tb-sticky-bar">
          <button type="button" class="chip-action back-pill" data-action="ws-close-detail">← 목록으로</button>
          <div class="tb-sticky-title">
            <span class="tb-sticky-pub">${escapeHtml(meta.icon)} ${escapeHtml(meta.label)} ${ws.score ? `· ${escapeHtml(ws.score)}` : ''}</span>
            <strong>${escapeHtml(ws.title)}</strong>
          </div>
          <span class="badge ${wrongCount ? 'fix' : 'good'}">${wrongCount ? `오답 ${wrongCount}` : '완료'}</span>
        </div>

        <section class="card" style="padding:14px 16px;">
          ${
            ws.imageDataUrl
              ? `
            <div class="ws-photo-preview-wrap">
              <div style="position:relative; cursor:zoom-in;" data-action="ws-zoom-photo" data-id="${escapeHtml(ws.id)}">
                <img src="${ws.imageDataUrl}" alt="${escapeHtml(ws.title)}" class="ws-photo-img" />
                <span class="ws-crop-zoom-badge">🔍 사진 터치하여 확대</span>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; gap:8px; flex-wrap:wrap;">
                <span style="font-size:11.5px; color:var(--text-sub);">🔒 내 기기(로컬)에만 저장된 사진 · ${formatDateShort(ws.createdAt)}</span>
                <div style="display:flex; gap:6px;">
                  <button type="button" class="chip-action" data-action="ws-reanalyze" data-id="${escapeHtml(ws.id)}" ${ui.wsAnalyzing ? 'disabled' : ''}>
                    ${ui.wsAnalyzing ? '⏳ 분석 중...' : '✨ AI 다시 분석'}
                  </button>
                  <button type="button" class="chip-action" data-action="ws-delete" data-id="${escapeHtml(ws.id)}">🗑️ 삭제</button>
                </div>
              </div>
            </div>`
              : ''
          }
          ${
            ws.summaryKo
              ? `<div style="margin-top:10px; padding:10px 12px; background:#eef2ff; border-radius:12px; font-size:13px; color:#1e1b4b; line-height:1.45;">📌 ${escapeHtml(ws.summaryKo)}</div>`
              : ''
          }
          ${
            wrongCount > 0
              ? `<div style="margin-top:10px; padding:10px 12px; background:#fef2f2; border:1px solid #fecaca; border-radius:12px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                   <span style="font-size:12.5px; font-weight:800; color:#991b1b;">❌ 틀린 문제 ${wrongCount}개가 오답노트에 자동 등록되었습니다!</span>
                   <button type="button" class="chip-action" style="background:#dc2626; color:#fff; border-color:#dc2626;" data-action="ws-subtab" data-tab="mistakes">오답노트 보기 →</button>
                 </div>`
              : ''
          }
        </section>

        <section class="card" style="padding:14px 16px;">
          <div class="section-title">
            <span>📋 문제별 해석 · 채점 (${(ws.items || []).length}문항)</span>
            <span style="font-size:11px; color:var(--text-muted);">배지 터치로 맞음/틀림 수정</span>
          </div>
          ${
            (ws.items || []).length
              ? `<div class="ws-items-stack">
                  ${ws.items
                    .map((it, idx) =>
                      renderWorksheetItemCard(ws.id, it, idx, { renderRubyAnnotatedSentence, escapeHtml })
                    )
                    .join('')}
                </div>`
              : `<div style="text-align:center; padding:16px; color:var(--text-sub); font-size:13px;">
                  아직 분석된 문제가 없습니다. 위 <strong>✨ AI 다시 분석</strong>을 눌러 자동 해석·채점을 실행해 보세요.
                </div>`
          }
        </section>

        <details class="card" style="padding:12px 16px;">
          <summary style="font-size:12.5px; font-weight:800; color:var(--text-sub); cursor:pointer;">
            ➕ 혹시 누락된 오답이 있다면 직접 추가 (선택)
          </summary>
          <div class="form-stack" style="margin-top:10px;">
            <input id="wsManualZh" class="custom-passage-input zh-font" placeholder="틀린 번체 문장 또는 한자 (예: 書櫃裡的書)" />
            <input id="wsManualKo" class="custom-passage-input" placeholder="한국어 뜻/메모 (예: 책장 안의 책 — 櫃 획수 틀림)" />
            <div class="form-row-2">
              <input id="wsManualMine" class="custom-passage-input zh-font" placeholder="내가 쓴 답" />
              <input id="wsManualRight" class="custom-passage-input zh-font" placeholder="정답" />
            </div>
            <button type="button" class="soft-btn" style="background:#fee2e2; border-color:#fca5a5; color:#991b1b;" data-action="ws-add-manual-item" data-id="${escapeHtml(ws.id)}">
              ❌ 이 프린트 오답노트에 추가
            </button>
          </div>
        </details>
      `;
    }
  }

  const subTab = ui.wsSubTab || 'scan';
  const hasAnyKey = Boolean(hasServerKey || getLocalGeminiKey());

  const segmentBar = `
    <div class="tb-segment-tabs" role="tablist">
      <button type="button" class="tb-seg-btn ${subTab === 'scan' ? 'active' : ''}" data-action="ws-subtab" data-tab="scan">
        📸 프린트 올리기
      </button>
      <button type="button" class="tb-seg-btn ${subTab === 'archive' ? 'active' : ''}" data-action="ws-subtab" data-tab="archive">
        📂 프린트함 (${worksheets.length})
      </button>
      <button type="button" class="tb-seg-btn ${subTab === 'mistakes' ? 'active' : ''}" data-action="ws-subtab" data-tab="mistakes">
        ❌ 오답노트 (${unreviewedMistakes})
      </button>
    </div>
  `;

  // TAB 1: 📸 프린트 올리기
  if (subTab === 'scan') {
    return `
      ${segmentBar}

      <section class="card" style="padding:16px 18px;">
        <div class="section-title">
          <span>📸 대만 학습지 · 프린트물 스캔</span>
          <span class="badge good">🔒 사진 100% 로컬 저장</span>
        </div>
        <p style="margin:-4px 0 12px; font-size:12.5px; color:var(--text-sub); line-height:1.45;">
          과목별 프린트물 사진을 올리면 <strong>자연스러운 한국어 해석 · 어려운 어휘 정리 · 대만 발음 · 정오답 채점</strong>을 해주고, 틀린 문제만 <strong>오답노트</strong>에 자동으로 모아줍니다.
        </p>

        <div style="font-size:12px; font-weight:800; color:var(--text-sub); margin-bottom:6px;">1. 과목 (기본: AI가 사진에서 자동 분리)</div>
        <div class="pill-tabs" style="margin-bottom:12px;">
          <button type="button" class="pill-btn ${(ui.wsDraftSubject || 'auto') === 'auto' ? 'active' : ''}" data-action="ws-draft-subject" data-subject="auto">
            🤖 자동 분리
          </button>
          ${WORKSHEET_SUBJECTS.map(
            (s) => `
            <button type="button" class="pill-btn ${ui.wsDraftSubject === s.id ? 'active' : ''}" data-action="ws-draft-subject" data-subject="${s.id}">
              ${s.icon} ${escapeHtml(s.label)}
            </button>`
          ).join('')}
        </div>

        <div style="font-size:12px; font-weight:800; color:var(--text-sub); margin-bottom:6px;">2. 프린트물 사진 촬영 또는 선택</div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:12px;">
          <label class="primary-btn" style="text-align:center; display:block; padding:11px 10px; font-size:13px;">
            📷 카메라로 찍기
            <input id="wsCameraInput" type="file" accept="image/*" capture="environment" style="display:none;" />
          </label>
          <label class="soft-btn" style="text-align:center; display:block; padding:11px 10px; font-size:13px;">
            🖼️ 사진첩에서 선택
            <input id="wsGalleryInput" type="file" accept="image/*" style="display:none;" />
          </label>
        </div>

        ${
          ui.wsDraftImage
            ? `
          <div class="ws-draft-box">
            <img src="${ui.wsDraftImage}" alt="선택한 프린트물" class="ws-photo-img" />
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:8px; flex-wrap:wrap;">
              <button type="button" class="chip-action" data-action="ws-rotate-draft">🔄 90° 회전 (바로 세우기)</button>
              <button type="button" class="chip-action" data-action="ws-clear-draft">✕ 사진 취소</button>
            </div>
            <input id="wsDraftTitle" class="custom-passage-input" style="margin-top:8px;" placeholder="제목 (비워두면 AI가 단원 제목을 자동 입력합니다)" value="${escapeHtml(ui.wsDraftTitle || '')}" />

            <div class="pill-tabs" style="margin:8px 0 0;">
              <button type="button" class="pill-btn ${(ui.wsModelMode || 'fast') === 'fast' ? 'active' : ''}" data-action="ws-model-mode" data-mode="fast">
                ⚡ 빠른 분석 (~4초 · 3.1-flash-lite)
              </button>
              <button type="button" class="pill-btn ${ui.wsModelMode === 'deep' ? 'active' : ''}" data-action="ws-model-mode" data-mode="deep">
                🧠 정밀 분석 (4-hydrogen)
              </button>
            </div>

            <div style="display:grid; grid-template-columns:1.5fr 1fr; gap:8px; margin-top:10px;">
              <button type="button" class="primary-btn" data-action="ws-analyze-and-save" ${ui.wsAnalyzing ? 'disabled' : ''}>
                ${ui.wsAnalyzing ? '⏳ AI 해석·채점 중...' : '✨ AI 해석 · 채점 & 저장'}
              </button>
              <button type="button" class="soft-btn" data-action="ws-save-local-only" ${ui.wsAnalyzing ? 'disabled' : ''}>
                💾 사진만 저장
              </button>
            </div>
          </div>`
            : `
          <div class="ws-empty-drop">
            <div style="font-size:32px;">📄</div>
            <div style="font-size:13px; font-weight:800; color:var(--text-main); margin-top:6px;">프린트물 사진을 올려주세요</div>
            <div style="font-size:11.5px; color:var(--text-sub); margin-top:3px;">누워 찍힌 사진도 올린 뒤 🔄 버튼으로 바로 돌릴 수 있습니다</div>
          </div>`
        }
      </section>

      ${
        !hasAnyKey
          ? `
        <section class="card" style="padding:14px 16px; background:#fffbeb; border-color:#fcd34d;">
          <div style="font-size:13px; font-weight:900; color:#92400e; margin-bottom:4px;">
            🔑 AI 자동 해석·채점을 위한 Gemini API 키 연결 (1회 설정)
          </div>
          <p style="margin:0 0 8px; font-size:12px; color:#78350f; line-height:1.45;">
            현재 서버에 키가 없어 <strong>사진만 로컬 저장</strong> 모드로 동작합니다. 무료 Google AI Studio에서 발급한 Gemini API 키를 아래에 입력하시면(이 기기에만 저장) 즉시 AI 자동 해석·채점이 켜집니다!
          </p>
          <div style="display:flex; gap:6px;">
            <input id="wsLocalGeminiKeyInput" type="password" class="custom-passage-input" style="flex:1;" placeholder="AIza... Gemini API 키 입력" />
            <button type="button" class="primary-btn" style="padding:8px 14px; font-size:12.5px;" data-action="ws-save-local-key">저장</button>
          </div>
        </section>`
          : ''
      }
    `;
  }

  // TAB 2: 📂 과목별 프린트함
  if (subTab === 'archive') {
    const subjFilter = ui.wsSubjectFilter || 'all';
    const filtered = subjFilter === 'all' ? worksheets : worksheets.filter((w) => w.subject === subjFilter);

    return `
      ${segmentBar}
      <div class="pill-tabs" style="margin-top:-4px;">
        <button type="button" class="pill-btn ${subjFilter === 'all' ? 'active' : ''}" data-action="ws-filter-subject" data-subject="all">
          전체 (${worksheets.length})
        </button>
        ${WORKSHEET_SUBJECTS.map((s) => {
          const cnt = worksheets.filter((w) => w.subject === s.id).length;
          return `
            <button type="button" class="pill-btn ${subjFilter === s.id ? 'active' : ''}" data-action="ws-filter-subject" data-subject="${s.id}">
              ${s.icon} ${escapeHtml(s.id)} (${cnt})
            </button>`;
        }).join('')}
      </div>

      ${
        filtered.length
          ? subjFilter === 'all'
            ? WORKSHEET_SUBJECTS.map((s) => {
                const group = filtered.filter((w) => w.subject === s.id);
                if (!group.length) return '';
                const groupWrong = group.reduce(
                  (acc, w) => acc + (w.items || []).filter((it) => it.status === 'wrong').length,
                  0
                );
                return `
                  <div style="margin:12px 0 6px; display:flex; align-items:center; justify-content:space-between;">
                    <span style="font-size:14px; font-weight:900; color:var(--text-main);">${s.icon} ${escapeHtml(s.label)} (${group.length}장)</span>
                    ${groupWrong ? `<span class="badge fix">오답 ${groupWrong}개</span>` : ''}
                  </div>
                  <div class="ws-archive-grid">
                    ${group
                      .map((ws) => {
                        const wrongCnt = (ws.items || []).filter((it) => it.status === 'wrong').length;
                        return `
                          <button type="button" class="ws-archive-card" data-action="ws-open-detail" data-id="${escapeHtml(ws.id)}">
                            ${ws.imageDataUrl ? `<img src="${ws.imageDataUrl}" alt="" class="ws-archive-thumb" />` : '<div class="ws-archive-thumb placeholder">📄</div>'}
                            <div class="ws-archive-info">
                              <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                                <span class="badge primary" style="padding:2px 7px; font-size:10.5px;">${s.icon} ${escapeHtml(ws.subject)}</span>
                                <span class="badge ${wrongCnt ? 'fix' : 'good'}" style="padding:2px 7px; font-size:10.5px;">${wrongCnt ? `오답 ${wrongCnt}` : `${(ws.items || []).length}문항`}</span>
                              </div>
                              <div class="ws-archive-title">${escapeHtml(ws.title)}</div>
                              <div class="ws-archive-meta">${formatDateShort(ws.createdAt)} ${ws.score ? `· ${escapeHtml(ws.score)}` : ''}</div>
                            </div>
                          </button>`;
                      })
                      .join('')}
                  </div>`;
              }).join('')
            : `
        <div class="ws-archive-grid">
          ${filtered
            .map((ws) => {
              const meta = getSubjectMeta(ws.subject);
              const wrongCnt = (ws.items || []).filter((it) => it.status === 'wrong').length;
              return `
                <button type="button" class="ws-archive-card" data-action="ws-open-detail" data-id="${escapeHtml(ws.id)}">
                  ${ws.imageDataUrl ? `<img src="${ws.imageDataUrl}" alt="" class="ws-archive-thumb" />` : '<div class="ws-archive-thumb placeholder">📄</div>'}
                  <div class="ws-archive-info">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                      <span class="badge primary" style="padding:2px 7px; font-size:10.5px;">${meta.icon} ${escapeHtml(ws.subject)}</span>
                      <span class="badge ${wrongCnt ? 'fix' : 'good'}" style="padding:2px 7px; font-size:10.5px;">${wrongCnt ? `오답 ${wrongCnt}` : `${(ws.items || []).length}문항`}</span>
                    </div>
                    <div class="ws-archive-title">${escapeHtml(ws.title)}</div>
                    <div class="ws-archive-meta">${formatDateShort(ws.createdAt)} ${ws.score ? `· ${escapeHtml(ws.score)}` : ''}</div>
                  </div>
                </button>`;
            })
            .join('')}
        </div>`
          : `
        <div class="card" style="text-align:center; padding:28px 16px;">
          <div style="font-size:32px;">📂</div>
          <div style="font-size:14px; font-weight:800; margin-top:6px;">저장된 프린트물이 아직 없습니다</div>
          <div style="font-size:12px; color:var(--text-sub); margin-top:4px;">📸 프린트 올리기에서 학습지 사진을 찍어 올려보세요!</div>
        </div>`
      }
    `;
  }

  // TAB 3: ❌ 오답노트 (틀린 문제만 과목별 자동 수집)
  const subjFilter = ui.wsSubjectFilter || 'all';
  const onlyUnreviewed = ui.wsMistakeOnlyUnreviewed !== false;

  const allWrongItems = [];
  for (const ws of worksheets) {
    if (subjFilter !== 'all' && ws.subject !== subjFilter) continue;
    const meta = getSubjectMeta(ws.subject);
    (ws.items || []).forEach((it, idx) => {
      if (it.status === 'wrong') {
        if (onlyUnreviewed && it.mastered) return;
        allWrongItems.push({
          wsId: ws.id,
          idx,
          item: it,
          source: { subjectIcon: meta.icon, title: ws.title }
        });
      }
    });
  }

  return `
    ${segmentBar}
    <section class="card" style="padding:13px 16px; background:linear-gradient(135deg, #fef2f2 0%, #fff7ed 100%); border-color:#fecaca;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
        <div>
          <div style="font-size:14px; font-weight:900; color:#991b1b;">❌ 누적 오답노트 (총 ${totalMistakes}문제 · 미복습 ${unreviewedMistakes}문제)</div>
          <div style="font-size:12px; color:#7f1d1d; margin-top:2px;">프린트물이 쌓일수록 틀린 문제만 자동으로 여기에 모입니다.</div>
        </div>
        <button type="button" class="chip-action ${onlyUnreviewed ? 'active' : ''}" data-action="ws-toggle-unreviewed">
          ${onlyUnreviewed ? '🔍 미복습만 보기' : '📋 복습완료 포함'}
        </button>
      </div>
    </section>

    <div class="pill-tabs" style="margin-top:-4px;">
      <button type="button" class="pill-btn ${subjFilter === 'all' ? 'active' : ''}" data-action="ws-filter-subject" data-subject="all">전체 과목</button>
      ${WORKSHEET_SUBJECTS.map(
        (s) => `
        <button type="button" class="pill-btn ${subjFilter === s.id ? 'active' : ''}" data-action="ws-filter-subject" data-subject="${s.id}">
          ${s.icon} ${escapeHtml(s.id)}
        </button>`
      ).join('')}
    </div>

    ${
      allWrongItems.length
        ? `<div class="ws-items-stack">
            ${allWrongItems
              .map(({ wsId, idx, item, source }) =>
                renderWorksheetItemCard(wsId, item, idx, {
                  renderRubyAnnotatedSentence,
                  escapeHtml,
                  showSource: source
                })
              )
              .join('')}
          </div>`
        : `
      <div class="card" style="text-align:center; padding:28px 16px;">
        <div style="font-size:34px;">🎉</div>
        <div style="font-size:14.5px; font-weight:900; margin-top:6px;">${onlyUnreviewed && totalMistakes > 0 ? '모든 오답 복습을 완료했습니다!' : '아직 틀린 문제가 없습니다!'}</div>
        <div style="font-size:12px; color:var(--text-sub); margin-top:4px;">프린트물을 올려 채점하면 틀린 문제만 자동으로 여기에 정리됩니다.</div>
      </div>`
    }
  `;
}
