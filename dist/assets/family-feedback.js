// Show only Alex's current completed lessons, including version-matched builder work.
window.FamilyFeedback = (() => {
  function activities() {
    const reviews = Classroom.records(Classroom.keys.reviews), counts = Classroom.progress();
    const original = window.CodeSproutPaths.flatMap((course, i) => course.items.slice(0, counts[i]).map((lesson, index) => ({
      id: `${Ownership.studentId}:${i}:${index + 1}`, name: course.name, title: lesson[0],
      href: `/lesson/?course=${course.slug}&step=${index + 1}`,
      review: reviews[`${Ownership.studentId}:${i}:${index + 1}`]
    })));
    return original.concat(BuilderReports.activities().map(a => ({
      id: a.id, name: Classroom.names[a.course], title: a.lesson[0], href: a.href, review: a.review
    }))).filter(a=>Ownership.work(a.id)).map(a=>{const current=Resubmissions.decorate(a),previous=Resubmissions.history(a.id).filter(h=>h.review).at(-1);return {...current,review:current.review||previous?.review,pending:current.id!==a.id&&!current.review};});
  }
  function render() {
    const host = document.querySelector('#teacher-feedback-list');
    if (!host) return;
    const e = Classroom.escape, list = activities();
    const reviewed = list.filter(a => typeof a.review?.feedback === 'string' && a.review.feedback.trim());
    reviewed.sort((a,b) => (Date.parse(b.review.reviewedAt)||0) - (Date.parse(a.review.reviewedAt)||0));
    document.querySelector('#teacher-feedback-count').textContent = `${reviewed.length} ${reviewed.length === 1 ? 'review' : 'reviews'}`;
    host.innerHTML = reviewed.length ? reviewed.map(a => {
      const date = new Date(a.review.reviewedAt);
      return `<article class="feedback-card"><div class="feedback-meta"><span class="feedback-tag">${a.pending?'Updated work awaiting review':'From your teacher'}</span>${Number.isNaN(date.getTime())?'':`<time datetime="${e(date.toISOString())}">${e(date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}))}</time>`}</div><h3>${e(a.title)}</h3><p class="feedback-course">${e(a.name)}</p>${a.pending?'<p class="note">Feedback on your earlier attempt. Your teacher will review your updated code next.</p>':''}<blockquote>${e(a.review.feedback)}</blockquote>${a.review.evidence==='completion-only'?'<p class="note">A note on lesson completion. The original code was not available to review.</p>':''}<a class="text-button" href="${a.href}">${a.pending?'View submitted work':'Improve this exercise'} ↗</a></article>`;
    }).join('') : '<div class="feedback-empty"><h3>Good things take a little time.</h3><p>When your teacher reviews a completed activity, their feedback will appear here. Keep exploring!</p></div>';
    host.insertAdjacentHTML('beforeend',`<details class="attempt-details"><summary>All completed exercise histories (${list.length})</summary><p class="note">See each submission and its feedback, including exercises awaiting review.</p>${list.map(a=>`<div class="attempt-history-link"><span><strong>${e(a.title)}</strong><small>${e(a.name)}</small></span><button class="btn light" data-attempt-history="${e(a.baseId||a.id)}">View history</button></div>`).join('')}</details>`);
    host.querySelectorAll('[data-attempt-history]').forEach(button=>button.onclick=()=>{const a=list.find(item=>(item.baseId||item.id)===button.dataset.attemptHistory);Resubmissions.openHistory(a.baseId||a.id,a.title);});
    const pending = list.filter(a=>a.pending||!a.review).length;
    document.querySelector('#teacher-feedback-status').textContent = pending ? `${pending} completed ${pending===1?'activity is':'activities are'} waiting for teacher feedback.` : 'All completed activities have teacher feedback.';
  }
  window.addEventListener('storage',render);
  window.addEventListener('classroom-change',render);
  window.addEventListener('focus',render);
  window.addEventListener('pageshow',render);
  render();
  return {activities,render};
})();
