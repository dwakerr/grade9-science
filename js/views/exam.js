import {
  esc,
  icon,
  rich,
  clamp,
  formatClock,
  remainingExamSeconds,
  isExamExpired,
  DIFFICULTY,
  OPTION_LETTERS,
} from '../core.js';

function lessonsSummary(count) {
  if (count === 1) return 'درس واحد';
  if (count === 2) return 'درسان';
  if (count >= 3 && count <= 10) return `${count} دروس`;
  return `${count} درسًا`;
}

export function renderExam(ctx) {
  const { state } = ctx;
  const initialExam = state.activeExam;

  if (!initialExam) {
    ctx.viewEl.innerHTML = `
      <div class="container page-pad">
        <div class="empty-state">
          <div class="empty-icon">${icon('exam', 34)}</div>
          <h2>لا يوجد اختبار جارٍ حاليًا</h2>
          <p>ابنِ اختبارًا جديدًا باختيار أي دروس تريد، ثم ابدأ الحل. سيظهر اختبارك هنا ويمكنك متابعته في أي وقت.</p>
          <div class="empty-actions">
            <a class="btn btn-primary btn-lg" href="#/exams">${icon('exam', 18)} إنشاء اختبار جديد</a>
            <a class="btn btn-secondary" href="#/bank">${icon('bank', 17)} تدريب في بنك الأسئلة</a>
          </div>
        </div>
      </div>`;
    return;
  }

  if (isExamExpired(initialExam)) {
    ctx.submitExam(true);
    return;
  }

  let tickHandle = null;
  let promptOpen = false;
  let autoSubmitting = false;
  let current = clamp(initialExam.current, 0, initialExam.questionIds.length - 1);
  let activeExam = initialExam;
  activeExam.current = current;

  function commit() {
    if (!state.activeExam) return;
    state.activeExam.current = current;
    ctx.persistActiveExam();
    ctx.updateHeaderChrome();
  }

  function examStats(exam) {
    const answered = exam.answers.filter((value) => value !== null && value !== undefined).length;
    return { answered, total: exam.questionIds.length, unanswered: exam.questionIds.length - answered };
  }

  function questionHtml(exam, index) {
    const questionId = exam.questionIds[index];
    const question = state.questionById.get(questionId);
    const lesson = state.lessonByKey.get(question.lessonId);
    const chapter = state.chapterById.get(question.chapterId);
    const diff = DIFFICULTY[question.difficulty] ?? DIFFICULTY.medium;
    const chosen = exam.answers[index];
    const hasChosen = chosen !== null && chosen !== undefined;
    const total = exam.questionIds.length;

    const optionsHtml = question.options
      .map((option, optionIndex) => {
        const isSelected = hasChosen && chosen === optionIndex;
        return `
          <button type="button" class="q-option exam-option ${isSelected ? 'is-selected' : ''}" data-select-choice="${optionIndex}" aria-pressed="${isSelected}">
            <span class="opt-letter">${OPTION_LETTERS[optionIndex]}</span>
            <span class="opt-text">${rich(option)}</span>
            ${isSelected ? `<span class="opt-marker selected-marker">${icon('check', 15)}<span>اخترت هذه</span></span>` : ''}
          </button>`;
      })
      .join('');

    return `
      <section class="q-card exam-q-card" style="--ch:${esc(chapter.color)}" aria-label="السؤال ${index + 1} من ${total}">
        <header class="exam-q-head">
          <div class="exam-q-num">
            <span class="step-badge">${index + 1}</span>
            <span>السؤال ${index + 1} من ${total}</span>
          </div>
          <div class="exam-q-chips">
            <span class="chip chip-chapter"><span class="dot"></span>${esc(chapter.subtitle || `الفصل ${chapter.id}`)} · ${esc(lesson.shortTitle || lesson.title)}</span>
            <span class="diff-badge ${diff.className}">${diff.label}</span>
          </div>
        </header>
        <h2 class="q-prompt exam-prompt" id="examPrompt" tabindex="-1">${rich(question.prompt)}</h2>
        <div class="q-options exam-options" role="group" aria-label="اختر الإجابة الصحيحة">${optionsHtml}</div>
        <footer class="exam-q-foot">
          <button type="button" class="btn btn-secondary" data-action="prev" ${index === 0 ? 'disabled' : ''}>${icon('chevronRight', 18)} السؤال السابق</button>
          <span class="exam-answer-state ${hasChosen ? 'is-answered' : ''}">
            ${hasChosen ? `${icon('checkCircle', 15)} تم اختيار إجابة — يمكنك تغييرها` : `${icon('info', 15)} لم تختر إجابة بعد`}
          </span>
          ${
            index < total - 1
              ? `<button type="button" class="btn btn-primary" data-action="next">السؤال التالي ${icon('chevronLeft', 18)}</button>`
              : `<button type="button" class="btn btn-primary" data-action="submit">${icon('checkCircle', 18)} إنهاء وتسليم الاختبار</button>`
          }
        </footer>
      </section>`;
  }

  function buildHtml(exam) {
    const stats = examStats(exam);
    const pct = stats.total ? Math.round((stats.answered / stats.total) * 100) : 0;
    const isTimed = Boolean(exam.timer);
    return `
      <div class="exam-page">
        <div class="container page-pad exam-container">
          <header class="exam-top card">
            <div class="exam-top-main">
              <span class="eyebrow">${icon('exam', 15)} اختبار جارٍ · يُحفظ تقدمك تلقائيًا</span>
              <h1>${esc(exam.title)}</h1>
              <div class="exam-top-meta">
                <span class="chip">${exam.mode === 'perChapter' ? '15 سؤالًا لكل فصل' : '20 سؤالًا'}</span>
                <span class="chip chip-soft">${lessonsSummary(exam.lessonKeys.length)}</span>
                <span class="chip chip-soft">الأسئلة: ${stats.total}</span>
              </div>
              <div class="exam-progress-row">
                <div class="progress"><i id="examProgressFill" style="width:${pct}%"></i></div>
                <span id="examAnsweredText">أجبت عن ${stats.answered} من ${stats.total}</span>
              </div>
            </div>
            <div class="exam-top-actions">
              <div class="timer-pill ${isTimed ? '' : 'timer-untimed'}" id="examTimer" title="${isTimed ? 'الوقت المتبقي للاختبار' : 'الوقت المنقضي منذ بدء الاختبار'}">
                ${icon('clock', 16)} <span id="examTimerText">${isTimed ? '--:--' : 'الوقت 00:00'}</span>
              </div>
              <button type="button" class="btn btn-primary" data-action="submit">${icon('checkCircle', 18)} تسليم الاختبار</button>
            </div>
          </header>

          <div class="exam-grid">
            <main class="exam-main" id="examQuestionPanel">${questionHtml(exam, current)}</main>

            <aside class="exam-nav card" aria-label="خريطة الأسئلة">
              <div class="exam-nav-head">
                <h2>خريطة الأسئلة</h2>
                <span id="examNavCount">${stats.answered} / ${stats.total}</span>
              </div>
              <div class="exam-nav-legend" aria-hidden="true">
                <span><i class="legend-dot lg-current"></i> الحالي</span>
                <span><i class="legend-dot lg-answered"></i> تمت الإجابة</span>
                <span><i class="legend-dot lg-empty"></i> بدون إجابة</span>
              </div>
              <div class="qnav-grid" id="examNavGrid" role="group" aria-label="الانتقال إلى سؤال">
                ${exam.questionIds
                  .map((_, index) => {
                    const answered = exam.answers[index] !== null && exam.answers[index] !== undefined;
                    const classes = ['qnav-btn', answered ? 'answered' : '', index === current ? 'current' : ''].filter(Boolean).join(' ');
                    return `<button type="button" class="${classes}" data-goto="${index}" aria-label="السؤال ${index + 1}${answered ? ' — تمت الإجابة' : ' — بدون إجابة'}" ${index === current ? 'aria-current="true"' : ''}>${index + 1}</button>`;
                  })
                  .join('')}
              </div>
              <div class="exam-nav-foot">
                <p class="qnav-note">${icon('info', 14)} يمكنك الانتقال لأي سؤال وتغيير إجابتك قبل التسليم.</p>
                <button type="button" class="btn btn-ghost btn-sm btn-danger-text" data-action="abandon">${icon('x', 15)} إلغاء الاختبار</button>
              </div>
            </aside>
          </div>
        </div>
      </div>`;
  }

  function paintTimer() {
    const exam = state.activeExam;
    const timerEl = document.getElementById('examTimer');
    const textEl = document.getElementById('examTimerText');
    if (!exam || !timerEl || !textEl) return;
    if (exam.timer) {
      const remaining = remainingExamSeconds(exam);
      textEl.textContent = `المتبقي ${formatClock(remaining)}`;
      const limit = exam.timer.limitSeconds;
      timerEl.classList.toggle('timer-danger', remaining <= 60 || remaining <= limit * 0.1);
    } else {
      const elapsed = Math.max(0, Math.floor((Date.now() - exam.startedAt) / 1000));
      textEl.textContent = `الوقت ${formatClock(elapsed)}`;
      timerEl.classList.remove('timer-danger');
    }
  }

  function ensureNavVisible() {
    const grid = document.getElementById('examNavGrid');
    const currentBtn = grid?.querySelector('.qnav-btn.current');
    if (!grid || !currentBtn) return;
    const gridRect = grid.getBoundingClientRect();
    const btnRect = currentBtn.getBoundingClientRect();
    if (btnRect.top < gridRect.top + 4) {
      grid.scrollTop -= gridRect.top + 4 - btnRect.top;
    } else if (btnRect.bottom > gridRect.bottom - 4) {
      grid.scrollTop += btnRect.bottom - (gridRect.bottom - 4);
    }
  }

  function renderScreen(options = {}) {
    const exam = state.activeExam;
    if (!exam) return;
    const previousGrid = document.getElementById('examNavGrid');
    const navScroll = options.preserveNavScroll && previousGrid ? previousGrid.scrollTop : 0;
    const previousScrollY = window.scrollY;

    ctx.viewEl.innerHTML = buildHtml(exam);

    const grid = document.getElementById('examNavGrid');
    if (grid) {
      if (options.preserveNavScroll) grid.scrollTop = navScroll;
      else ensureNavVisible();
    }
    paintTimer();

    if (options.scrollTop) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else if (options.preserveScroll) {
      window.scrollTo({ top: previousScrollY, behavior: 'instant' });
    }
    if (options.focusSelector) {
      const target = ctx.viewEl.querySelector(options.focusSelector);
      if (target) {
        try {
          target.focus({ preventScroll: true });
        } catch {
          // Ignore focus errors.
        }
      }
    }
  }

  function goToQuestion(index, options = {}) {
    const exam = state.activeExam;
    if (!exam) return;
    const target = clamp(index, 0, exam.questionIds.length - 1);
    if (target !== current) {
      current = target;
      exam.current = current;
      commit();
      renderScreen({ scrollTop: true, focusSelector: '#examPrompt' });
    } else if (options.forceRender) {
      renderScreen({ preserveScroll: true, preserveNavScroll: true, focusSelector: '#examPrompt' });
    }
  }

  function selectChoice(choiceIndex) {
    const exam = state.activeExam;
    if (!exam) return;
    const question = state.questionById.get(exam.questionIds[current]);
    if (!question || !Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex >= question.options.length) return;
    if (exam.answers[current] === choiceIndex) return;
    exam.answers[current] = choiceIndex;
    commit();
    renderScreen({
      preserveScroll: true,
      preserveNavScroll: true,
      focusSelector: `.exam-option[data-select-choice="${choiceIndex}"]`,
    });
  }

  async function requestSubmit() {
    const exam = state.activeExam;
    if (!exam || promptOpen) return;
    const stats = examStats(exam);
    const message =
      stats.unanswered > 0
        ? `<p>أجبت عن <strong>${stats.answered}</strong> من <strong>${stats.total}</strong> سؤالًا، وما زال هناك <strong>${stats.unanswered}</strong> سؤالًا بدون إجابة.</p>
           <p>الأسئلة غير المجابة ستُحتسب خاطئة. هل تريد تسليم الاختبار الآن؟</p>`
        : `<p>أجبت عن جميع الأسئلة (<strong>${stats.total}</strong> من <strong>${stats.total}</strong>).</p>
           <p>بعد التسليم لا يمكنك تعديل إجاباتك. هل أنت جاهز لرؤية نتيجتك؟</p>`;
    promptOpen = true;
    try {
      const confirmed = await ctx.confirm({
        title: stats.unanswered > 0 ? 'تسليم الاختبار قبل إكماله؟' : 'تسليم الاختبار؟',
        message,
        confirmText: 'تسليم الاختبار',
        cancelText: 'متابعة الحل',
        danger: stats.unanswered > 0,
      });
      if (!confirmed) return;
      commit();
      if (tickHandle) {
        clearInterval(tickHandle);
        tickHandle = null;
      }
      ctx.submitExam(false);
    } finally {
      promptOpen = false;
    }
  }

  function onViewClick(event) {
    const exam = state.activeExam;
    if (!exam) return;

    const gotoButton = event.target.closest('[data-goto]');
    if (gotoButton) {
      const index = Number(gotoButton.dataset.goto);
      if (Number.isInteger(index)) goToQuestion(index);
      return;
    }

    const choiceButton = event.target.closest('[data-select-choice]');
    if (choiceButton) {
      selectChoice(Number(choiceButton.dataset.selectChoice));
      return;
    }

    const actionButton = event.target.closest('[data-action]');
    if (!actionButton) return;
    const action = actionButton.dataset.action;
    if (action === 'prev') {
      goToQuestion(current - 1);
    } else if (action === 'next') {
      goToQuestion(current + 1);
    } else if (action === 'submit') {
      requestSubmit();
    } else if (action === 'abandon') {
      ctx.abandonExam();
    }
  }

  function onKeyDown(event) {
    if (promptOpen || document.querySelector('.modal-backdrop')) return;
    const target = event.target;
    const tag = target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const exam = state.activeExam;
    if (!exam) return;

    if (['1', '2', '3', '4'].includes(event.key)) {
      event.preventDefault();
      selectChoice(Number(event.key) - 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goToQuestion(current + 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goToQuestion(current - 1);
    }
  }

  function tick() {
    const exam = state.activeExam;
    if (!exam) return;
    paintTimer();
    if (exam.timer && remainingExamSeconds(exam) <= 0 && !autoSubmitting) {
      autoSubmitting = true;
      if (tickHandle) {
        clearInterval(tickHandle);
        tickHandle = null;
      }
      ctx.submitExam(true);
    }
  }

  ctx.viewEl.addEventListener('click', onViewClick);
  document.addEventListener('keydown', onKeyDown);
  renderScreen();
  paintTimer();
  tickHandle = setInterval(tick, 1000);

  return () => {
    if (tickHandle) {
      clearInterval(tickHandle);
      tickHandle = null;
    }
    ctx.viewEl.removeEventListener('click', onViewClick);
    document.removeEventListener('keydown', onKeyDown);
  };
}
