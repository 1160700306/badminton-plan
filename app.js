(() => {
  'use strict';

  const PROGRESS_KEY = 'badminton-progress-v1';
  const VERSION = 'v1.0 · 2026-12-07';
  const WEEKDAYS = ['周日','周一','周二','周三','周四','周五','周六'];

  let DATA = null;
  let ALL_DAYS = [];
  let DAY_BY_DATE = new Map();
  let VIDEO_MAP = new Map();
  let progress = new Set();
  let deferredPrompt = null;

  const state = {
    view: 'today',
    month: 1,
    selectedDate: null,
    videoQuery: '',
    coach: '全部'
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function pad(n){ return String(n).padStart(2,'0'); }
  function fmtDate(d){ return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; }
  function parseDate(s){ return new Date(s + 'T00:00:00'); }
  function fmtCN(d){
    return `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`;
  }
  function fmtShort(d){ return `${d.getMonth()+1}/${d.getDate()}`; }

  function loadProgress(){
    try {
      const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
      progress = new Set(Object.keys(raw).filter(k => raw[k]));
    } catch { progress = new Set(); }
  }
  function saveProgress(){
    const obj = {};
    progress.forEach(d => obj[d] = 1);
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(obj));
  }
  function isDone(date){ return progress.has(date); }
  function toggleDone(date){
    if (progress.has(date)) progress.delete(date); else progress.add(date);
    saveProgress();
  }

  function typeClass(type){
    if (type === '场地 A' || type === '场地 B' || type === '场地 C') return 'court';
    if (type === '视频') return 'video';
    if (type === '恢复') return 'recover';
    if (type === '休息') return 'rest';
    return 'other';
  }
  function typeLabel(type){
    if (type.startsWith('场地')) return '场地训练';
    return type;
  }
  function coachGroup(author){
    if (author.includes('石宇奇')) return '刘辉';
    if (author.includes('大G')) return '大G';
    if (author.includes('李宇轩')) return '李宇轩';
    return '其他';
  }

  function videoButtons(videos){
    if (!videos || !videos.length) return '';
    return `<div class="video-links">${videos.map(v => `
      <a class="video-btn" href="${esc(v.url)}" target="_blank" rel="noopener">
        <span class="play">▶</span>
        <span class="vt">${esc(v.title)}<small>${esc(v.coach)} · ${esc(v.length)}</small></span>
        <span class="arrow">↗</span>
      </a>`).join('')}</div>`;
  }

  function completeButton(day){
    const done = isDone(day.date);
    return `<button class="btn ${done ? 'primary done' : 'primary'}" data-complete="${day.date}">${done ? '✓ 已完成（点按取消）' : '标记完成'}</button>`;
  }

  function todayKey(){
    const params = new URLSearchParams(location.search);
    const sim = params.get('date');
    if (sim && /^\d{4}-\d{2}-\d{2}$/.test(sim)) return sim;
    return fmtDate(new Date());
  }

  function focusDay(){
    const key = todayKey();
    if (DAY_BY_DATE.has(key)) return DAY_BY_DATE.get(key);
    if (key < DATA.start) return ALL_DAYS[0];
    if (key > DATA.end) return ALL_DAYS[ALL_DAYS.length - 1];
    return ALL_DAYS[0];
  }

  function progressHTML(){
    const total = ALL_DAYS.length;
    const done = ALL_DAYS.filter(d => isDone(d.date)).length;
    const pct = Math.round(done / total * 100);
    return `<div class="progress-wrap">
      <div class="progress-label"><span>总进度</span><span><b>${done}</b> / ${total} 天 · ${pct}%</span></div>
      <div class="progress"><i style="width:${pct}%"></i></div>
    </div>`;
  }

  function renderToday(){
    const day = focusDay();
    const d = parseDate(day.date);
    const month = DATA.months[day.month - 1];
    const idx = ALL_DAYS.indexOf(day);
    const next = ALL_DAYS.slice(idx + 1, idx + 4);
    const isToday = day.date === fmtDate(new Date());
    const status = day.date === DATA.start ? '计划第 1 天' : (isToday ? '今天' : (day.date > fmtDate(new Date()) ? '即将到来' : '补课/回看'));
    const done = isDone(day.date);

    const nextHTML = next.length ? next.map(n => {
      const nd = parseDate(n.date);
      return `<div class="next-item" data-date="${n.date}">
        <div class="next-date">${nd.getMonth()+1}月<b>${nd.getDate()}</b></div>
        <div class="next-body"><div class="t">${esc(n.task)}</div><div class="s">${esc(n.weekday)} · ${esc(n.weekTheme)} · ${esc(n.duration)}</div></div>
      </div>`;
    }).join('') : '<div class="empty">这是计划的最后一天。</div>';

    $('#todayContent').innerHTML = `
      <div class="hero card">
        <div class="hero-top">
          <span class="badge">第 ${month.num} 月 · ${esc(month.title)}</span>
          <span class="badge gray">${esc(status)}</span>
        </div>
        <div class="hero-date">${d.getMonth()+1}月${d.getDate()}日 <span style="font-size:16px;color:#b7c4d4">${WEEKDAYS[d.getDay()]}</span></div>
        <div class="hero-sub">第 ${day.week} 周 · ${esc(day.weekTheme)} · ${esc(day.duration)}</div>
        <div class="meta-row">
          <span class="meta">${esc(typeLabel(day.type))}</span>
          <span class="meta">${done ? '已完成' : '待完成'}</span>
          <span class="meta">${esc(day.date)}</span>
        </div>
        <div class="task-text">${esc(day.task)}</div>
        ${videoButtons(day.videos)}
        <div class="action-row">${completeButton(day)}</div>
        ${progressHTML()}
      </div>

      <div class="card">
        <h3>接下来 3 天</h3>
        <div class="next-list">${nextHTML}</div>
      </div>

      <div class="card">
        <h3>本月：${esc(month.title)}</h3>
        <p class="muted">${esc(month.goal)}</p>
        <button class="btn ghost" data-view="month">查看整月日历 →</button>
      </div>
    `;
  }

  function renderMonthChips(){
    const el = $('#monthChips');
    el.innerHTML = DATA.months.map(m => {
      const done = m.days.filter(d => isDone(d.date)).length;
      return `<button class="chip ${state.month === m.num ? 'active' : ''}" data-month="${m.num}">第${m.num}月 · ${esc(m.title)} <span style="opacity:.65">${done}/${m.days.length}</span></button>`;
    }).join('');
  }

  function renderCalendar(month){
    const first = parseDate(month.start);
    const offset = (first.getDay() + 6) % 7; // Monday-first
    const cells = [];
    for (let i = 0; i < offset; i++) cells.push('<div class="cal-day blank"></div>');
    month.days.forEach(day => {
      const dt = parseDate(day.date);
      const cls = [
        'cal-day',
        typeClass(day.type),
        day.date === todayKey() ? 'today' : '',
        day.date === state.selectedDate ? 'selected' : '',
        isDone(day.date) ? 'done' : ''
      ].filter(Boolean).join(' ');
      cells.push(`<button class="${cls}" data-date="${day.date}" aria-label="${esc(day.date)} ${esc(day.weekTheme)}">
        <span class="n">${dt.getDate()}</span><span class="dot"></span>
      </button>`);
    });
    $('#calendarGrid').innerHTML = cells.join('');
  }

  function dayDetailHTML(day, month){
    if (!day) return '';
    const d = parseDate(day.date);
    return `<div class="card day-card">
      <div class="day-head">
        <div>
          <div class="day-title">${d.getMonth()+1}月${d.getDate()}日 · ${esc(day.weekday)}</div>
          <div class="day-sub">第 ${day.week} 周 · ${esc(day.weekTheme)} · ${esc(day.duration)} · ${esc(day.type)}</div>
        </div>
        <span class="badge ${isDone(day.date) ? '' : 'gray'}">${isDone(day.date) ? '已完成' : '未完成'}</span>
      </div>
      <div class="task-text">${esc(day.task)}</div>
      ${videoButtons(day.videos)}
      <div class="action-row">${completeButton(day)}</div>
    </div>`;
  }

  function renderMonthWeeks(month){
    const groups = [];
    month.days.forEach(day => {
      let g = groups.find(x => x.week === day.week);
      if (!g) { g = { week: day.week, theme: day.weekTheme, days: [] }; groups.push(g); }
      g.days.push(day);
    });
    $('#monthWeeks').innerHTML = groups.map(g => `
      <div class="week-block">
        <div class="week-title">第 ${g.week} 周 · ${esc(g.theme)}</div>
        ${g.days.map(day => {
          const d = parseDate(day.date);
          return `<div class="day-row ${isDone(day.date) ? 'done' : ''}" data-date="${day.date}">
            <div class="d">${d.getMonth()+1}/${d.getDate()}<b>${esc(day.weekday.replace('周',''))}</b></div>
            <div class="c">${esc(day.task)}<span class="meta">${esc(day.duration)} · ${esc(typeLabel(day.type))}</span></div>
          </div>`;
        }).join('')}
      </div>`).join('');
  }

  function renderMonth(){
    const month = DATA.months[state.month - 1];
    if (!month) return;
    const done = month.days.filter(d => isDone(d.date)).length;
    $('#monthTitle').textContent = `第 ${month.num} 月 · ${month.title}`;
    $('#monthRange').textContent = `${month.start} – ${month.end} · ${month.days.length} 天`;
    $('#monthProgress').innerHTML = `<b>${done}/${month.days.length}</b>已完成`;
    renderMonthChips();
    renderCalendar(month);
    if (!state.selectedDate || !month.days.some(d => d.date === state.selectedDate)) {
      const today = todayKey();
      state.selectedDate = month.days.some(d => d.date === today) ? today : month.days[0].date;
    }
    const day = month.days.find(d => d.date === state.selectedDate);
    $('#dayDetail').innerHTML = dayDetailHTML(day, month);
    renderMonthWeeks(month);
  }

  function buildVideoMap(){
    VIDEO_MAP = new Map();
    ALL_DAYS.forEach(day => {
      day.videos.forEach(v => {
        if (!VIDEO_MAP.has(v.bvid)) {
          VIDEO_MAP.set(v.bvid, { ...v, months: new Set(), dates: [] });
        }
        const item = VIDEO_MAP.get(v.bvid);
        item.months.add(day.month);
        if (!item.dates.includes(day.date)) item.dates.push(day.date);
      });
    });
  }

  function renderCoachChips(){
    const coaches = ['全部','刘辉','大G','李宇轩','其他'];
    $('#coachChips').innerHTML = coaches.map(c => {
      const n = c === '全部' ? VIDEO_MAP.size : [...VIDEO_MAP.values()].filter(v => coachGroup(v.coach) === c).length;
      return `<button class="chip ${state.coach === c ? 'active' : ''}" data-coach="${c}">${c} <span style="opacity:.6">${n}</span></button>`;
    }).join('');
  }

  function renderVideos(){
    const q = state.videoQuery.trim().toLowerCase();
    let list = [...VIDEO_MAP.values()];
    if (state.coach !== '全部') list = list.filter(v => coachGroup(v.coach) === state.coach);
    if (q) list = list.filter(v => (v.title + ' ' + v.coach + ' ' + v.bvid).toLowerCase().includes(q));
    list.sort((a, b) => a.title.localeCompare(b.title, 'zh'));
    $('#videoCount').textContent = `共 ${list.length} 个视频（按标题排序）`;
    if (!list.length) {
      $('#videoList').innerHTML = '<div class="empty">没有匹配的视频。</div>';
      return;
    }
    $('#videoList').innerHTML = list.map(v => {
      const months = [...v.months].sort((a,b)=>a-b).map(m => `第${m}月`).join('、');
      return `<div class="card video-card">
        <div class="vc-title">${esc(v.title)}</div>
        <div class="vc-meta"><span>${esc(v.coach)}</span><span>${esc(v.length)}</span><span>${months}</span><span>${esc(v.bvid)}</span></div>
        <a class="vc-link" href="${esc(v.url)}" target="_blank" rel="noopener">打开 B 站 ↗</a>
      </div>`;
    }).join('');
  }

  function streakInfo(){
    const dates = ALL_DAYS.map(d => d.date);
    let best = 0, cur = 0;
    dates.forEach(d => { if (isDone(d)) { cur++; best = Math.max(best, cur); } else cur = 0; });
    const today = todayKey();
    let todayStreak = 0;
    const idx = dates.indexOf(today);
    if (idx >= 0) {
      for (let i = idx; i >= 0; i--) { if (isDone(dates[i])) todayStreak++; else break; }
    }
    return { best, todayStreak };
  }

  function renderMore(){
    const total = ALL_DAYS.length;
    const done = ALL_DAYS.filter(d => isDone(d.date)).length;
    const pct = Math.round(done / total * 100);
    const { best, todayStreak } = streakInfo();
    $('#progressCard').innerHTML = `
      <h3>完成进度</h3>
      <div class="progress-label"><span>已坚持</span><span><b>${done}</b> / ${total} 天 · ${pct}%</span></div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <div class="meta-row" style="margin-top:12px">
        <span class="meta">当前连续 ${todayStreak} 天</span>
        <span class="meta">最长连续 ${best} 天</span>
        <span class="meta">剩余 ${total - done} 天</span>
      </div>`;
    $('#offlineStatus').textContent = navigator.onLine ? '当前在线；已打开过的页面会被缓存，断网也能查看。' : '当前离线；正在使用本机缓存。';
    $('#appVersion').textContent = VERSION;
    if (deferredPrompt) {
      $('#installHint').textContent = '点击上方按钮，选择「添加到主屏幕」。';
    } else if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
      $('#installHint').textContent = 'iPhone：用 Safari 打开 → 点底部「分享」→「添加到主屏幕」。';
    } else {
      $('#installHint').textContent = '安卓：浏览器菜单 →「安装应用」或「添加到主屏幕」。';
    }
  }

  function setView(view){
    state.view = view;
    $$('.view').forEach(v => v.classList.add('hidden'));
    const el = $('#view-' + view);
    if (el) el.classList.remove('hidden');
    $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === view));
    if (view === 'today') renderToday();
    if (view === 'month') renderMonth();
    if (view === 'videos') { renderCoachChips(); renderVideos(); }
    if (view === 'more') renderMore();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function toast(msg){
    const el = $('#toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add('hidden'), 1800);
  }

  function bind(){
    document.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      const complete = e.target.closest('[data-complete]');
      if (complete) {
        const date = complete.dataset.complete;
        toggleDone(date);
        toast(isDone(date) ? '已完成，继续保持' : '已取消完成');
        if (state.view === 'today') renderToday();
        if (state.view === 'month') renderMonth();
        if (state.view === 'more') renderMore();
        return;
      }
      const monthBtn = e.target.closest('[data-month]');
      if (monthBtn) {
        state.month = Number(monthBtn.dataset.month);
        state.selectedDate = null;
        renderMonth();
        return;
      }
      const dateBtn = e.target.closest('[data-date]');
      if (dateBtn) {
        state.selectedDate = dateBtn.dataset.date;
        const m = ALL_DAYS.find(d => d.date === state.selectedDate);
        if (m && state.view === 'today') { state.month = m.month; setView('month'); }
        renderMonth();
        return;
      }
      const coachBtn = e.target.closest('[data-coach]');
      if (coachBtn) {
        state.coach = coachBtn.dataset.coach;
        renderCoachChips();
        renderVideos();
        return;
      }
      const viewBtn = e.target.closest('[data-view]');
      if (viewBtn) { setView(viewBtn.dataset.view); return; }
    });

    $('#videoSearch').addEventListener('input', (e) => {
      state.videoQuery = e.target.value;
      renderVideos();
    });

    $('#resetBtn').addEventListener('click', () => {
      if (confirm('确定清空所有完成进度？此操作不可恢复。')) {
        progress.clear();
        saveProgress();
        renderMore();
        toast('进度已清空');
      }
    });

    $('#installBtn').addEventListener('click', async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        deferredPrompt = null;
        toast('已处理安装请求');
      } else {
        toast('请用浏览器菜单「添加到主屏幕」');
      }
    });

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      renderMore();
    });

    window.addEventListener('online', () => { if (state.view === 'more') renderMore(); toast('已联网'); });
    window.addEventListener('offline', () => { if (state.view === 'more') renderMore(); toast('已离线，使用缓存'); });

    $$('.tab').forEach(t => t.addEventListener('click', () => setView(t.dataset.view)));
  }

  async function init(){
    loadProgress();
    try {
      const res = await fetch('data/plan.json');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      DATA = await res.json();
    } catch (e) {
      $('#todayContent').innerHTML = `<div class="card"><h3>计划数据加载失败</h3><p class="muted">请联网打开一次，或检查 data/plan.json 是否存在。错误：${esc(e.message)}</p></div>`;
      return;
    }
    DATA.months.forEach(m => m.days.forEach(d => { d.month = m.num; }));
    ALL_DAYS = DATA.months.flatMap(m => m.days);
    DAY_BY_DATE = new Map(ALL_DAYS.map(d => [d.date, d]));
    buildVideoMap();
    const today = todayKey();
    const curMonth = DATA.months.find(m => m.days.some(d => d.date === today)) || DATA.months[0];
    state.month = curMonth.num;
    state.selectedDate = today;
    const params = new URLSearchParams(location.search);
    const qMonth = Number(params.get('month'));
    if (qMonth >= 1 && qMonth <= 12) state.month = qMonth;
    const qView = params.get('view');
    $('#topDate').textContent = fmtCN(new Date());
    bind();
    setView(['today','month','videos','more'].includes(qView) ? qView : 'today');

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
