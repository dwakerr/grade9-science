import {
  esc,
  icon,
  rich,
  formatDate,
  formatDurationText,
  percentColor,
  resultMessage,
  DIFFICULTY,
  OPTION_LETTERS,
} from '../core.js';

const REVIEW_PAGE_SIZE = 20;

export function renderResult(ctx, { resultId }) {
  const { state } = ctx;
  const result = resultId
    ? state.history.find((item) => item.id === resultId)
    : state.history[0] ?? null;

  if (!result) {
    ctx.viewEl.innerHTML = `
      <div class="container page-pad">
        <div class="empty-state">
          <div class="empty-icon">${icon('search', 34)}</div>
          <h2>${resultId ? 'لم يتم العثور على هذه النتيجة' : 'لا توجد نتائج اختبارات بعد'}</h2>
          <p>${resultId ? 'ربما تم مسح السجل أو أن الرابط غير صحيح.' : 'ابدأ أول اختبار لك وستظهر نتيجتك هنا مع مراجعة كاملة لكل سؤال.'}</p>
          <div class="empty-actions">
            <a class="btn btn-primary" href="#/exams">${icon('exam', 18)} إنشاء اختبار</a>
            <a class="btn btn-secondary" href="#/progress">${icon('chart', 17)} عرض تقدمي</a>
          </div>
        </div>
      </div>`;
    return;
  }

  const message = resultMessage(result.percent);
  const ringRadius = 52;
  const circumference = 2 * Math.PI * ringRadius;
  const dashOffset = circumference * (1 - result.percent / 100);
  const ringColor = percentColor(result.percent);
  const mistakes = result.wrong + result.unanswered;

  const orderedBreakdown = state.lessons
    .map((lesson) => {
      const item = result.byLesson.find((entry) => entry.lessonId === lesson.key);
      return item ? { ...item, lesson } : null;
    })
    .filter(Boolean);

  const breakdownHtml = orderedBreakdown
    .map((item) => {
      const pct = item.total ? Math.round((item.correct / item.total) * 100) : 0;
      const chapter = item.lesson.chapter;
      return `
        <div class="breakdown-row" style="--ch:${esc(chapter.color)}">
          <div class="breakdown-label">
            <span class="dot"></span>
            <span class="breakdown-title">${esc(item.lesson.title)}</span>
          </div>
          <div class="breakdown-bar-row">
            <div class="progress"><i style="width:${pct}%;background:${pct >= 65 ? 'var(--ch)' : pct >= 50 ? 'var(--amber)' : 'var(--danger)'}"></i></div>
            <span class="breakdown-score">${item.correct} / ${item.total} · ${pct}%</span>
          </div>
        </div>`;
    })
    .join('');

  let filter = 'all';
  let reviewPage = 1;

  const reviewItemsAll = result.questionIds.map((questionId, index) => ({
    questionId,
    index,
    chosen: Number.isInteger(result.answers[index]) ? result.answers[index] : null,
  }));

  const counts = {
    all: result.total,
    mistakes,
    wrong: result.wrong,
    unanswered: result.unanswered,
    correct: result.correct,
  };

  ctx.viewEl.innerHTML = `
    <div class="result-page">
      <div class="container page-pad">
        <a class="back-link" href="#/progress">${icon('arrowRight', 17)} العودة إلى تقدمي</a>

        <section class="result-hero card" style="--ring-color:${ringColor}">
          <div class="score-visual">
            <svg class="score-ring" viewBox="0 0 120 120" role="img" aria-label="نسبة النجاح ${result.percent}%">
              <circle class="ring-track" cx="60" cy="60" r="${ringRadius}"></circle>
              <circle class="ring-value" cx="60" cy="60" r="${ringRadius}" stroke="${ringColor}" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}"></circle>
            </svg>
            <div class="score-center">
              <strong>${result.percent}%</strong>
              <span>النتيجة</span>
            </div>
          </div>

          <div class="result-info">
            <div class="result-kicker-row">
              <span class="eyebrow">${icon('checkCircle', 15)} نتيجة الاختبار</span>
              ${result.timedOut ? `<span class="badge badge-warning">${icon('clock', 13)} انتهى الوقت — سُلّم تلقائيًا</span>` : ''}
            </div>
            <h1>${esc(message.title)}</h1>
            <p class="result-lede">${esc(message.text)}</p>
            <div class="result-title">${esc(result.title)}</div>
            <div class="result-meta">
              <span>${icon('calendar', 15)} ${esc(formatDate(result.createdAt))}</span>
              <span>${icon('clock', 15)} استغرقت ${esc(formatDurationText(result.durationSeconds))}</span>
              <span>${icon('exam', 15)} ${result.total} سؤالًا</span>
            </div>

            <div class="result-stats">
              <div class="result-stat stat-correct"><strong>${result.correct}</strong><span>إجابة صحيحة</span></div>
              <div class="result-stat stat-wrong"><strong>${result.wrong}</strong><span>إجابة خاطئة</span></div>
              <div class="result-stat stat-empty"><strong>${result.unanswered}</strong><span>بدون إجابة</span></div>
              <div class="result-stat stat-total"><strong>${result.total}</strong><span>إجمالي الأسئلة</span></div>
            </div>

            <div class="result-actions">
              <button type="button" class="btn btn-primary" data-result-action="retake">${icon('refresh', 17)} اختبار جديد بنفس الإعدادات</button>
              ${mistakes > 0 ? `<button type="button" class="btn btn-secondary" data-result-action="mistakes">${icon('eye', 17)} مراجعة الأخطاء (${mistakes})</button>` : ''}
              <a class="btn btn-ghost" href="#/exams">${icon('exam', 17)} اختبار آخر</a>
            </div>
          </div>
        </section>

        ${
          orderedBreakdown.length
            ? `<section class="section">
                <div class="section-head section-head-tight">
                  <div>
                    <span class="eyebrow">${icon('chart', 15)} تفصيل الأداء</span>
                    <h2>النتيجة حسب الدروس</h2>
                  </div>
                </div>
                <div class="card breakdown-card">
                  <div class="breakdown-grid">${breakdownHtml}</div>
                </div>
              </section>`
            : ''
        }

        <section class="section" id="reviewTop">
          <div class="section-head section-head-tight">
            <div>
              <span class="eyebrow">${icon('book', 15)} مراجعة شاملة</span>
              <h2>مراجعة الأسئلة والإجابات الصحيحة</h2>
              <p class="section-sub">لكل سؤال: إجابتك، الإجابة الصحيحة، والشرح الكامل مع الصفحة المرجعية في الكتاب.</p>
            </div>
          </div>

          <div class="review-toolbar card">
            <div class="segmented" id="reviewFilters" role="group" aria-label="تصفية الأسئلة للمراجعة">
              <button type="button" class="seg-btn active" data-review-filter="all">الكل (${counts.all})</button>
              <button type="button" class="seg-btn" data-review-filter="mistakes">الأخطاء وبدون إجابة (${counts.mistakes})</button>
              <button type="button" class="seg-btn" data-review-filter="correct">الصحيحة (${counts.correct})</button>
            </div>
            <span class="review-count" id="reviewCount"></span>
          </div>

          <div id="reviewList" class="review-list"></div>
          <nav id="reviewPagination" class="pagination" aria-label="صفحات مراجعة الأسئلة"></nav>
        </section>
      </div>
    </div>`;

  const rootEl = ctx.viewEl.querySelector('.result-page');
  const filtersEl = rootEl.querySelector('#reviewFilters');
  const reviewCountEl = rootEl.querySelector('#reviewCount');
  const reviewListEl = rootEl.querySelector('#reviewList');
  const reviewPaginationEl = rootEl.querySelector('#reviewPagination');
  const reviewTopEl = rootEl.querySelector('#reviewTop');

  function matchesFilter(item) {
    if (filter === 'correct') {
      const q = state.questionById.get(item.questionId);
      return item.chosen !== null && q && item.chosen === q.answer;
    }
    if (filter === 'mistakes') {
      const q = state.questionById.get(item.questionId);
      return item.chosen === null || (q && item.chosen !== q.answer);
    }
    return true;
  }

  function reviewCard(item) {
    const question = state.questionById.get(item.questionId);
    const lesson = state.lessonByKey.get(question.lessonId);
    const chapter = state.chapterById.get(question.chapterId);
    const diff = DIFFICULTY[question.difficulty] ?? DIFFICULTY.medium;
    const unanswered = item.chosen === null;
    const isCorrect = !unanswered && item.chosen === question.answer;
    const statusClass = isCorrect ? 'review-correct' : unanswered ? 'review-unanswered' : 'review-wrong';
    const statusLabel = isCorrect ? 'إجابة صحيحة' : unanswered ? 'بدون إجابة' : 'إجابة خاطئة';
    const statusIcon = isCorrect ? 'checkCircle' : unanswered ? 'info' : 'xCircle';

    const optionsHtml = question.options
      .map((option, index) => {
        const isAnswer = index === question.answer;
        const isChosen = item.chosen === index;
        let classes = 'q-option review-option';
        let marker = '';
        if (isAnswer && isChosen) {
          classes += ' is-correct';
          marker = `<span class="opt-marker">${icon('check', 15)}<span>الإجابة الصحيحة · إجابتك</span></span>`;
        } else if (isAnswer) {
          classes += ' is-correct';
          marker = `<span class="opt-marker">${icon('check', 15)}<span>الإجابة الصحيحة</span></span>`;
        } else if (isChosen) {
          classes += ' is-wrong';
          marker = `<span class="opt-marker">${icon('x', 15)}<span>إجابتك</span></span>`;
        }
        return `
          <div class="${classes}">
            <span class="opt-letter">${OPTION_LETTERS[index]}</span>
            <span class="opt-text">${rich(option)}</span>
            ${marker}
          </div>`;
      })
      .join('');

    return `
      <article class="q-card review-card ${statusClass}" data-index="${item.index}" style="--ch:${esc(chapter.color)}">
        <header class="q-head">
          <span class="q-number">سؤال ${item.index + 1}</span>
          <span class="chip chip-chapter"><span class="dot"></span>${esc(chapter.subtitle || `الفصل ${chapter.id}`)} · ${esc(lesson.shortTitle || lesson.title)}</span>
          <span class="diff-badge ${diff.className}">${diff.label}</span>
          <span class="review-status ${statusClass}">${icon(statusIcon, 15)} ${statusLabel}</span>
        </header>
        <div class="q-prompt">${rich(question.prompt)}</div>
        <div class="q-options review-options" aria-label="الخيارات والإجابة الصحيحة">${optionsHtml}</div>
        <div class="q-feedback ${isCorrect ? 'feedback-correct' : unanswered ? 'feedback-info' : 'feedback-wrong'}">
          <div class="q-feedback-head">
            ${icon(statusIcon, 18)}
            ${
              isCorrect
                ? '<strong>إجابتك صحيحة.</strong> أحسنت!'
                : unanswered
                  ? `<strong>لم تُجب عن هذا السؤال.</strong> الإجابة الصحيحة هي (${OPTION_LETTERS[question.answer]}).`
                  : `<strong>إجابتك غير صحيحة.</strong> الإجابة الصحيحة هي (${OPTION_LETTERS[question.answer]}).`
            }
          </div>
          <div class="q-explanation">
            <span class="explain-label">${icon('pen', 15)} الشرح</span>
            <p>${rich(question.explanation)}</p>
          </div>
        </div>
        <footer class="q-foot">
          <a class="btn btn-ghost btn-sm" href="#/book/${question.sourcePage}">${icon('book', 16)} راجع صفحة ${question.sourcePage} في الكتاب</a>
        </footer>
      </article>`;
  }

  function renderReview(options = {}) {
    const items = reviewItemsAll.filter(matchesFilter);
    const totalPages = Math.max(1, Math.ceil(items.length / REVIEW_PAGE_SIZE));
    reviewPage = Math.min(Math.max(1, reviewPage), totalPages);
    const start = (reviewPage - 1) * REVIEW_PAGE_SIZE;
    const pageItems = items.slice(start, start + REVIEW_PAGE_SIZE);
    reviewCountEl.textContent = items.length
      ? `عرض ${start + 1}–${Math.min(start + REVIEW_PAGE_SIZE, items.length)} من ${items.length} سؤالًا`
      : 'لا توجد أسئلة في هذه الفئة';

    filtersEl.querySelectorAll('[data-review-filter]').forEach((button) => {
      button.classList.toggle('active', button.dataset.reviewFilter === filter);
    });

    if (!pageItems.length) {
      reviewListEl.innerHTML = `
        <div class="empty-state empty-state-compact">
          <div class="empty-icon">${icon('checkCircle', 30)}</div>
          <h3>لا توجد أسئلة في هذه الفئة</h3>
          <p>${filter === 'mistakes' ? 'إجاباتك كلها صحيحة! لا توجد أخطاء لمراجعتها.' : 'جرّب فئة أخرى من التصفية.'}</p>
          <div class="empty-actions"><button type="button" class="btn btn-secondary btn-sm" data-review-filter-reset>عرض جميع الأسئلة</button></div>
        </div>`;
      reviewPaginationEl.innerHTML = '';
    } else {
      reviewListEl.innerHTML = pageItems.map((item) => reviewCard(item)).join('');
      reviewPaginationEl.innerHTML = buildPagination(totalPages);
    }

    if (options.scroll) scrollToReview();
  }

  function buildPagination(totalPages) {
    if (totalPages <= 1) return `<span class="page-info">صفحة 1 من 1</span>`;
    const pages = [];
    for (let i = 1; i <= totalPages; i += 1) {
      if (i === 1 || i === totalPages || Math.abs(i - reviewPage) <= 2) pages.push(i);
      else if (pages[pages.length - 1] !== '…') pages.push('…');
    }
    return `
      <button type="button" class="page-btn page-prev" data-review-page="${reviewPage - 1}" ${reviewPage <= 1 ? 'disabled' : ''}>${icon('chevronRight', 16)} السابق</button>
      ${pages
        .map((item) =>
          item === '…'
            ? '<span class="page-ellipsis">…</span>'
            : `<button type="button" class="page-btn ${item === reviewPage ? 'active' : ''}" data-review-page="${item}" ${item === reviewPage ? 'aria-current="page"' : ''}>${item}</button>`,
        )
        .join('')}
      <button type="button" class="page-btn page-next" data-review-page="${reviewPage + 1}" ${reviewPage >= totalPages ? 'disabled' : ''}>التالي ${icon('chevronLeft', 16)}</button>
      <span class="page-info">صفحة ${reviewPage} من ${totalPages}</span>`;
  }

  function scrollToReview() {
    const offset = (document.getElementById('topbar')?.offsetHeight ?? 70) + 14;
    const y = reviewTopEl.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }

  function setFilter(nextFilter) {
    filter = nextFilter;
    reviewPage = 1;
    renderReview({ scroll: true });
  }

  rootEl.addEventListener('click', (event) => {
    const retake = event.target.closest('[data-result-action="retake"]');
    if (retake) {
      ctx.retakeResult(result);
      return;
    }
    const mistakesBtn = event.target.closest('[data-result-action="mistakes"]');
    if (mistakesBtn) {
      setFilter('mistakes');
      return;
    }
    const filterBtn = event.target.closest('[data-review-filter]');
    if (filterBtn) {
      setFilter(filterBtn.dataset.reviewFilter);
      return;
    }
    if (event.target.closest('[data-review-filter-reset]')) {
      setFilter('all');
      return;
    }
    const pageBtn = event.target.closest('[data-review-page]');
    if (pageBtn && !pageBtn.disabled) {
      const nextPage = Number(pageBtn.dataset.reviewPage);
      if (!Number.isFinite(nextPage)) return;
      reviewPage = nextPage;
      renderReview({ scroll: true });
    }
  });

  renderReview();
}
