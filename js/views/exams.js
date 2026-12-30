import {
  esc,
  icon,
  clamp,
  pagesLabel,
  countExamQuestions,
  LESSON_EXAM_QUESTIONS,
  CHAPTER_EXAM_QUESTIONS,
} from '../core.js';

function lessonsCountLabel(count) {
  if (count === 1) return 'درس واحد';
  if (count === 2) return 'درسان';
  if (count >= 3 && count <= 10) return `${count} دروس`;
  return `${count} درسًا`;
}

function chaptersCountLabel(count) {
  if (count === 1) return 'فصل واحد';
  if (count === 2) return 'فصلان';
  if (count >= 3 && count <= 10) return `${count} فصول`;
  return `${count} فصلًا`;
}

function chapterLabel(chapter) {
  return chapter.subtitle || `الفصل ${chapter.id}`;
}

export function renderBuilder(ctx, { query }) {
  const { state } = ctx;

  const selectedLessons = new Set();
  const selectedChapters = new Set();
  let scope = 'chapters';

  const lessonsParam = query?.get('lesson');
  const chaptersParam = query?.get('chapter') ?? query?.get('chapters');
  const legacyMode = query?.get('mode');

  if (lessonsParam) {
    scope = 'lessons';
    for (const key of lessonsParam.split(',')) {
      if (state.lessonByKey.has(key)) selectedLessons.add(key);
    }
  } else if (chaptersParam) {
    scope = 'chapters';
    for (const raw of chaptersParam.split(',')) {
      const chapter = state.chapterById.get(Number(raw));
      if (chapter) selectedChapters.add(chapter.id);
    }
  } else if (query?.get('all') === '1') {
    scope = 'chapters';
    for (const chapter of state.chapters) selectedChapters.add(chapter.id);
  } else if (legacyMode === 'total') {
    scope = 'lessons';
  } else if (legacyMode === 'perChapter') {
    scope = 'chapters';
  }

  let timerEnabled = false;
  let timerTouched = false;
  let starting = false;

  const totalCount = state.lessons.length;
  const activeExam = state.activeExam;

  const chapterQuestionCount = new Map();
  for (const chapter of state.chapters) {
    let count = 0;
    for (const lesson of chapter.lessons) count += state.questionsByLesson.get(lesson.key)?.length ?? 0;
    chapterQuestionCount.set(chapter.id, count);
  }

  const chapterCardsHtml = state.chapters
    .map((chapter) => {
      const isSelected = selectedChapters.has(chapter.id);
      return `
        <label class="pick-lesson ${isSelected ? 'is-selected' : ''}" data-chapter-pick="${chapter.id}" style="--ch:${esc(chapter.color)}">
          <input type="checkbox" class="lesson-check" data-chapter-only="${chapter.id}" ${isSelected ? 'checked' : ''}>
          <span class="pick-lesson-body">
            <span class="pick-lesson-top">
              <span class="pick-lesson-code">${esc(chapterLabel(chapter))}</span>
              <span class="pick-lesson-title">${esc(chapter.title)}</span>
            </span>
            <span class="pick-lesson-meta">${chapter.lessons.length} دروس · ${chapterQuestionCount.get(chapter.id) ?? 0} سؤالًا في البنك</span>
            <span class="pick-lesson-meta">${CHAPTER_EXAM_QUESTIONS} سؤالًا من هذا الفصل في الاختبار</span>
          </span>
        </label>`;
    })
    .join('');

  const chaptersHtml = state.chapters
    .map(
      (chapter) => `
        <section class="pick-chapter" style="--ch:${esc(chapter.color)};--ch2:${esc(chapter.color2)}">
          <header class="pick-chapter-head">
            <label class="chapter-check-label">
              <input type="checkbox" class="chapter-check" data-chapter-check="${chapter.id}" aria-label="تحديد جميع دروس ${esc(chapterLabel(chapter))}">
              <span class="chapter-check-dot"></span>
              <span class="chapter-check-title">${esc(chapterLabel(chapter))} · ${esc(chapter.title)}</span>
            </label>
            <span class="chapter-check-count" id="chCount-${chapter.id}">0 من ${chapter.lessons.length}</span>
          </header>
          <div class="pick-lessons-grid">
            ${chapter.lessons
              .map((lesson) => {
                const isSelected = selectedLessons.has(lesson.key);
                return `
                  <label class="pick-lesson ${isSelected ? 'is-selected' : ''}" data-lesson-label="${esc(lesson.key)}">
                    <input type="checkbox" class="lesson-check" data-lesson-check="${esc(lesson.key)}" value="${esc(lesson.key)}" ${isSelected ? 'checked' : ''}>
                    <span class="pick-lesson-body">
                      <span class="pick-lesson-top">
                        <span class="pick-lesson-code">${esc(lesson.id)}</span>
                        <span class="pick-lesson-title">${esc(lesson.title)}</span>
                      </span>
                      <span class="pick-lesson-meta">${pagesLabel(lesson.pages)} · ${lesson.videos.length} فيديو · ${state.questionsByLesson.get(lesson.key)?.length ?? 0} سؤالًا</span>
                    </span>
                  </label>`;
              })
              .join('')}
          </div>
        </section>`,
    )
    .join('');

  ctx.viewEl.innerHTML = `
    <div class="container page-pad builder-page">
      <header class="page-head">
        <div>
          <span class="eyebrow">${icon('exam', 15)} اختبار على مقاسك</span>
          <h1>منشئ الاختبارات</h1>
          <p class="page-lede">
            أولًا اختر ماذا تريد أن تختبر: فصلًا كاملًا أو أكثر (${CHAPTER_EXAM_QUESTIONS} سؤالًا لكل فصل)،
            أو دروسًا محددة (${LESSON_EXAM_QUESTIONS} سؤالًا دائمًا مهما كان عدد الدروس).
          </p>
        </div>
        <div class="page-head-stats">
          <span class="stat-chip">${icon('layers', 16)} ${totalCount} درسًا متاحًا</span>
          <span class="stat-chip">${icon('bank', 16)} ${state.questions.length} سؤالًا</span>
          <span class="stat-chip">${icon('clock', 16)} مؤقت اختياري</span>
        </div>
      </header>

      ${
        activeExam
          ? `<div class="inline-alert">
              <span class="inline-alert-icon">${icon('exam', 20)}</span>
              <div><strong>لديك اختبار جارٍ:</strong> ${esc(activeExam.title)} — أجبت عن ${activeExam.answers.filter((value) => value !== null).length} من ${activeExam.questionIds.length} سؤالًا.</div>
              <a class="btn btn-secondary btn-sm" href="#/exam">${icon('play', 15)} متابعة الاختبار الحالي</a>
            </div>`
          : ''
      }

      <div class="builder-layout">
        <div class="builder-main">
          <section class="card builder-card">
            <div class="builder-card-head">
              <div class="step-badge">1</div>
              <div class="builder-card-title">
                <h2>ماذا تريد أن تختبر؟</h2>
                <p>اختر نوع الاختبار أولًا، ثم حدّد الفصول أو الدروس في الخطوة الثانية.</p>
              </div>
            </div>

            <div class="mode-options" id="modeOptions">
              <label class="mode-card ${scope === 'chapters' ? 'is-active' : ''}" id="modeCardChapters">
                <input type="radio" name="examScope" value="chapters" ${scope === 'chapters' ? 'checked' : ''}>
                <span class="mode-body">
                  <span class="mode-icon">${icon('book', 22)}</span>
                  <span class="mode-text">
                    <strong>فصل كامل</strong>
                    <small>الاختبار يشمل كل دروس الفصل المختار. ${CHAPTER_EXAM_QUESTIONS} سؤالًا لكل فصل: فصل واحد = ${CHAPTER_EXAM_QUESTIONS} سؤالًا، الفصول الخمسة = ${CHAPTER_EXAM_QUESTIONS * 5} سؤالًا.</small>
                  </span>
                </span>
              </label>

              <label class="mode-card ${scope === 'lessons' ? 'is-active' : ''}" id="modeCardLessons">
                <input type="radio" name="examScope" value="lessons" ${scope === 'lessons' ? 'checked' : ''}>
                <span class="mode-body">
                  <span class="mode-icon">${icon('layers', 22)}</span>
                  <span class="mode-text">
                    <strong>دروس محددة</strong>
                    <small>اختر أي دروس تريد. الاختبار دائمًا ${LESSON_EXAM_QUESTIONS} سؤالًا فقط، موزعة بالتساوي على الدروس المختارة. مثال: درس واحد أو 5 دروس = ${LESSON_EXAM_QUESTIONS} سؤالًا.</small>
                  </span>
                </span>
              </label>
            </div>
            <p class="mode-hint" id="modeHint"></p>
          </section>

          <section class="card builder-card">
            <div class="builder-card-head">
              <div class="step-badge">2</div>
              <div class="builder-card-title">
                <h2 id="pickerTitle">اختر الفصول</h2>
                <p id="pickerSub">اضغط على الفصل ليُختبر كاملًا بكل دروسه.</p>
              </div>
              <div class="builder-select-actions">
                <button type="button" class="btn btn-ghost btn-sm" id="selectAllBtn">${icon('checkCircle', 16)} تحديد الكل</button>
                <button type="button" class="btn btn-ghost btn-sm" id="clearAllBtn">${icon('x', 16)} مسح التحديد</button>
              </div>
            </div>
            <div class="selected-count-bar">
              <span class="selected-count-text" id="selectedCount"></span>
              <span class="selected-count-hint" id="selectedHint">اضغط على خانة الفصل لتحديد كل دروسه</span>
            </div>
            <div id="chapterPicker" class="pick-lessons-grid pick-chapters-grid">${chapterCardsHtml}</div>
            <div id="lessonPicker" hidden>${chaptersHtml}</div>
          </section>

          <section class="card builder-card">
            <div class="builder-card-head">
              <div class="step-badge">3</div>
              <div class="builder-card-title">
                <h2>المؤقت (اختياري)</h2>
                <p>إن رغبت، حدّد مدة للاختبار.</p>
              </div>
            </div>

            <div class="timer-panel">
              <label class="timer-toggle" for="timerEnabled">
                <input type="checkbox" id="timerEnabled">
                <span class="timer-icon">${icon('clock', 21)}</span>
                <span class="timer-text">
                  <strong>تشغيل المؤقت</strong>
                  <small>اختياري — عند انتهاء الوقت يُسلّم الاختبار تلقائيًا.</small>
                </span>
              </label>
              <div class="timer-input-wrap" id="timerInputWrap" hidden>
                <label for="timerMinutes">مدة الاختبار</label>
                <div class="timer-input-row">
                  <input type="number" id="timerMinutes" class="form-input" min="5" max="600" step="1" value="30" inputmode="numeric">
                  <span>دقيقة</span>
                </div>
                <small>من 5 إلى 600 دقيقة.</small>
              </div>
            </div>
          </section>
        </div>

        <aside class="builder-summary" aria-label="ملخص الاختبار">
          <div class="card summary-card">
            <div class="summary-head">
              <span class="summary-icon">${icon('exam', 22)}</span>
              <h2>ملخص الاختبار</h2>
            </div>
            <div class="summary-total">
              <strong id="summaryTotal">0</strong>
              <span>إجمالي الأسئلة</span>
            </div>
            <dl class="summary-facts">
              <div><dt>نوع الاختبار</dt><dd id="summaryMode">فصل كامل</dd></div>
              <div><dt>المختار</dt><dd id="summarySelected">0</dd></div>
              <div><dt>المؤقت</dt><dd id="summaryTimer">بدون مؤقت</dd></div>
            </dl>
            <div class="summary-distribution" id="summaryDistribution"></div>
            <button type="button" class="btn btn-primary btn-lg summary-start" id="startExamBtn" disabled>
              ${icon('play', 18)} ابدأ الاختبار
            </button>
            <p class="summary-hint" id="startHint"></p>
            <p class="summary-note">${icon('shuffle', 14)} تُخلط الأسئلة عشوائيًا، ولكل سؤال أربعة خيارات.</p>
          </div>
        </aside>
      </div>
    </div>`;

  const chapterPickerEl = ctx.viewEl.querySelector('#chapterPicker');
  const pickerEl = ctx.viewEl.querySelector('#lessonPicker');
  const pickerTitleEl = ctx.viewEl.querySelector('#pickerTitle');
  const pickerSubEl = ctx.viewEl.querySelector('#pickerSub');
  const selectedCountEl = ctx.viewEl.querySelector('#selectedCount');
  const selectedHintEl = ctx.viewEl.querySelector('#selectedHint');
  const modeHintEl = ctx.viewEl.querySelector('#modeHint');
  const modeCardChapters = ctx.viewEl.querySelector('#modeCardChapters');
  const modeCardLessons = ctx.viewEl.querySelector('#modeCardLessons');
  const timerEnabledEl = ctx.viewEl.querySelector('#timerEnabled');
  const timerInputWrap = ctx.viewEl.querySelector('#timerInputWrap');
  const timerMinutesEl = ctx.viewEl.querySelector('#timerMinutes');
  const summaryTotalEl = ctx.viewEl.querySelector('#summaryTotal');
  const summarySelectedEl = ctx.viewEl.querySelector('#summarySelected');
  const summaryModeEl = ctx.viewEl.querySelector('#summaryMode');
  const summaryTimerEl = ctx.viewEl.querySelector('#summaryTimer');
  const summaryDistributionEl = ctx.viewEl.querySelector('#summaryDistribution');
  const startBtn = ctx.viewEl.querySelector('#startExamBtn');
  const startHint = ctx.viewEl.querySelector('#startHint');

  function chapterLessonKeys(chapter) {
    return chapter.lessons.map((lesson) => lesson.key);
  }

  function selectedLessonKeys() {
    if (scope === 'chapters') {
      const keys = [];
      for (const chapter of state.chapters) {
        if (selectedChapters.has(chapter.id)) keys.push(...chapterLessonKeys(chapter));
      }
      return keys;
    }
    return [...selectedLessons];
  }

  function selectedInChapter(chapter) {
    return chapter.lessons.filter((lesson) => selectedLessons.has(lesson.key)).length;
  }

  function examMode() {
    return scope === 'chapters' ? 'perChapter' : 'total';
  }

  function examQuestionCount() {
    return countExamQuestions({
      lessonCount: selectedLessonKeys().length,
      chapterCount: selectedChapters.size,
      mode: examMode(),
    });
  }

  function suggestedMinutes() {
    return clamp(Math.round(examQuestionCount() || LESSON_EXAM_QUESTIONS), 5, 600);
  }

  function syncUI() {
    const inChapters = scope === 'chapters';
    chapterPickerEl.hidden = !inChapters;
    pickerEl.hidden = inChapters;
    pickerTitleEl.textContent = inChapters ? 'اختر الفصول' : 'اختر الدروس';
    pickerSubEl.textContent = inChapters
      ? 'اضغط على الفصل ليُختبر كاملًا بكل دروسه.'
      : 'يمكنك اختيار أي مجموعة من الدروس بحرية تامة، والاختبار يبقى 20 سؤالًا.';
    selectedHintEl.textContent = inChapters
      ? 'لكل فصل مختار 15 سؤالًا من كل دروسه.'
      : 'اضغط على خانة الفصل لتحديد كل دروسه';

    for (const chapter of state.chapters) {
      const isChapterPicked = selectedChapters.has(chapter.id);
      const chapterInput = chapterPickerEl.querySelector(`[data-chapter-only="${chapter.id}"]`);
      if (chapterInput) chapterInput.checked = isChapterPicked;
      const chapterCard = chapterPickerEl.querySelector(`[data-chapter-pick="${chapter.id}"]`);
      if (chapterCard) chapterCard.classList.toggle('is-selected', isChapterPicked);

      const count = selectedInChapter(chapter);
      const chapterCheck = pickerEl.querySelector(`[data-chapter-check="${chapter.id}"]`);
      if (chapterCheck) {
        chapterCheck.checked = count > 0 && count === chapter.lessons.length;
        chapterCheck.indeterminate = count > 0 && count < chapter.lessons.length;
      }
      const countEl = ctx.viewEl.querySelector(`#chCount-${chapter.id}`);
      if (countEl) countEl.textContent = `${count} من ${chapter.lessons.length}`;

      for (const lesson of chapter.lessons) {
        const isSelected = selectedLessons.has(lesson.key);
        const input = pickerEl.querySelector(`[data-lesson-check="${CSS.escape(lesson.key)}"]`);
        if (input) input.checked = isSelected;
        const label = pickerEl.querySelector(`[data-lesson-label="${CSS.escape(lesson.key)}"]`);
        if (label) label.classList.toggle('is-selected', isSelected);
      }
    }

    if (inChapters) {
      selectedCountEl.textContent =
        selectedChapters.size === 0
          ? 'لم تختر أي فصل بعد'
          : `تم اختيار ${chaptersCountLabel(selectedChapters.size)} · ${lessonsCountLabel(selectedLessonKeys().length)}`;
    } else {
      selectedCountEl.textContent =
        selectedLessons.size === 0 ? 'لم تختر أي درس بعد' : `تم اختيار ${lessonsCountLabel(selectedLessons.size)}`;
    }

    modeCardChapters.classList.toggle('is-active', inChapters);
    modeCardLessons.classList.toggle('is-active', !inChapters);
    modeHintEl.textContent = inChapters
      ? `كل فصل مختار يعطيك ${CHAPTER_EXAM_QUESTIONS} سؤالًا من جميع دروسه: ${CHAPTER_EXAM_QUESTIONS} × عدد الفصول.`
      : `الاختبار دائمًا ${LESSON_EXAM_QUESTIONS} سؤالًا، مهما اخترت من الدروس.`;

    if (timerEnabled && !timerTouched) {
      timerMinutesEl.value = String(suggestedMinutes());
    }

    const total = examQuestionCount();
    summaryTotalEl.textContent = String(total);
    summaryModeEl.textContent = inChapters ? `فصل كامل · ${CHAPTER_EXAM_QUESTIONS} لكل فصل` : `${LESSON_EXAM_QUESTIONS} سؤالًا إجماليًا`;
    summarySelectedEl.textContent = inChapters
      ? selectedChapters.size === 0
        ? '0'
        : chaptersCountLabel(selectedChapters.size)
      : selectedLessons.size === 0
        ? '0'
        : lessonsCountLabel(selectedLessons.size);

    const timerValue = timerEnabled ? Number.parseInt(timerMinutesEl.value, 10) : NaN;
    summaryTimerEl.textContent = timerEnabled
      ? Number.isFinite(timerValue) && timerValue >= 5 && timerValue <= 600
        ? `${timerValue} دقيقة`
        : 'أدخل مدة صحيحة'
      : 'بدون مؤقت';

    if (!selectedLessonKeys().length) {
      summaryDistributionEl.innerHTML = `<p class="distribution-empty">${icon('info', 15)} ${
        inChapters ? 'اختر فصلًا واحدًا على الأقل لعرض تفاصيل الأسئلة.' : 'اختر درسًا واحدًا على الأقل لعرض تفاصيل الأسئلة.'
      }</p>`;
      startBtn.disabled = true;
      startHint.textContent = inChapters ? 'حدّد الفصول أولًا لبدء الاختبار.' : 'حدّد الدروس أولًا لبدء الاختبار.';
      return;
    }

    startBtn.disabled = false;
    startHint.textContent = timerEnabled
      ? 'سيبدأ العدّ التنازلي فور الضغط على «ابدأ الاختبار».'
      : 'يمكنك التنقل بين الأسئلة بحرية وتغيير إجاباتك قبل التسليم.';

    if (inChapters) {
      const rows = state.chapters
        .filter((chapter) => selectedChapters.has(chapter.id))
        .map(
          (chapter) =>
            `<div class="distribution-row"><span class="dot" style="background:${esc(chapter.color)}"></span><span>${esc(chapterLabel(chapter))}</span><strong>${CHAPTER_EXAM_QUESTIONS} سؤالًا</strong></div>`,
        )
        .join('');
      summaryDistributionEl.innerHTML = `
        <div class="distribution-title">توزيع الأسئلة</div>
        ${rows}
        <div class="distribution-row distribution-total"><span>المجموع</span><strong>${total} سؤالًا</strong></div>`;
    } else {
      const lessonCount = selectedLessons.size;
      const extra =
        lessonCount > LESSON_EXAM_QUESTIONS
          ? `<li>عدد الدروس المختارة أكبر من ${LESSON_EXAM_QUESTIONS}؛ سيتم اختيار ${LESSON_EXAM_QUESTIONS} درسًا عشوائيًا بواقع سؤال واحد لكل درس.</li>`
          : `<li>لكل درس مختار سؤال واحد على الأقل، ثم تُوزّع بقية الأسئلة بالتساوي.</li>`;
      summaryDistributionEl.innerHTML = `
        <div class="distribution-title">توزيع الأسئلة</div>
        <ul class="distribution-notes">
          <li>الإجمالي ثابت: ${LESSON_EXAM_QUESTIONS} سؤالًا.</li>
          <li>موزعة على ${lessonsCountLabel(lessonCount)}.</li>
          ${extra}
        </ul>`;
    }
  }

  /* ----------------------------- events ----------------------------- */

  chapterPickerEl.addEventListener('change', (event) => {
    const input = event.target.closest('[data-chapter-only]');
    if (!input) return;
    const id = Number(input.dataset.chapterOnly);
    if (input.checked) selectedChapters.add(id);
    else selectedChapters.delete(id);
    syncUI();
  });

  pickerEl.addEventListener('change', (event) => {
    const lessonCheck = event.target.closest('[data-lesson-check]');
    if (lessonCheck) {
      const key = lessonCheck.dataset.lessonCheck;
      if (lessonCheck.checked) selectedLessons.add(key);
      else selectedLessons.delete(key);
      syncUI();
      return;
    }
    const chapterCheck = event.target.closest('[data-chapter-check]');
    if (chapterCheck) {
      const chapter = state.chapterById.get(Number(chapterCheck.dataset.chapterCheck));
      if (!chapter) return;
      for (const lesson of chapter.lessons) {
        if (chapterCheck.checked) selectedLessons.add(lesson.key);
        else selectedLessons.delete(lesson.key);
      }
      syncUI();
    }
  });

  ctx.viewEl.querySelector('#selectAllBtn').addEventListener('click', () => {
    if (scope === 'chapters') {
      for (const chapter of state.chapters) selectedChapters.add(chapter.id);
    } else {
      for (const lesson of state.lessons) selectedLessons.add(lesson.key);
    }
    syncUI();
  });

  ctx.viewEl.querySelector('#clearAllBtn').addEventListener('click', () => {
    if (scope === 'chapters') selectedChapters.clear();
    else selectedLessons.clear();
    syncUI();
  });

  ctx.viewEl.querySelector('#modeOptions').addEventListener('change', (event) => {
    const radio = event.target.closest('input[name="examScope"]');
    if (!radio) return;
    scope = radio.value === 'lessons' ? 'lessons' : 'chapters';
    syncUI();
  });

  timerEnabledEl.addEventListener('change', () => {
    timerEnabled = timerEnabledEl.checked;
    timerInputWrap.hidden = !timerEnabled;
    if (timerEnabled) {
      timerMinutesEl.value = String(suggestedMinutes());
      timerTouched = false;
    }
    syncUI();
  });

  timerMinutesEl.addEventListener('input', () => {
    timerTouched = true;
    syncUI();
  });

  startBtn.addEventListener('click', async () => {
    if (starting) return;
    const lessonKeys = selectedLessonKeys();
    if (!lessonKeys.length) {
      ctx.toast(scope === 'chapters' ? 'اختر فصلًا واحدًا على الأقل أولًا.' : 'اختر درسًا واحدًا على الأقل أولًا.', 'warn');
      return;
    }
    let timedMinutes = null;
    if (timerEnabled) {
      const minutes = Number.parseInt(timerMinutesEl.value, 10);
      if (!Number.isFinite(minutes) || minutes < 5 || minutes > 600) {
        ctx.toast('أدخل مدة مؤقت صحيحة بين 5 و600 دقيقة.', 'warn');
        timerMinutesEl.focus();
        return;
      }
      timedMinutes = minutes;
    }
    starting = true;
    try {
      await ctx.startExam({
        lessonKeys,
        mode: examMode(),
        timedMinutes,
      });
    } finally {
      starting = false;
    }
  });

  syncUI();
}
