import { icon } from '../core.js';

export function renderNotFound(ctx) {
  ctx.viewEl.innerHTML = `
    <div class="container page-pad">
      <div class="empty-state">
        <div class="empty-icon">${icon('search', 34)}</div>
        <h1>الصفحة غير موجودة</h1>
        <p>الرابط الذي فتحته غير صحيح أو أن الصفحة لم تعد متاحة. يمكنك العودة إلى الرئيسية أو استعراض الدروس.</p>
        <div class="empty-actions">
          <a class="btn btn-primary" href="#/">${icon('home', 17)} الصفحة الرئيسية</a>
          <a class="btn btn-secondary" href="#/videos">${icon('video', 17)} الدروس والفيديوهات</a>
        </div>
      </div>
    </div>`;
}
