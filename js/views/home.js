import {
  esc,
  icon,
  formatClock,
  isExamExpired,
  remainingExamSeconds,
  formatDurationText,
} from '../core.js';

function historyCountLabel(count) {
  if (count === 1) return 'اختبار واحد في السجل';
  if (count === 2) return 'اختباران في السجل';
  if (count >= 3 && count <= 10) return `${count} اختبارات في السجل`;
  return `${count} اختبارًا في السجل`;
}

export function renderHome(ctx) {
  const { state } = ctx;
  const progress = state.progress;
  const totalLessons = state.lessons.length;
  const totalVideos = state.videosCount ?? state.videoIndex.size;
  const totalQuestions = state.questions.length;
  const watchedCount = Object.keys(progress.watchedVideos).length;
  const attempts = Object.values(progress.questionStats).reduce((sum, item) => sum + item.attempts, 0);
  const correct = Object.values(progress.questionStats).reduce((sum, item) => sum + item.correct, 0);
  const bookPage = progress.bookPage || 1;
  const exam = state.activeExam;
  const lastResult = state.history[0] ?? null;

  const activeBanner = exam ? buildActiveBanner(ctx, exam) : '';

  const chapterCards = state.chapters
    .map((chapter) => {
      const videos = chapter.lessons.reduce((sum, lesson) => sum + lesson.videos.length, 0);
      const watched = chapter.lessons.reduce(
        (sum, lesson) =>
          sum + lesson.videos.filter((video) => ctx.isWatched(ctx.videoKey(lesson.key, video))).length,
        0,
      );
      const pct = videos ? Math.round((watched / videos) * 100) : 0;
      return `
        <a class="chapter-card" href="#/chapter/${chapter.id}" style="--ch:${esc(chapter.color)};--ch2:${esc(chapter.color2)}">
          <span class="chapter-card-band" aria-hidden="true"></span>
          <div class="chapter-card-top">
            <span class="chapter-num">${esc(chapter.subtitle || `الفصل ${chapter.id}`)}</span>
            <span class="chapter-pages">صفحات ${chapter.range[0]}–${chapter.range[1]}</span>
          </div>
          <h3>${esc(chapter.title)}</h3>
          <p>${esc(chapter.description)}</p>
          <div class="chapter-chips">
            <span>${icon('book', 15)} ${chapter.lessons.length} دروس</span>
            <span>${icon('video', 15)} ${videos} فيديو</span>
            <span>${icon('bank', 15)} ${chapter.lessons.length * 20} سؤالًا</span>
          </div>
          <div class="chapter-card-foot">
            <div class="mini-progress">
              <div class="mini-progress-label"><span>الفيديوهات المشاهدة</span><span>${watched} / ${videos}</span></div>
              <div class="progress"><i style="width:${pct}%"></i></div>
            </div>
            <span class="circle-arrow" aria-hidden="true">${icon('arrowLeft', 18)}</span>
          </div>
        </a>`;
    })
    .join('');

  const html = `
    <div class="container page-pad home-page">
      <section class="hero">
        <div class="hero-content">
          <span class="hero-eyebrow">${icon('star', 15)} الصف الثالث المتوسط · الفصل الدراسي الأول</span>
          <h1>العلوم أوضح مع <span class="hero-highlight">كل تجربة.</span></h1>
          <p class="hero-lede">
            فيديوهات شرح مختارة بعناية لكل درس تشرح الفكرة بأسلوب مبسّط، والكتاب المدرسي كاملًا بين يديك، وبنك أسئلة مع الشرح،
            واختبارات مرنة تبنيها بنفسك من أي دروس تريد.
          </p>
          <div class="hero-actions">
            <a class="btn btn-light btn-lg" href="#/exams">${icon('exam', 20)} ابنِ اختبارك الآن</a>
            <a class="btn btn-hero-ghost btn-lg" href="#/videos">${icon('play', 18)} تصفّح الدروس والفيديوهات</a>
          </div>
          <div class="hero-stats">
            <div class="hero-stat"><strong>${state.chapters.length}</strong><span>فصول دراسية</span></div>
            <div class="hero-stat"><strong>${totalLessons}</strong><span>درسًا</span></div>
            <div class="hero-stat"><strong>${totalVideos}</strong><span>فيديو</span></div>
            <div class="hero-stat"><strong>${totalQuestions}</strong><span>سؤالًا مع الشرح</span></div>
            <div class="hero-stat"><strong>217</strong><span>صفحة الكتاب</span></div>
          </div>
        </div>
        <div class="hero-art" aria-hidden="true">
          <div class="art-card">
            <span class="art-label">مثال من الدرس</span>
            <div class="art-eq">الخلية وحدة الحياة</div>
            <div class="art-steps">
              <span>النواة تحمل DNA</span>
              <span>الميتوكوندريا تنتج الطاقة</span>
            </div>
            <div class="art-answer">${icon('checkCircle', 19)} الإجابة صحيحة</div>
          </div>
          <span class="art-tile tile-a">العدد الذري = البروتونات</span>
          <span class="art-tile tile-b">DNA لولب مزدوج</span>
          <span class="art-tile tile-c">مقياس ريشتر للزلازل</span>
        </div>
      </section>

      ${activeBanner}

      <section class="section">
        <div class="section-head">
          <div>
            <span class="eyebrow">أدوات الدراسة</span>
            <h2>ابدأ من حيث يناسبك</h2>
          </div>
        </div>
        <div class="tools-grid">
          <a class="tool-card tool-book" href="#/book">
            <div class="tool-thumb">
              <img src="book/thumbs/${bookPage}.jpg" width="200" height="258" alt="" loading="lazy">
            </div>
            <div class="tool-body">
              <span class="tool-icon">${icon('book', 22)}</span>
              <h3>الكتاب المدرسي</h3>
              <p>${bookPage > 1 ? `أكمل القراءة من صفحة ${bookPage} من أصل 217 صفحة.` : 'تصفّح الكتاب كاملًا داخل التطبيق، صفحة بصفحة.'}</p>
              <span class="tool-link">${bookPage > 1 ? `متابعة من صفحة ${bookPage}` : 'افتح الكتاب'} ${icon('arrowLeft', 17)}</span>
            </div>
          </a>

          <a class="tool-card" href="#/bank">
            <div class="tool-body">
              <span class="tool-icon icon-amber">${icon('bank', 22)}</span>
              <h3>بنك الأسئلة</h3>
              <p>${totalQuestions} سؤالًا تغطي كل دروس الفصول 1–6، مع الإجابة الصحيحة وشرح الخطوات.</p>
              <span class="tool-link">${attempts > 0 ? `تدربت على ${attempts} سؤالًا · دقة ${Math.round((correct / attempts) * 100)}%` : 'ابدأ التدريب'} ${icon('arrowLeft', 17)}</span>
            </div>
          </a>

          <a class="tool-card" href="#/exams">
            <div class="tool-body">
              <span class="tool-icon icon-violet">${icon('exam', 22)}</span>
              <h3>منشئ الاختبارات</h3>
              <p>اختر فصلًا كاملًا أو أكثر (15 سؤالًا لكل فصل)، أو دروسًا محددة (20 سؤالًا دائمًا).</p>
              <span class="tool-link">صمّم اختبارك ${icon('arrowLeft', 17)}</span>
            </div>
          </a>

          <a class="tool-card" href="#/progress">
            <div class="tool-body">
              <span class="tool-icon icon-rose">${icon('chart', 22)}</span>
              <h3>تقدمي</h3>
              <p>تابع الفيديوهات المشاهدة، الأسئلة التي تدربت عليها، وأفضل نتائجك في الاختبارات.</p>
              <span class="tool-link">${state.history.length > 0 ? `${historyCountLabel(state.history.length)} ${icon('arrowLeft', 17)}` : `اعرض تقدمك ${icon('arrowLeft', 17)}`}</span>
            </div>
          </a>
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <div>
            <span class="eyebrow">محتوى المنهج</span>
            <h2>فصول الكتاب الدراسي</h2>
            <p class="section-sub">اضغط على أي فصل لعرض دروسه وفيديوهاته المرقمة واختباراته.</p>
          </div>
          <a class="btn btn-secondary" href="#/videos">${icon('list', 17)} كل الدروس</a>
        </div>
        <div class="chapters-grid">${chapterCards}</div>
      </section>

      ${
        lastResult
          ? `<section class="section">
              <div class="last-result-strip">
                <div class="last-result-info">
                  <span class="tool-icon icon-teal">${icon('checkCircle', 22)}</span>
                  <div>
                    <strong>آخر اختبار: ${esc(lastResult.title)}</strong>
                    <span>${lastResult.correct} من ${lastResult.total} · ${lastResult.percent}%</span>
                  </div>
                </div>
                <a class="btn btn-secondary" href="#/exam/result/${encodeURIComponent(lastResult.id)}">مراجعة النتيجة ${icon('arrowLeft', 17)}</a>
              </div>
            </section>`
          : ''
      }

      <footer class="home-footer">
        <span>${icon('book', 16)} محتوى الكتاب وفق النسخة الرسمية لوزارة التعليم — طبعة 1448 هـ</span>
        <span>${icon('video', 16)} الفيديوهات مضمّنة من قنوات يوتيوب التعليمية</span>
        <span>${icon('info', 16)} يُحفظ تقدمك محليًا على هذا الجهاز فقط</span>
      </footer>
    </div>`;

  ctx.viewEl.innerHTML = html;

  const expireBtn = ctx.viewEl.querySelector('[data-action="expire-exam"]');
  expireBtn?.addEventListener('click', () => ctx.submitExam(true));
}

function buildActiveBanner(ctx, exam) {
  const answered = exam.answers.filter((value) => value !== null && value !== undefined).length;
  const total = exam.questionIds.length;
  const pct = total ? Math.round((answered / total) * 100) : 0;
  const expired = isExamExpired(exam);

  if (expired) {
    return `
      <section class="active-exam-banner banner-expired" aria-label="اختبار منتهي الوقت">
        <div class="banner-icon">${icon('clock', 26)}</div>
        <div class="banner-body">
          <span class="banner-kicker">انتهى الوقت</span>
          <h2>انتهى وقت الاختبار الجاري: ${esc(exam.title)}</h2>
          <p>أجبت عن ${answered} من ${total} سؤالًا. اضغط لتسليم إجاباتك وعرض النتيجة.</p>
        </div>
        <div class="banner-actions">
          <button type="button" class="btn btn-danger" data-action="expire-exam">${icon('checkCircle', 18)} تسليم وعرض النتيجة</button>
        </div>
      </section>`;
  }

  const remaining = remainingExamSeconds(exam);
  return `
    <section class="active-exam-banner" aria-label="اختبار جارٍ">
      <div class="banner-icon">${icon('exam', 26)}</div>
      <div class="banner-body">
        <span class="banner-kicker">اختبار غير مكتمل</span>
        <h2>${esc(exam.title)}</h2>
        <div class="banner-progress">
          <div class="progress"><i style="width:${pct}%"></i></div>
          <span>أجبت عن ${answered} من ${total} سؤالًا</span>
          ${remaining !== null ? `<span class="banner-timer">${icon('clock', 15)} الوقت المتبقي ${formatClock(remaining)}</span>` : ''}
        </div>
      </div>
      <div class="banner-actions">
        <a class="btn btn-primary" href="#/exam">${icon('play', 17)} متابعة الاختبار</a>
      </div>
    </section>`;
}
