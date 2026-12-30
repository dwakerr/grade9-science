import {
  esc,
  icon,
  STORAGE,
  BOOK_PAGES,
  formatDate,
  formatDurationText,
  percentColor,
  saveStored,
  removeStored,
  pagesLabel,
  bestLessonScores,
} from '../core.js';

function lessonsLabel(count) {
  if (count === 1) return 'درس واحد';
  if (count === 2) return 'درسان';
  if (count >= 3 && count <= 10) return `${count} دروس`;
  return `${count} درسًا`;
}

function historyCountLabel(count) {
  if (count === 1) return 'آخر اختبار';
  if (count === 2) return 'آخر اختبارين';
  if (count >= 3 && count <= 10) return `آخر ${count} اختبارات`;
  return `آخر ${count} اختبارًا`;
}

export function renderProgress(ctx) {
  const { state } = ctx;
  const progress = state.progress;
  const totalVideos = state.videoIndex.size;
  const watchedCount = Object.keys(progress.watchedVideos).length;
  const watchedPct = totalVideos ? Math.round((watchedCount / totalVideos) * 100) : 0;
  const bookPage = progress.bookPage || 1;
  const bookPct = Math.round((bookPage / BOOK_PAGES) * 100);

  const statValues = Object.values(progress.questionStats);
  const attemptsTotal = statValues.reduce((sum, item) => sum + item.attempts, 0);
  const correctTotal = statValues.reduce((sum, item) => sum + item.correct, 0);
  const practicedQuestions = Object.keys(progress.questionStats).length;
  const accuracy = attemptsTotal ? Math.round((correctTotal / attemptsTotal) * 100) : 0;
  const practicedPct = state.questions.length ? Math.round((practicedQuestions / state.questions.length) * 100) : 0;

  const history = state.history;
  const examCount = history.length;
  const averagePercent = examCount ? Math.round(history.reduce((sum, item) => sum + item.percent, 0) / examCount) : 0;
  const bestPercent = examCount ? Math.max(...history.map((item) => item.percent)) : 0;
  const bestMap = bestLessonScores(history);
  const testedLessonCount = state.lessons.filter((lesson) => bestMap.has(lesson.key)).length;

  const chaptersHtml = state.chapters
    .map((chapter) => {
      const videosTotal = chapter.lessons.reduce((sum, lesson) => sum + lesson.videos.length, 0);
      const videosWatched = chapter.lessons.reduce(
        (sum, lesson) =>
          sum + lesson.videos.filter((video) => ctx.isWatched(ctx.videoKey(lesson.key, video))).length,
        0,
      );
      const chapterWatchedPct = videosTotal ? Math.round((videosWatched / videosTotal) * 100) : 0;
      const testedInChapter = chapter.lessons.filter((lesson) => bestMap.has(lesson.key)).length;

      const rowsHtml = chapter.lessons
        .map((lesson) => {
          const lessonQuestions = state.questionsByLesson.get(lesson.key) ?? [];
          let attempts = 0;
          let correct = 0;
          for (const question of lessonQuestions) {
            const stat = progress.questionStats[question.id];
            if (stat) {
              attempts += stat.attempts;
              correct += stat.correct;
            }
          }
          const lessonAccuracy = attempts ? Math.round((correct / attempts) * 100) : 0;
          const watched = lesson.videos.filter((video) => ctx.isWatched(ctx.videoKey(lesson.key, video))).length;
          const best = bestMap.get(lesson.key);

          return `
            <div class="p-lesson">
              <div class="p-lesson-title">
                <span class="lesson-code" style="--ch:${esc(chapter.color)}">${esc(lesson.id)}</span>
                <div>
                  <strong>${esc(lesson.title)}</strong>
                  <small>${pagesLabel(lesson.pages)}</small>
                </div>
              </div>
              <div class="p-lesson-metrics">
                <span class="metric-chip ${watched === lesson.videos.length && lesson.videos.length ? 'metric-done' : ''}">${icon('video', 14)} ${watched}/${lesson.videos.length} فيديو</span>
                <span class="metric-chip ${attempts ? 'metric-done' : ''}">${icon('bank', 14)} ${attempts ? `${attempts} محاولة · ${lessonAccuracy}%` : 'لم يتدرب بعد'}</span>
                <span class="metric-chip ${best ? 'metric-score' : ''}">${icon('star', 14)} ${best ? `أفضل اختبار ${best.percent}%` : 'لم يُختبر'}</span>
              </div>
              <div class="p-lesson-actions">
                <a class="btn btn-ghost btn-sm" href="#/chapter/${chapter.id}?lesson=${encodeURIComponent(lesson.key)}" title="عرض فيديوهات الدرس">${icon('play', 14)} <span class="hide-sm">الفيديوهات</span></a>
                <button type="button" class="btn btn-soft btn-sm" data-quick-exam="${esc(lesson.key)}">${icon('exam', 15)} اختبار</button>
              </div>
            </div>`;
        })
        .join('');

      return `
        <section class="card p-chapter" style="--ch:${esc(chapter.color)}">
          <header class="p-chapter-head">
            <div class="p-chapter-title">
              <span class="chapter-dot"></span>
              <div>
                <span class="p-chapter-kicker">${esc(chapter.subtitle || `الفصل ${chapter.id}`)}</span>
                <h3>${esc(chapter.title)}</h3>
              </div>
            </div>
            <div class="p-chapter-summary">
              <span>${icon('video', 14)} ${videosWatched}/${videosTotal} فيديو</span>
              <span>${icon('exam', 14)} اختُبر ${testedInChapter} من ${chapter.lessons.length}</span>
              <div class="p-chapter-progress">
                <div class="progress"><i style="width:${chapterWatchedPct}%"></i></div>
                <span>${chapterWatchedPct}%</span>
              </div>
            </div>
          </header>
          <div class="p-lesson-list">${rowsHtml}</div>
        </section>`;
    })
    .join('');

  const historyHtml = history.length
    ? `<div class="history-list card">
        ${history
          .map(
            (item, index) => `
              <div class="history-row">
                <span class="history-index">${history.length - index}</span>
                <div class="history-score" style="--score-color:${percentColor(item.percent)}"><strong>${item.percent}%</strong></div>
                <div class="history-info">
                  <strong>${esc(item.title)}</strong>
                  <span>
                    ${esc(formatDate(item.createdAt))} · ${item.correct} من ${item.total} · ${esc(formatDurationText(item.durationSeconds))}
                    ${item.timedOut ? ' · انتهى الوقت' : ''}
                  </span>
                </div>
                <a class="btn btn-secondary btn-sm" href="#/exam/result/${encodeURIComponent(item.id)}">${icon('eye', 16)} مراجعة</a>
              </div>`,
          )
          .join('')}
      </div>`
    : `<div class="empty-state empty-state-compact">
        <div class="empty-icon">${icon('exam', 30)}</div>
        <h3>لم تخض أي اختبار بعد</h3>
        <p>ابدأ باختبار درس واحد (20 سؤالًا) أو صمّم اختبارًا مخصصًا، وستظهر نتائجك هنا.</p>
        <div class="empty-actions">
          <a class="btn btn-primary" href="#/exams">${icon('exam', 17)} إنشاء أول اختبار</a>
          <a class="btn btn-secondary" href="#/bank">${icon('bank', 17)} تدريب في بنك الأسئلة</a>
        </div>
      </div>`;

  ctx.viewEl.innerHTML = `
    <div class="progress-page">
      <div class="container page-pad">
        <header class="page-head">
          <div>
            <span class="eyebrow">${icon('chart', 15)} لوحة المتابعة</span>
            <h1>تقدمي الدراسي</h1>
            <p class="page-lede">
              نظرة شاملة على الفيديوهات التي شاهدتها، قراءتك للكتاب، تدريبك في بنك الأسئلة،
              ونتائج اختباراتك. تُحفظ كل البيانات محليًا على هذا الجهاز.
            </p>
          </div>
          <div class="page-head-actions">
            <a class="btn btn-secondary" href="#/bank">${icon('bank', 17)} تدرّب على الأسئلة</a>
            <a class="btn btn-primary" href="#/exams">${icon('exam', 17)} اختبار جديد</a>
          </div>
        </header>

        <section class="stats-grid progress-stats" aria-label="ملخص التقدم">
          <article class="stat-card">
            <span class="stat-icon icon-teal">${icon('video', 22)}</span>
            <div class="stat-card-body">
              <strong>${watchedCount} <small>من ${totalVideos}</small></strong>
              <span>فيديوهات تمت مشاهدتها</span>
              <div class="progress"><i style="width:${watchedPct}%"></i></div>
              <small class="stat-note">${watchedPct}% من فيديوهات المنهج</small>
            </div>
          </article>

          <article class="stat-card">
            <span class="stat-icon icon-indigo">${icon('book', 22)}</span>
            <div class="stat-card-body">
              <strong>صفحة ${bookPage} <small>من ${BOOK_PAGES}</small></strong>
              <span>آخر صفحة في الكتاب</span>
              <div class="progress"><i style="width:${bookPct}%;background:var(--indigo)"></i></div>
              <small class="stat-note"><a href="#/book">${icon('arrowLeft', 13)} متابعة قراءة الكتاب</a></small>
            </div>
          </article>

          <article class="stat-card">
            <span class="stat-icon icon-amber">${icon('bank', 22)}</span>
            <div class="stat-card-body">
              <strong>${practicedQuestions} <small>من ${state.questions.length}</small></strong>
              <span>أسئلة تدربت عليها في البنك</span>
              <div class="progress"><i style="width:${practicedPct}%;background:var(--amber)"></i></div>
              <small class="stat-note">${attemptsTotal ? `${attemptsTotal} محاولة · دقة ${accuracy}%` : 'لم تبدأ التدريب بعد'}</small>
            </div>
          </article>

          <article class="stat-card">
            <span class="stat-icon icon-rose">${icon('exam', 22)}</span>
            <div class="stat-card-body">
              <strong>${examCount} <small>${examCount === 1 ? 'اختبار' : 'اختبارات'}</small></strong>
              <span>اختبارات مكتملة</span>
              <div class="progress"><i style="width:${examCount ? averagePercent : 0}%;background:var(--rose)"></i></div>
              <small class="stat-note">${examCount ? `المتوسط ${averagePercent}% · الأفضل ${bestPercent}%` : 'لم تخض اختبارًا بعد'}</small>
            </div>
          </article>
        </section>

        ${
          examCount || watchedCount || attemptsTotal
            ? `<div class="progress-overall-line">
                <span>${icon('target', 16)} دروس تم اختبارها: <strong>${testedLessonCount}</strong> من ${state.lessons.length}</span>
                <span>${icon('checkCircle', 16)} تقدم الفيديوهات: <strong>${watchedPct}%</strong></span>
                <span>${icon('bank', 16)} دقة بنك الأسئلة: <strong>${attemptsTotal ? `${accuracy}%` : '—'}</strong></span>
              </div>`
            : ''
        }

        <section class="section">
          <div class="section-head section-head-tight">
            <div>
              <span class="eyebrow">${icon('layers', 15)} تفصيل حسب الفصول</span>
              <h2>تقدمك في كل درس</h2>
              <p class="section-sub">يمكنك بدء اختبار سريع لأي درس مباشرة من هنا.</p>
            </div>
          </div>
          <div class="p-chapters">${chaptersHtml}</div>
        </section>

        <section class="section">
          <div class="section-head section-head-tight">
            <div>
              <span class="eyebrow">${icon('clock', 15)} سجل النتائج</span>
              <h2>سجل الاختبارات</h2>
              <p class="section-sub">${historyCountLabel(Math.min(history.length, 30))} — يمكنك مراجعة أي اختبار بالكامل من جديد.</p>
            </div>
          </div>
          ${historyHtml}
        </section>

        <section class="section">
          <div class="card data-card">
            <div class="data-card-text">
              <span class="stat-icon icon-slate">${icon('info', 22)}</span>
              <div>
                <h3>إدارة البيانات المحلية</h3>
                <p>تقدمك محفوظ في متصفح هذا الجهاز فقط ولا يُرسل إلى أي خادم. يمكنك مسحه في أي وقت.</p>
              </div>
            </div>
            <div class="data-card-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-progress-action="clear-history" ${history.length ? '' : 'disabled'}>${icon('trash', 16)} مسح سجل الاختبارات</button>
              <button type="button" class="btn btn-danger-outline btn-sm" data-progress-action="reset-all">${icon('refresh', 16)} إعادة تعيين كل التقدم</button>
            </div>
          </div>
        </section>
      </div>
    </div>`;

  const rootEl = ctx.viewEl.querySelector('.progress-page');

  rootEl.addEventListener('click', async (event) => {
    const quick = event.target.closest('[data-quick-exam]');
    if (quick) {
      ctx.startExam({ lessonKeys: [quick.dataset.quickExam], mode: 'total', timedMinutes: null });
      return;
    }

    const action = event.target.closest('[data-progress-action]');
    if (!action) return;
    const name = action.dataset.progressAction;

    if (name === 'clear-history') {
      if (!state.history.length) return;
      const confirmed = await ctx.confirm({
        title: 'مسح سجل الاختبارات؟',
        message: `<p>سيتم حذف <strong>${state.history.length}</strong> نتيجة اختبار من السجل نهائيًا، ولن تتمكن من مراجعة أسئلتها مرة أخرى.</p><p>لن تتأثر الفيديوهات المشاهدة ولا التدريب في بنك الأسئلة.</p>`,
        confirmText: 'مسح السجل',
        cancelText: 'إلغاء',
        danger: true,
      });
      if (!confirmed) return;
      state.history.length = 0;
      saveStored(STORAGE.history, []);
      ctx.toast('تم مسح سجل الاختبارات.', 'success');
      ctx.refreshView();
      return;
    }

    if (name === 'reset-all') {
      const hasActive = Boolean(state.activeExam);
      const confirmed = await ctx.confirm({
        title: 'إعادة تعيين كل التقدم؟',
        message: `<p>سيتم حذف جميع بيانات التقدم: الفيديوهات المشاهدة (${watchedCount})، ومحاولات بنك الأسئلة (${attemptsTotal})، وسجل الاختبارات (${examCount})، والرجوع بالكتاب إلى الصفحة الأولى.</p>${hasActive ? '<p><strong>تنبيه:</strong> يوجد اختبار جارٍ وسيتم إلغاؤه أيضًا.</p>' : ''}<p>لا يمكن التراجع عن هذا الإجراء.</p>`,
        confirmText: 'نعم، أعد التعيين',
        cancelText: 'إلغاء',
        danger: true,
      });
      if (!confirmed) return;
      state.progress = { bookPage: 1, watchedVideos: {}, questionStats: {} };
      saveStored(STORAGE.progress, state.progress);
      state.history.length = 0;
      saveStored(STORAGE.history, []);
      if (hasActive) {
        state.activeExam = null;
        removeStored(STORAGE.activeExam);
        ctx.updateHeaderChrome();
      }
      ctx.toast('تمت إعادة تعيين كل التقدم.', 'success');
      ctx.refreshView();
    }
  });
}
