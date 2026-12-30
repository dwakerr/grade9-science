import {
  esc,
  icon,
  rich,
  DIFFICULTY,
  OPTION_LETTERS,
  CHAPTER_EXAM_QUESTIONS,
} from '../core.js';

const PAGE_SIZE = 20;

export function renderBank(ctx, { lessonKeyParam }) {
  const { state } = ctx;
  let chapterId = 'all';
  let lessonKey = 'all';
  let query = '';
  let page = 1;

  const selected = new Map();
  const revealed = new Set();

  if (lessonKeyParam) {
    const lesson = state.lessonByKey.get(lessonKeyParam);
    if (lesson) {
      chapterId = String(lesson.chapterId);
      lessonKey = lesson.key;
    }
  }

  let filtered = [];
  let pageItems = [];

  const chapterOptions = [
    `<option value="all">كل الفصول (${state.chapters.length})</option>`,
    ...state.chapters.map(
      (chapter) =>
        `<option value="${chapter.id}">${esc(chapter.subtitle || `الفصل ${chapter.id}`)} · ${esc(chapter.title)}</option>`,
    ),
  ].join('');

  ctx.viewEl.innerHTML = `
    <div class="container page-pad bank-page">
      <header class="page-head">
        <div>
          <span class="eyebrow">${icon('bank', 15)} تدريب شامل</span>
          <h1>بنك الأسئلة</h1>
          <p class="page-lede">
            ${state.questions.length} سؤالًا اختيارًا من متعدد لكل دروس الفصول 1–6. اختر الإجابة لتعرف
            صحتها فورًا، مع شرح الخطوات ورقم الصفحة المرجعية في الكتاب.
          </p>
        </div>
        <div class="page-head-stats">
          <span class="stat-chip">${icon('bank', 16)} ${state.questions.length} سؤالًا</span>
          <span class="stat-chip">${icon('book', 16)} ${state.lessons.length} درسًا</span>
          <span class="stat-chip">${icon('checkCircle', 16)} إجابة موثقة بالشرح</span>
        </div>
      </header>

      <section class="bank-filters card" aria-label="تصفية الأسئلة">
        <div class="filter-field">
          <label for="bankChapter">الفصل</label>
          <select id="bankChapter" class="form-select">${chapterOptions}</select>
        </div>
        <div class="filter-field filter-lesson">
          <label for="bankLesson">الدرس</label>
          <select id="bankLesson" class="form-select"></select>
        </div>
        <div class="filter-field filter-search">
          <label for="bankSearch">البحث في الأسئلة</label>
          <div class="input-with-icon">
            ${icon('search', 17)}
            <input id="bankSearch" class="form-input" type="search" placeholder="ابحث بكلمة من السؤال أو الشرح أو الخيارات…" autocomplete="off" value="${esc(query)}">
          </div>
        </div>
        <div class="filter-field filter-reset">
          <button type="button" class="btn btn-ghost btn-sm" id="bankReset">${icon('refresh', 16)} إعادة التصفية</button>
        </div>
      </section>

      <div id="bankResultsTop" class="bank-results-top">
        <div id="bankSummary" class="bank-summary"></div>
      </div>

      <div id="bankList" class="bank-list"></div>
      <nav id="bankPagination" class="pagination" aria-label="صفحات بنك الأسئلة"></nav>
    </div>`;

  const chapterSelect = ctx.viewEl.querySelector('#bankChapter');
  const lessonSelect = ctx.viewEl.querySelector('#bankLesson');
  const searchInput = ctx.viewEl.querySelector('#bankSearch');
  const resetBtn = ctx.viewEl.querySelector('#bankReset');
  const summaryEl = ctx.viewEl.querySelector('#bankSummary');
  const listEl = ctx.viewEl.querySelector('#bankList');
  const paginationEl = ctx.viewEl.querySelector('#bankPagination');

  chapterSelect.value = chapterId;
  searchInput.value = query;

  function rebuildLessonOptions() {
    const lessons =
      chapterId === 'all'
        ? state.lessons
        : state.chapters.find((chapter) => String(chapter.id) === chapterId)?.lessons ?? [];
    const opts = [
      `<option value="all">كل دروس ${chapterId === 'all' ? 'الفصول' : 'الفصل'} (${lessons.length})</option>`,
      ...lessons.map(
        (lesson) =>
          `<option value="${esc(lesson.key)}">${esc(lesson.id)} · ${esc(lesson.title)}</option>`,
      ),
    ];
    lessonSelect.innerHTML = opts.join('');
    if (lessonKey !== 'all' && !lessons.some((lesson) => lesson.key === lessonKey)) {
      lessonKey = 'all';
    }
    lessonSelect.value = lessonKey;
  }

  function computeFiltered() {
    const q = query.trim().toLowerCase();
    const terms = q ? q.split(/\s+/) : [];
    return state.questions.filter((question) => {
      if (chapterId !== 'all' && String(question.chapterId) !== chapterId) return false;
      if (lessonKey !== 'all' && question.lessonId !== lessonKey) return false;
      if (!terms.length) return true;
      const lesson = state.lessonByKey.get(question.lessonId);
      const chapter = state.chapterById.get(question.chapterId);
      const haystack = [
        question.prompt,
        question.explanation,
        ...question.options,
        lesson?.title ?? '',
        lesson?.shortTitle ?? '',
        chapter?.title ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
  }

  function overallStats() {
    const values = Object.values(state.progress.questionStats);
    const attempts = values.reduce((sum, item) => sum + item.attempts, 0);
    const correct = values.reduce((sum, item) => sum + item.correct, 0);
    return { attempts, correct, accuracy: attempts ? Math.round((correct / attempts) * 100) : 0 };
  }

  function renderSummary() {
    const stats = overallStats();
    const activeLesson = lessonKey !== 'all' ? state.lessonByKey.get(lessonKey) : null;
    const activeChapter = chapterId !== 'all' ? state.chapterById.get(Number(chapterId)) : null;
    let quickAction = '';
    if (activeLesson) {
      quickAction = `<button type="button" class="btn btn-primary btn-sm" data-bank-exam="lesson" data-key="${esc(activeLesson.key)}">${icon('exam', 16)} اختبار الدرس · 20 سؤالًا</button>`;
    } else if (activeChapter) {
      quickAction = `<button type="button" class="btn btn-primary btn-sm" data-bank-exam="chapter" data-chapter="${activeChapter.id}">${icon('exam', 16)} اختبار الفصل · ${CHAPTER_EXAM_QUESTIONS} سؤالًا</button>`;
    } else {
      quickAction = `<a class="btn btn-secondary btn-sm" href="#/exams">${icon('exam', 16)} اختبار مخصص</a>`;
    }

    summaryEl.innerHTML = `
      <div class="bank-summary-text">
        <strong>${filtered.length}</strong> ${filtered.length === 1 ? 'سؤال' : 'سؤالًا'}
        ${activeLesson ? `في درس «${esc(activeLesson.title)}»` : activeChapter ? `في ${esc(activeChapter.subtitle || `الفصل ${activeChapter.id}`)}` : 'في بنك الأسئلة'}
        ${filtered.length ? `<span class="bank-summary-sub">عرض ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, filtered.length)}</span>` : ''}
      </div>
      <div class="bank-summary-side">
        <span class="bank-practice-stat" title="إحصاء محاولاتك في بنك الأسئلة">${icon('target', 15)} محاولاتك: <strong>${stats.attempts}</strong>${stats.attempts ? ` · الدقة ${stats.accuracy}%` : ''}</span>
        ${quickAction}
      </div>`;
  }

  function renderCard(question, number) {
    const lesson = state.lessonByKey.get(question.lessonId);
    const chapter = state.chapterById.get(question.chapterId);
    const diff = DIFFICULTY[question.difficulty] ?? DIFFICULTY.medium;
    const chosen = selected.has(question.id) ? selected.get(question.id) : null;
    const hasChosen = chosen !== null;
    const isRevealed = revealed.has(question.id);
    const answered = hasChosen || isRevealed;
    const isCorrect = hasChosen && chosen === question.answer;

    const optionsHtml = question.options
      .map((option, index) => {
        let classes = 'q-option';
        let marker = '';
        if (hasChosen) {
          if (index === question.answer) {
            classes += ' is-correct';
            marker = `<span class="opt-marker">${icon('check', 15)}<span>الإجابة الصحيحة</span></span>`;
          } else if (index === chosen) {
            classes += ' is-wrong';
            marker = `<span class="opt-marker">${icon('x', 15)}<span>إجابتك</span></span>`;
          }
        } else if (isRevealed && index === question.answer) {
          classes += ' is-correct is-revealed';
          marker = `<span class="opt-marker">${icon('check', 15)}<span>الإجابة الصحيحة</span></span>`;
        }
        return `
          <button type="button" class="${classes}" data-choice="${index}" ${answered ? 'disabled' : ''} aria-pressed="${hasChosen && chosen === index}">
            <span class="opt-letter">${OPTION_LETTERS[index]}</span>
            <span class="opt-text">${rich(option)}</span>
            ${marker}
          </button>`;
      })
      .join('');

    let feedbackHtml = '';
    if (answered) {
      const feedbackClass = hasChosen ? (isCorrect ? 'feedback-correct' : 'feedback-wrong') : 'feedback-info';
      const head = hasChosen
        ? isCorrect
          ? `${icon('checkCircle', 19)} <strong>إجابة صحيحة، أحسنت!</strong>`
          : `${icon('xCircle', 19)} <strong>إجابة غير صحيحة.</strong> الإجابة الصحيحة هي (${OPTION_LETTERS[question.answer]}).`
        : `${icon('info', 19)} <strong>الإجابة الصحيحة هي (${OPTION_LETTERS[question.answer]}).</strong>`;
      feedbackHtml = `
        <div class="q-feedback ${feedbackClass}">
          <div class="q-feedback-head">${head}</div>
          <div class="q-explanation">
            <span class="explain-label">${icon('pen', 15)} الشرح</span>
            <p>${rich(question.explanation)}</p>
          </div>
        </div>`;
    }

    return `
      <article class="q-card ${answered ? (hasChosen ? (isCorrect ? 'answered-correct' : 'answered-wrong') : 'revealed') : ''}" data-qid="${esc(question.id)}" style="--ch:${esc(chapter.color)}">
        <header class="q-head">
          <span class="q-number">سؤال ${number}</span>
          <span class="chip chip-chapter"><span class="dot"></span>${esc(chapter.subtitle || `الفصل ${chapter.id}`)} · ${esc(lesson.shortTitle || lesson.title)}</span>
          <span class="diff-badge ${diff.className}">${diff.label}</span>
          <a class="q-page-link" href="#/book/${question.sourcePage}" title="افتح الصفحة المرجعية في الكتاب">${icon('book', 14)} صفحة ${question.sourcePage}</a>
        </header>
        <div class="q-prompt">${rich(question.prompt)}</div>
        <div class="q-options" role="group" aria-label="خيارات الإجابة">${optionsHtml}</div>
        ${feedbackHtml}
        <footer class="q-foot">
          ${
            !answered
              ? `<button type="button" class="btn btn-ghost btn-sm" data-q-action="reveal">${icon('eye', 16)} إظهار الإجابة والشرح</button>`
              : `<button type="button" class="btn btn-ghost btn-sm" data-q-action="retry">${icon('refresh', 16)} حاول مرة أخرى</button>`
          }
          <a class="btn btn-ghost btn-sm" href="#/book/${question.sourcePage}">${icon('book', 16)} راجع صفحة ${question.sourcePage} في الكتاب</a>
          ${hasChosen ? `<span class="q-foot-note">${icon('checkCircle', 14)} سُجّلت المحاولة في تقدمك</span>` : ''}
        </footer>
      </article>`;
  }

  function renderList(options = {}) {
    filtered = computeFiltered();
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    page = Math.min(Math.max(1, page), totalPages);
    const start = (page - 1) * PAGE_SIZE;
    pageItems = filtered.slice(start, start + PAGE_SIZE);
    renderSummary();

    if (!pageItems.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">${icon('search', 32)}</div>
          <h2>لا توجد أسئلة مطابقة</h2>
          <p>جرّب تغيير الفصل أو الدرس أو مسح عبارة البحث.</p>
          <div class="empty-actions"><button type="button" class="btn btn-secondary" data-bank-reset>${icon('refresh', 16)} مسح التصفية والبحث</button></div>
        </div>`;
      paginationEl.innerHTML = '';
    } else {
      listEl.innerHTML = pageItems.map((question, index) => renderCard(question, start + index + 1)).join('');
      paginationEl.innerHTML = buildPagination(totalPages);
    }

    if (options.scrollTop) {
      const top = document.getElementById('bankResultsTop');
      const offset = (document.getElementById('topbar')?.offsetHeight ?? 70) + 14;
      const y = top ? top.getBoundingClientRect().top + window.scrollY - offset : 0;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  }

  function buildPagination(totalPages) {
    if (totalPages <= 1) {
      return `<span class="page-info">صفحة 1 من 1</span>`;
    }
    const pages = [];
    for (let i = 1; i <= totalPages; i += 1) {
      if (i === 1 || i === totalPages || Math.abs(i - page) <= 2) {
        pages.push(i);
      } else if (pages[pages.length - 1] !== '…') {
        pages.push('…');
      }
    }
    return `
      <button type="button" class="page-btn page-prev" data-page-nav="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${icon('chevronRight', 16)} السابق</button>
      ${pages
        .map((item) =>
          item === '…'
            ? `<span class="page-ellipsis">…</span>`
            : `<button type="button" class="page-btn ${item === page ? 'active' : ''}" data-page-nav="${item}" ${item === page ? 'aria-current="page"' : ''}>${item}</button>`,
        )
        .join('')}
      <button type="button" class="page-btn page-next" data-page-nav="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>التالي ${icon('chevronLeft', 16)}</button>
      <span class="page-info">صفحة ${page} من ${totalPages}</span>`;
  }

  function scrollToResults() {
    const top = document.getElementById('bankResultsTop');
    const offset = (document.getElementById('topbar')?.offsetHeight ?? 70) + 14;
    const y = top ? top.getBoundingClientRect().top + window.scrollY - offset : 0;
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }

  /* ----------------------------- events ----------------------------- */

  chapterSelect.addEventListener('change', () => {
    chapterId = chapterSelect.value;
    page = 1;
    rebuildLessonOptions();
    renderList();
  });

  lessonSelect.addEventListener('change', () => {
    lessonKey = lessonSelect.value;
    if (lessonKey !== 'all') {
      const lesson = state.lessonByKey.get(lessonKey);
      if (lesson) {
        chapterId = String(lesson.chapterId);
        chapterSelect.value = chapterId;
        rebuildLessonOptions();
        lessonSelect.value = lessonKey;
      }
    }
    page = 1;
    renderList();
  });

  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    page = 1;
    renderList();
  });

  function resetFilters() {
    chapterId = 'all';
    lessonKey = 'all';
    query = '';
    page = 1;
    chapterSelect.value = 'all';
    searchInput.value = '';
    rebuildLessonOptions();
    renderList();
  }

  resetBtn.addEventListener('click', resetFilters);

  summaryEl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-bank-exam]');
    if (!button) return;
    if (button.dataset.bankExam === 'lesson') {
      ctx.startExam({ lessonKeys: [button.dataset.key], mode: 'total', timedMinutes: null });
    } else if (button.dataset.bankExam === 'chapter') {
      const chapter = state.chapterById.get(Number(button.dataset.chapter));
      if (!chapter) return;
      ctx.startExam({ lessonKeys: chapter.lessons.map((lesson) => lesson.key), mode: 'perChapter', timedMinutes: null });
    }
  });

  listEl.addEventListener('click', (event) => {
    if (event.target.closest('[data-bank-reset]')) {
      resetFilters();
      return;
    }
    const card = event.target.closest('.q-card');
    if (!card) return;
    const question = state.questionById.get(card.dataset.qid);
    if (!question) return;
    const scrollY = window.scrollY;

    const choice = event.target.closest('[data-choice]');
    if (choice) {
      if (selected.has(question.id) || revealed.has(question.id)) return;
      const choiceIndex = Number(choice.dataset.choice);
      if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex >= question.options.length) return;
      selected.set(question.id, choiceIndex);
      const isCorrect = choiceIndex === question.answer;
      ctx.updateQuestionStat(question.id, isCorrect);
      renderList();
      window.scrollTo({ top: scrollY, behavior: 'instant' });
      return;
    }

    const action = event.target.closest('[data-q-action]');
    if (action) {
      const name = action.dataset.qAction;
      if (name === 'reveal') {
        revealed.add(question.id);
        renderList();
        window.scrollTo({ top: scrollY, behavior: 'instant' });
      } else if (name === 'retry') {
        selected.delete(question.id);
        revealed.delete(question.id);
        renderList();
        window.scrollTo({ top: scrollY, behavior: 'instant' });
      }
    }
  });

  paginationEl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-page-nav]');
    if (!button || button.disabled) return;
    const nextPage = Number(button.dataset.pageNav);
    if (!Number.isFinite(nextPage)) return;
    page = nextPage;
    renderList();
    scrollToResults();
  });

  rebuildLessonOptions();
  renderList();
}
