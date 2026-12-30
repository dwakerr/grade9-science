import {
  esc,
  icon,
  rich,
  pagesLabel,
  bestLessonScores,
  CHAPTER_EXAM_QUESTIONS,
} from '../core.js';

function chapterCardHome(chapter, ctx) {
  const videoCount = chapter.lessons.reduce((sum, lesson) => sum + lesson.videos.length, 0);
  const questionCount = chapter.lessons.reduce((sum, lesson) => sum + (ctx.state.questionsByLesson.get(lesson.key)?.length ?? 0), 0);
  return `
    <article class="chapter-card chapter-card-static" style="--ch:${esc(chapter.color)};--ch2:${esc(chapter.color2)}">
      <span class="chapter-card-band" aria-hidden="true"></span>
      <div class="chapter-card-top">
        <span class="chapter-num">${esc(chapter.subtitle || `الفصل ${chapter.id}`)}</span>
        <span class="chapter-pages">صفحات ${chapter.range[0]}–${chapter.range[1]}</span>
      </div>
      <h3>${esc(chapter.title)}</h3>
      <p>${esc(chapter.description)}</p>
      <div class="chapter-chips">
        <span>${icon('book', 15)} ${chapter.lessons.length} دروس</span>
        <span>${icon('video', 15)} ${videoCount} فيديو</span>
        <span>${icon('bank', 15)} ${questionCount} سؤالًا</span>
      </div>
      <div class="directory-lessons">
        ${chapter.lessons
          .map(
            (lesson) => `
              <a class="dir-lesson" href="#/chapter/${chapter.id}?lesson=${encodeURIComponent(lesson.key)}">
                <span class="dir-lesson-num">${lesson.order}</span>
                <span class="dir-lesson-title">${esc(lesson.title)}</span>
                <span class="dir-lesson-meta">${lesson.videos.length} ${lesson.videos.length === 1 ? 'فيديو' : 'فيديوهات'}</span>
              </a>`,
          )
          .join('')}
      </div>
      <div class="chapter-card-foot">
        <a class="btn btn-primary btn-sm" href="#/chapter/${chapter.id}">${icon('play', 15)} عرض الفيديوهات</a>
        <a class="btn btn-ghost btn-sm" href="#/book/${chapter.range[0]}">${icon('book', 15)} صفحات الفصل</a>
      </div>
    </article>`;
}

export function renderVideos(ctx) {
  const { state } = ctx;
  let query = '';
  let activeChapter = 'all';

  const totalVideos = state.videoIndex.size;
  const totalLessons = state.lessons.length;

  ctx.viewEl.innerHTML = `
    <div class="container page-pad videos-page">
      <header class="page-head">
        <div>
          <span class="eyebrow">${icon('video', 15)} مكتبة الدروس</span>
          <h1>الدروس والفيديوهات</h1>
          <p class="page-lede">
            ${totalLessons} درسًا و${totalVideos} فيديو شرح مختارًا بعناية ليبسّط كل درس خطوة بخطوة. اختر فصلًا
            لعرض فيديوهات كل درس مرقّمة «الفيديو 1، الفيديو 2، …» مع اختبار لكل درس.
          </p>
        </div>
        <div class="page-head-stats">
          <span class="stat-chip">${icon('layers', 16)} ${state.chapters.length} فصول</span>
          <span class="stat-chip">${icon('book', 16)} ${totalLessons} درسًا</span>
          <span class="stat-chip">${icon('play', 15)} ${totalVideos} فيديو</span>
        </div>
      </header>

      <div class="filter-bar">
        <label class="search-box" for="lessonSearch">
          ${icon('search', 18)}
          <input id="lessonSearch" type="search" placeholder="ابحث باسم الدرس أو المعلم أو عنوان الفيديو…" autocomplete="off">
        </label>
        <div class="chip-row" id="chapterFilter" role="group" aria-label="تصفية حسب الفصل">
          <button type="button" class="filter-chip active" data-chapter-filter="all">كل الفصول</button>
          ${state.chapters
            .map(
              (chapter) =>
                `<button type="button" class="filter-chip" data-chapter-filter="${chapter.id}" style="--chip-color:${esc(chapter.color)}"><span class="dot"></span>${esc(chapter.subtitle || `الفصل ${chapter.id}`)}</button>`,
            )
            .join('')}
        </div>
      </div>

      <div id="videosResults"></div>
    </div>`;

  const resultsEl = ctx.viewEl.querySelector('#videosResults');
  const searchInput = ctx.viewEl.querySelector('#lessonSearch');
  const filterEl = ctx.viewEl.querySelector('#chapterFilter');

  function matches(lesson, chapter) {
    const q = query.trim().toLowerCase();
    const chapterOk = activeChapter === 'all' || String(chapter.id) === String(activeChapter);
    if (!chapterOk) return false;
    if (!q) return true;
    const haystack = [
      lesson.title,
      lesson.shortTitle,
      ...(lesson.summary ?? []),
      ...(lesson.videos ?? []).map(
        (video) => `${video.title} ${video.videoTitle ?? ''} ${video.teacher} ${video.duration ?? ''}`,
      ),
    ]
      .join(' ')
      .toLowerCase();
    return q.split(/\s+/).every((part) => haystack.includes(part));
  }

  function renderResults() {
    const isFiltering = Boolean(query.trim()) || activeChapter !== 'all';

    if (!isFiltering) {
      resultsEl.innerHTML = `
        <div class="section-head section-head-tight">
          <div>
            <h2>فصول الكتاب</h2>
            <p class="section-sub">اضغط على أي درس للانتقال مباشرة إلى فيديوهاته، أو افتح الفصل كاملًا.</p>
          </div>
        </div>
        <div class="directory-grid">
          ${state.chapters.map((chapter) => chapterCardHome(chapter, ctx)).join('')}
        </div>`;
      return;
    }

    const groups = [];
    for (const chapter of state.chapters) {
      const lessons = chapter.lessons.filter((lesson) => matches(lesson, chapter));
      if (lessons.length) groups.push({ chapter, lessons });
    }
    const count = groups.reduce((sum, group) => sum + group.lessons.length, 0);

    if (!count) {
      resultsEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">${icon('search', 32)}</div>
          <h2>لا توجد دروس مطابقة</h2>
          <p>جرّب كلمة بحث أخرى أو اختر «كل الفصول» لعرض جميع الدروس.</p>
          <div class="empty-actions"><button type="button" class="btn btn-secondary" data-clear-search>${icon('refresh', 16)} مسح البحث والتصفية</button></div>
        </div>`;
      return;
    }

    resultsEl.innerHTML = `
      <div class="results-summary">
        <span>${icon('search', 16)} عدد الدروس المطابقة: <strong>${count}</strong></span>
        <button type="button" class="btn btn-ghost btn-sm" data-clear-search>${icon('x', 15)} مسح البحث والتصفية</button>
      </div>
      <div class="search-lessons">
        ${groups
          .map(
            ({ chapter, lessons }) => `
              <section class="search-group" style="--ch:${esc(chapter.color)}">
                <header class="search-group-head">
                  <span class="chapter-dot"></span>
                  <h2>${esc(chapter.subtitle || `الفصل ${chapter.id}`)} · ${esc(chapter.title)}</h2>
                  <span class="search-group-count">${lessons.length} ${lessons.length === 1 ? 'درس' : 'دروس'}</span>
                </header>
                <div class="search-lesson-list">
                  ${lessons
                    .map((lesson) => {
                      const qCount = ctx.state.questionsByLesson.get(lesson.key)?.length ?? 0;
                      const teacherNames = [...new Set((lesson.videos ?? []).map((video) => video.teacher))];
                      return `
                        <article class="search-lesson-card">
                          <div class="slc-main">
                            <div class="slc-title-row">
                              <span class="lesson-code" style="--ch:${esc(chapter.color)}">${esc(lesson.id)}</span>
                              <h3>${esc(lesson.title)}</h3>
                            </div>
                            <div class="slc-meta">
                              <span>${icon('book', 15)} ${pagesLabel(lesson.pages)}</span>
                              <span>${icon('video', 15)} ${lesson.videos.length} ${lesson.videos.length === 1 ? 'فيديو' : 'فيديوهات'}</span>
                              <span>${icon('bank', 15)} ${qCount} سؤالًا</span>
                              ${teacherNames.length ? `<span class="slc-teachers">${icon('play', 13)} ${esc(teacherNames.slice(0, 3).join('، '))}${teacherNames.length > 3 ? '…' : ''}</span>` : ''}
                            </div>
                          </div>
                          <div class="slc-actions">
                            <a class="btn btn-secondary btn-sm" href="#/chapter/${chapter.id}?lesson=${encodeURIComponent(lesson.key)}">${icon('play', 15)} الفيديوهات</a>
                            <button type="button" class="btn btn-soft btn-sm" data-quick-exam="${esc(lesson.key)}">${icon('exam', 15)} اختبار 20 سؤالًا</button>
                          </div>
                        </article>`;
                    })
                    .join('')}
                </div>
              </section>`,
          )
          .join('')}
      </div>`;
  }

  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    renderResults();
  });

  filterEl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-chapter-filter]');
    if (!button) return;
    activeChapter = button.dataset.chapterFilter;
    filterEl.querySelectorAll('.filter-chip').forEach((chip) => chip.classList.toggle('active', chip === button));
    renderResults();
  });

  function clearFilters() {
    query = '';
    activeChapter = 'all';
    searchInput.value = '';
    filterEl.querySelectorAll('.filter-chip').forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.chapterFilter === 'all');
    });
    renderResults();
  }

  resultsEl.addEventListener('click', (event) => {
    if (event.target.closest('[data-clear-search]')) {
      clearFilters();
      return;
    }
    const quick = event.target.closest('[data-quick-exam]');
    if (quick) {
      ctx.startExam({ lessonKeys: [quick.dataset.quickExam], mode: 'total', timedMinutes: null });
    }
  });

  renderResults();
}

export function renderChapter(ctx, { chapter }, route) {
  const { state } = ctx;
  const bestMap = bestLessonScores(state.history);
  const videoTotal = chapter.lessons.reduce((sum, lesson) => sum + lesson.videos.length, 0);
  const watchedTotal = chapter.lessons.reduce(
    (sum, lesson) =>
      sum + lesson.videos.filter((video) => ctx.isWatched(ctx.videoKey(lesson.key, video))).length,
    0,
  );
  const watchedPct = videoTotal ? Math.round((watchedTotal / videoTotal) * 100) : 0;
  const questionTotal = chapter.lessons.reduce(
    (sum, lesson) => sum + (state.questionsByLesson.get(lesson.key)?.length ?? 0),
    0,
  );

  const lessonsHtml = chapter.lessons
    .map((lesson) => {
      const lessonVideos = lesson.videos ?? [];
      const watched = lessonVideos.filter((video) => ctx.isWatched(ctx.videoKey(lesson.key, video))).length;
      const best = bestMap.get(lesson.key);
      const videosHtml = lessonVideos.length
        ? `<div class="video-grid">
            ${lessonVideos
              .map((video) => {
                const key = ctx.videoKey(lesson.key, video);
                const isWatched = ctx.isWatched(key);
                const label = video.title || `الفيديو ${video.n}`;
                const topic = video.videoTitle ?? '';
                const duration = video.duration
                  ? `<span class="video-duration" dir="ltr">${icon('clock', 12)} ${esc(video.duration)}</span>`
                  : '';
                const aria = `تشغيل ${lesson.title} — ${label}${topic ? `: ${topic}` : ''}`;
                return `
                  <button type="button" class="video-card ${isWatched ? 'watched' : ''}" data-video="${esc(key)}" aria-label="${esc(aria)}" title="${esc(topic || aria)}">
                    <span class="video-orb" aria-hidden="true">${isWatched ? icon('check', 18) : icon('play', 16)}</span>
                    <span class="video-info">
                      <span class="video-card-head">
                        <strong>${esc(label)}</strong>
                        ${duration}
                      </span>
                      <small>${esc(video.teacher || 'فيديو تعليمي')}</small>
                      ${topic ? `<span class="video-topic" title="${esc(topic)}">${esc(topic)}</span>` : ''}
                    </span>
                    ${
                      isWatched
                        ? `<span class="watched-badge">${icon('check', 12)} تمت المشاهدة</span>`
                        : `<span class="video-play-hint">${icon('play', 11)} تشغيل</span>`
                    }
                  </button>`;
              })
              .join('')}
          </div>`
        : `<p class="muted-note">${icon('info', 16)} لا توجد فيديوهات مضافة لهذا الدرس حاليًا.</p>`;

      return `
        <article class="lesson-card" id="lesson-${esc(lesson.key)}" style="--ch:${esc(chapter.color)};--ch2:${esc(chapter.color2)}">
          <header class="lesson-head">
            <div class="lesson-order" aria-hidden="true">${lesson.order}</div>
            <div class="lesson-heading">
              <span class="lesson-kicker">الدرس ${esc(lesson.id)} · ${esc(chapter.subtitle || `الفصل ${chapter.id}`)}</span>
              <h2>${esc(lesson.title)}</h2>
              <div class="lesson-meta">
                <a class="meta-pill meta-link" href="#/book/${lesson.pages[0]}" title="افتح الدرس في الكتاب">${icon('book', 15)} ${pagesLabel(lesson.pages)}</a>
                <span class="meta-pill">${icon('video', 15)} ${lessonVideos.length} ${lessonVideos.length === 1 ? 'فيديو' : 'فيديوهات'}</span>
                <span class="meta-pill ${watched === lessonVideos.length && lessonVideos.length ? 'pill-success' : ''}">${icon('checkCircle', 15)} شوهد ${watched} من ${lessonVideos.length}</span>
                ${best ? `<span class="meta-pill pill-score">${icon('star', 14)} أفضل نتيجة: ${best.percent}%</span>` : ''}
              </div>
            </div>
          </header>

          ${
            lesson.summary?.length
              ? `<div class="lesson-summary">
                  <span class="summary-label">${icon('bookmark', 15)} ملخص الدرس</span>
                  <ul>${lesson.summary.map((point) => `<li>${rich(point)}</li>`).join('')}</ul>
                </div>`
              : ''
          }

          <div class="lesson-actions">
            <button type="button" class="btn btn-primary btn-sm" data-lesson-exam="${esc(lesson.key)}">${icon('exam', 16)} اختبار الدرس · 20 سؤالًا</button>
            <a class="btn btn-secondary btn-sm" href="#/book/${lesson.pages[0]}">${icon('book', 16)} الدرس في الكتاب</a>
            <a class="btn btn-ghost btn-sm" href="#/bank/${encodeURIComponent(lesson.key)}">${icon('bank', 16)} أسئلة الدرس في البنك</a>
          </div>

          <div class="lesson-videos">
            <div class="lesson-videos-head">
              <h3>${icon('video', 17)} فيديوهات الدرس</h3>
              <span>${watched} / ${lessonVideos.length} تمت مشاهدته</span>
            </div>
            ${videosHtml}
          </div>
        </article>`;
    })
    .join('');

  ctx.viewEl.innerHTML = `
    <div class="chapter-page">
      <div class="container page-pad">
        <a class="back-link" href="#/videos">${icon('arrowRight', 17)} العودة إلى الدروس والفيديوهات</a>

        <section class="chapter-hero" style="--ch:${esc(chapter.color)};--ch2:${esc(chapter.color2)}">
          <div class="chapter-hero-pattern" aria-hidden="true"></div>
          <div class="chapter-hero-content">
            <div class="chapter-hero-top">
              <span class="chapter-hero-num">${esc(chapter.subtitle || `الفصل ${chapter.id}`)}</span>
              <a class="chapter-book-link" href="#/book/${chapter.range[0]}">${icon('book', 15)} صفحات ${chapter.range[0]}–${chapter.range[1]} في الكتاب</a>
            </div>
            <h1>${esc(chapter.title)}</h1>
            <p>${esc(chapter.description)}</p>
            <div class="chapter-hero-stats">
              <span>${icon('book', 16)} ${chapter.lessons.length} دروس</span>
              <span>${icon('video', 16)} ${videoTotal} فيديو</span>
              <span>${icon('bank', 16)} ${questionTotal} سؤالًا</span>
              <span>${icon('checkCircle', 16)} شوهد ${watchedTotal} من ${videoTotal} فيديو</span>
            </div>
            <div class="hero-progress">
              <div class="progress"><i style="width:${watchedPct}%"></i></div>
              <span>${watchedPct}% من فيديوهات الفصل</span>
            </div>
            <div class="chapter-hero-actions">
              <button type="button" class="btn btn-light" data-chapter-exam="perChapter">${icon('exam', 18)} اختبار الفصل كاملًا · ${CHAPTER_EXAM_QUESTIONS} سؤالًا</button>
              <a class="btn btn-hero-ghost" href="#/exams?chapter=${chapter.id}">${icon('layers', 18)} اختبار مخصص لهذا الفصل</a>
            </div>
          </div>
        </section>

        <div class="section-head section-head-tight" id="lessons">
          <div>
            <span class="eyebrow">${icon('book', 15)} محتوى الفصل</span>
            <h2>الدروس والفيديوهات</h2>
            <p class="section-sub">لكل درس ملخصه وفيديوهاته المرقمة واختبار مستقل من 20 سؤالًا مأخوذة من بنك الأسئلة.</p>
          </div>
        </div>

        <div class="lesson-list">${lessonsHtml}</div>
      </div>
    </div>`;

  const rootEl = ctx.viewEl.querySelector('.chapter-page');
  rootEl.addEventListener('click', (event) => {
    const videoButton = event.target.closest('[data-video]');
    if (videoButton) {
      ctx.openVideo(videoButton.dataset.video);
      return;
    }
    const lessonExam = event.target.closest('[data-lesson-exam]');
    if (lessonExam) {
      ctx.startExam({ lessonKeys: [lessonExam.dataset.lessonExam], mode: 'total', timedMinutes: null });
      return;
    }
    const chapterExam = event.target.closest('[data-chapter-exam]');
    if (chapterExam) {
      ctx.startExam({
        lessonKeys: chapter.lessons.map((lesson) => lesson.key),
        mode: chapterExam.dataset.chapterExam === 'perChapter' ? 'perChapter' : 'total',
        timedMinutes: null,
      });
    }
  });

  const targetLesson = route?.query?.get('lesson');
  if (targetLesson) {
    requestAnimationFrame(() => {
      const target = document.getElementById(`lesson-${targetLesson}`);
      if (target) {
        target.scrollIntoView({ block: 'start', behavior: 'instant' });
        target.classList.add('is-target');
        setTimeout(() => target.classList.remove('is-target'), 2200);
      }
    });
  }
}
