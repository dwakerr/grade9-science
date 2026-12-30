import { esc, icon, pagesLabel } from '../core.js';

export function renderRules(ctx) {
  const { state } = ctx;

  const chaptersHtml = state.chapters
    .map((chapter) => {
      const lessonsHtml = chapter.lessons
        .map((lesson) => {
          const rules = Array.isArray(lesson.rules) ? lesson.rules : [];
          const rulesHtml = rules.length
            ? `<ul class="rule-list">${rules.map((rule) => `<li>${esc(rule)}</li>`).join('')}</ul>`
            : '<p class="rule-empty">لا توجد ملخصات مسجلة لهذا الدرس بعد.</p>';
          const searchText = `${lesson.title} ${chapter.title} ${rules.join(' ')}`;
          return `
            <article class="card rule-card" data-search="${esc(searchText)}" id="rules-${esc(lesson.key)}">
              <div class="rule-card-head">
                <h3>${esc(lesson.title)}</h3>
                <span class="chip rule-pages">${icon('book', 13)} ${esc(pagesLabel(lesson.pages))}</span>
              </div>
              ${rulesHtml}
              <div class="rule-card-actions">
                <a class="btn btn-primary btn-sm" href="#/book/${lesson.pages[0]}">${icon('book', 15)} افتح أول صفحة في الكتاب</a>
                <a class="btn btn-ghost btn-sm" href="#/bank/${esc(lesson.key)}">${icon('bank', 15)} أسئلة الدرس</a>
              </div>
            </article>`;
        })
        .join('');

      return `
        <section class="section rules-chapter" style="--ch:${esc(chapter.color)}" data-chapter-block>
          <div class="section-head">
            <div>
              <span class="chip" style="--chip-color:${esc(chapter.color)}">${esc(chapter.subtitle || `الفصل ${chapter.id}`)}</span>
              <h2>${esc(chapter.title)}</h2>
            </div>
            <span class="section-sub">${chapter.lessons.length} دروسًا بملخصاتها</span>
          </div>
          <div class="rules-grid">${lessonsHtml}</div>
        </section>`;
    })
    .join('');

  ctx.viewEl.innerHTML = `
    <div class="container page-pad">
      <header class="page-head">
        <div>
          <h1>${icon('layers', 26)} ملخصات العلوم</h1>
          <p class="page-lede">كل خلاصات منهج العلوم للصف الثالث المتوسط (الفصل الدراسي الأول) مرتبة حسب الدروس: ستة فصول و15 درسًا، ولكل درس أهم النقاط والمفاهيم في بطاقة واحدة. كما تظهر خلاصة الدرس تلقائيًا في أول صفحة منه داخل الكتاب.</p>
        </div>
        <div class="page-head-actions">
          <a class="btn btn-secondary" href="#/book">${icon('book', 17)} الكتاب المدرسي</a>
        </div>
      </header>

      <div class="rules-search-wrap">
        <span class="rules-search-icon">${icon('search', 17)}</span>
        <input type="search" id="rulesSearch" class="rules-search-input" placeholder="ابحث عن درس أو مفهوم… مثال: الزلازل، DNA، الجدول الدوري" aria-label="بحث في ملخصات العلوم" autocomplete="off">
      </div>
      <p class="rules-empty-search" id="rulesEmptySearch" hidden>لا توجد نتائج مطابقة لبحثك. جرّب كلمة أخرى مثل «ميل» أو «متباينة».</p>

      ${chaptersHtml}
    </div>`;

  const searchInput = ctx.viewEl.querySelector('#rulesSearch');
  const emptySearch = ctx.viewEl.querySelector('#rulesEmptySearch');
  searchInput?.addEventListener('input', () => {
    const term = searchInput.value.trim();
    let anyVisible = false;
    ctx.viewEl.querySelectorAll('[data-chapter-block]').forEach((block) => {
      let blockVisible = false;
      block.querySelectorAll('.rule-card').forEach((card) => {
        const matches = !term || card.dataset.search.includes(term);
        card.hidden = !matches;
        if (matches) {
          anyVisible = true;
          blockVisible = true;
        }
      });
      block.hidden = !blockVisible;
    });
    if (emptySearch) emptySearch.hidden = anyVisible;
  });
}
