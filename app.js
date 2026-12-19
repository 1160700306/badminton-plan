(() => {
  'use strict';

  const PROGRESS_KEY = 'badminton-progress-v1';
  const LOG_KEY = 'badminton-log-v1';
  const TEST_KEY = 'badminton-tests-v1';
  const MIN_KEY = 'badminton-min-v1';
  const IF_KEY = 'badminton-ifthen-v1';
  const REVIEW_KEY = 'badminton-review-v1';
  const SLEEP_KEY = 'badminton-sleep-v1';
  const RECOVERY_KEY = 'badminton-recovery-check-v1';
  const NOTES_KEY = 'badminton-tech-notes-v1';
  const VERSION = 'v2.0 · 2026-12-07';
  const WEEKDAYS = ['周日','周一','周二','周三','周四','周五','周六'];

  let DATA = null;
  let CONTENT = null;
  let TECH_BY_ID = new Map();
  let DRILL_BY_ID = new Map();
  let ALL_DAYS = [];
  let DAY_BY_DATE = new Map();
  let VIDEO_MAP = new Map();
  let progress = new Set();
  let logs = [];
  let tests = {};
  let minDays = new Set();
  let ifThen = {};
  let reviews = {};
  let sleepLogs = [];
  let recoveryChecks = {};
  let techNotes = {};
  let deferredPrompt = null;

  const state = {
    view: 'today',
    month: 1,
    selectedDate: null,
    videoQuery: '',
    coach: '全部',
    learn: 'tech',
    techId: null,
    drillCat: '全部',
    drillMode: '全部',
    daily: 'habit'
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
        <h3>今天的最低版本</h3>
        <p class="muted">太累/太晚？做 10 分钟：空挥 3 分钟 + 步法 3 分钟 + 拉伸 4 分钟。保住链条比练多少更重要。</p>
        <button class="btn ${minDays.has(day.date)||done?'primary done':'ghost'}" data-min="${day.date}">${minDays.has(day.date)||done?'✓ 今天已接触':'我完成了最低版本'}</button>
        <button class="btn ghost" data-view="daily">打开坚持系统</button>
      </div>
      ${todayNotesHTML(day)}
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


  function loadLocal(){
    try { logs = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch { logs = []; }
    if (!Array.isArray(logs)) logs = [];
    try { tests = JSON.parse(localStorage.getItem(TEST_KEY) || '{}'); } catch { tests = {}; }
    if (!tests || typeof tests !== 'object') tests = {};
    try { minDays = new Set(JSON.parse(localStorage.getItem(MIN_KEY) || '[]')); } catch { minDays = new Set(); }
    try { ifThen = JSON.parse(localStorage.getItem(IF_KEY) || '{}'); } catch { ifThen = {}; }
    try { reviews = JSON.parse(localStorage.getItem(REVIEW_KEY) || '{}'); } catch { reviews = {}; }
    try { sleepLogs = JSON.parse(localStorage.getItem(SLEEP_KEY) || '[]'); } catch { sleepLogs = []; }
    if (!Array.isArray(sleepLogs)) sleepLogs = [];
    try { recoveryChecks = JSON.parse(localStorage.getItem(RECOVERY_KEY) || '{}'); } catch { recoveryChecks = {}; }
    try {
      const n = JSON.parse(localStorage.getItem(NOTES_KEY) || '{}');
      techNotes = (n && typeof n === 'object' && !Array.isArray(n)) ? n : {};
    } catch { techNotes = {}; }
  }
  function saveMin(){ localStorage.setItem(MIN_KEY, JSON.stringify([...minDays])); }
  function saveIfThen(){ localStorage.setItem(IF_KEY, JSON.stringify(ifThen)); }
  function saveReviews(){ localStorage.setItem(REVIEW_KEY, JSON.stringify(reviews)); }
  function saveSleep(){ localStorage.setItem(SLEEP_KEY, JSON.stringify(sleepLogs)); }
  function saveRecovery(){ localStorage.setItem(RECOVERY_KEY, JSON.stringify(recoveryChecks)); }
  function saveNotes(){ localStorage.setItem(NOTES_KEY, JSON.stringify(techNotes)); }
  function saveLogs(){ localStorage.setItem(LOG_KEY, JSON.stringify(logs)); }
  function saveTests(){ localStorage.setItem(TEST_KEY, JSON.stringify(tests)); }
  function techName(id){ const t = TECH_BY_ID.get(id); return t ? t.name : id; }
  function levelStars(n){ return '⭐'.repeat(Math.max(1, Math.min(3, Number(n) || 1))); }

  function renderLearn(){
    const tabs = ['tech','drills','videos','log','test'];
    $$('.subtab').forEach(b => b.classList.toggle('active', b.dataset.learn === state.learn));
    tabs.forEach(k => {
      const el = $('#learn-' + k);
      if (el) el.classList.toggle('hidden', k !== state.learn);
    });
    if (state.learn === 'tech') renderTech();
    if (state.learn === 'drills') { renderDrillChips(); renderDrills(); }
    if (state.learn === 'videos') { renderCoachChips(); renderVideos(); }
    if (state.learn === 'log') renderLog();
    if (state.learn === 'test') renderTests();
  }

  const NOTE_MATCH = {
    grip: ['握拍','内旋','发力','架拍','挥拍','引拍','鞭打','转体'],
    clear: ['高远'],
    smash: ['杀球','重杀','点杀','劈杀','突击'],
    drop: ['吊球','轻吊','劈吊','滑板'],
    net: ['网前','放网','挑球','搓球','勾球','扑球','封网','推球'],
    backhand: ['反手'],
    footwork: ['步法','步伐','启动','跨步','回动','并步','垫步','蹬转','米字'],
    serve: ['发球','接发'],
    defense: ['防守','平抽','接杀','挡网','抽挡'],
    doubles: ['双打','轮转'],
    singles: ['单打','拉吊','调动'],
    fitness: ['体能','力量','核心','热身','拉伸','恢复','防伤','增肌']
  };

  function notesOf(id){
    const a = techNotes[id];
    return Array.isArray(a) ? a : [];
  }
  function openNotes(id){ return notesOf(id).filter(n => !n.fixed); }
  function fmtNoteTime(ts){
    const d = new Date(ts);
    if (isNaN(d)) return '';
    const now = new Date();
    const same = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    if (same) return `今天 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return `${d.getFullYear()}.${d.getMonth()+1}.${d.getDate()}`;
  }
  function addTechNote(techId, text){
    const clean = String(text || '').trim().slice(0, 500);
    if (!clean) return false;
    const list = notesOf(techId).slice();
    list.unshift({ id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), text: clean, ts: Date.now(), fixed: false });
    techNotes[techId] = list;
    saveNotes();
    return true;
  }
  function toggleTechNote(techId, noteId){
    const list = notesOf(techId);
    const n = list.find(x => x.id === noteId);
    if (!n) return;
    n.fixed = !n.fixed;
    techNotes[techId] = list;
    saveNotes();
  }
  function delTechNote(techId, noteId){
    techNotes[techId] = notesOf(techId).filter(x => x.id !== noteId);
    saveNotes();
  }
  function techNotesHTML(t){
    const list = notesOf(t.id);
    const open = list.filter(n => !n.fixed).length;
    const items = list.length ? list.map(n => `
      <div class="note-item ${n.fixed ? 'fixed' : ''}">
        <div class="note-meta">
          <span>${esc(fmtNoteTime(n.ts))}${n.fixed ? ' · 已改正' : ' · 待改'}</span>
          <span class="note-tools">
            <button class="note-mini" data-note-fix="${t.id}@${esc(n.id)}">${n.fixed ? '改回待改' : '✓ 已改正'}</button>
            <button class="note-mini danger" data-note-del="${t.id}@${esc(n.id)}">删除</button>
          </span>
        </div>
        <div class="note-text">${esc(n.text)}</div>
      </div>`).join('') : '<p class="muted" style="margin:2px 0 8px">还没有笔记。学到不对的地方就记一句，下次练之前先看一眼。</p>';
    return `
      <div class="card note-box">
        <h3>📝 我的提醒 <span class="note-count">${open} 条待改 · 共 ${list.length} 条</span></h3>
        <div class="note-list">${items}</div>
        <textarea id="techNoteInput" class="note-input" rows="2" maxlength="500" placeholder="哪里不对？下次怎么提醒自己？例：引拍时拍头没沉到背后；击球点偏后"></textarea>
        <div class="note-actions">
          <button class="btn primary" data-note-add="${t.id}">记下来</button>
          <span class="muted">只存在本机浏览器</span>
        </div>
      </div>`;
  }
  function notesDigestHTML(){
    const open = [];
    CONTENT.techniques.forEach(t => openNotes(t.id).forEach(n => open.push({ tech: t, note: n })));
    if (!open.length) return '';
    open.sort((a, b) => (b.note.ts || 0) - (a.note.ts || 0));
    const shown = open.slice(0, 6);
    return `<div class="card note-digest">
      <h3>📝 待改提醒（${open.length}）</h3>
      ${shown.map(x => `<button class="digest-item" data-tech="${esc(x.tech.id)}">
        <span class="digest-tech">${esc(x.tech.icon)} ${esc(x.tech.name)}</span>
        <span class="digest-text">${esc(x.note.text)}</span>
      </button>`).join('')}
      ${open.length > shown.length ? `<p class="muted">还有 ${open.length - shown.length} 条，点进对应技术查看。</p>` : ''}
    </div>`;
  }
  function todayNotesHTML(day){
    const task = String(day.task || '');
    const hits = [];
    CONTENT.techniques.forEach(t => {
      const kws = NOTE_MATCH[t.id] || [];
      if (!kws.some(k => task.includes(k))) return;
      openNotes(t.id).forEach(n => hits.push({ tech: t, note: n }));
    });
    if (!hits.length) return '';
    return `<div class="card note-today">
      <h3>📝 今天练之前看一眼</h3>
      ${hits.slice(0, 4).map(x => `<button class="digest-item" data-tech="${esc(x.tech.id)}">
        <span class="digest-tech">${esc(x.tech.icon)} ${esc(x.tech.name)}</span>
        <span class="digest-text">${esc(x.note.text)}</span>
      </button>`).join('')}
    </div>`;
  }

  function renderTech(){
    if (state.techId && TECH_BY_ID.has(state.techId)) {
      const t = TECH_BY_ID.get(state.techId);
      const drills = t.drills || [];
      $('#learn-tech').innerHTML = `
        <button class="btn ghost back-btn" data-tech-back>← 返回技术库</button>
        <div class="card tech-detail">
          <div class="tech-title">
            <span class="ticon">${esc(t.icon)}</span>
            <div><h2>${esc(t.name)}</h2><div class="sub">${esc(t.tagline)}</div></div>
          </div>
          <p class="muted" style="margin:12px 0 0">${esc(t.goal)}</p>
          ${techNotesHTML(t)}
          <div class="section"><h4>关键要点</h4><ul>${t.keyPoints.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>
          <div class="section"><h4>常见错误</h4><ul>${t.errors.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>
          <div class="section"><h4>三个口令</h4>${t.cues.map(x=>`<span class="cue">${esc(x)}</span>`).join('')}</div>
          <div class="section"><h4>自检标准</h4><ul>${t.checks.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>
          <div class="section"><h4>对应练习（${drills.length}）</h4>
            ${drills.map(d=>`<div class="mini-drill"><b>${esc(d.name)}</b><span>${esc(d.mode)} · ${esc(d.sets)}</span></div>`).join('')}
          </div>
          <div class="section"><h4>对应视频</h4>${videoButtons(t.videos || [])}</div>
        </div>`;
      return;
    }
    const cards = CONTENT.techniques.map(t => {
      const n = openNotes(t.id).length;
      return `
      <button class="tech-card" data-tech="${t.id}">
        <span class="ticon">${esc(t.icon)}</span>
        <h3>${esc(t.name)}</h3>
        <p>${esc(t.tagline)}</p>
        <span class="tcount">${t.keyPoints.length} 要点 · ${(t.drills||[]).length} 练习 · ${(t.videos||[]).length} 视频</span>
        ${n ? `<span class="tnote">📝 ${n} 条待改</span>` : ''}
      </button>`;
    }).join('');
    $('#learn-tech').innerHTML = `${notesDigestHTML()}<div class="tech-grid">${cards}</div>`;
  }

  function renderDrillChips(){
    const cats = [{id:'全部',name:'全部'}].concat(CONTENT.techniques.map(t => ({id:t.id,name:t.icon+' '+t.name})));
    $('#drillCatChips').innerHTML = cats.map(c => `<button class="chip ${state.drillCat===c.id?'active':''}" data-drillcat="${c.id}">${esc(c.name)}</button>`).join('');
    const modes = ['全部', ...new Set(CONTENT.drills.map(d => d.mode))];
    $('#drillModeChips').innerHTML = modes.map(m => `<button class="chip ${state.drillMode===m?'active':''}" data-drillmode="${esc(m)}">${esc(m)}</button>`).join('');
  }

  function renderDrills(){
    let list = CONTENT.drills.slice();
    if (state.drillCat !== '全部') list = list.filter(d => d.cat === state.drillCat);
    if (state.drillMode !== '全部') list = list.filter(d => d.mode === state.drillMode);
    if (!list.length) { $('#drillList').innerHTML = '<div class="empty">没有匹配的练习。</div>'; return; }
    $('#drillList').innerHTML = `<p class="muted">共 ${list.length} 个练习</p>` + list.map(d => `
      <details class="drill-card">
        <summary>
          <div><div class="dname">${esc(d.name)}</div><div class="dmeta">${esc(techName(d.cat))} · ${esc(d.mode)} · ${levelStars(d.level)}</div></div>
          <div class="dtime">${esc(d.sets)}</div>
        </summary>
        <div class="drill-body">
          <p>${esc(d.purpose)}</p>
          <ol>${d.steps.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>
          <div class="cue">口令：${esc(d.cue)}</div>
          <div class="mistake">常见错误：${esc(d.mistake)}</div>
        </div>
      </details>`).join('');
  }


  function loadChartHTML(){
    const base = parseDate(weekKey(todayKey()));
    const items = [];
    for (let i = 7; i >= 0; i--) {
      const start = new Date(base); start.setDate(base.getDate() - i*7);
      const end = new Date(start); end.setDate(start.getDate() + 7);
      const sKey = fmtDate(start), eKey = fmtDate(end);
      const mins = logs.filter(l => l.date >= sKey && l.date < eKey).reduce((a,b)=>a+(Number(b.duration)||0),0);
      items.push({label:`${start.getMonth()+1}/${start.getDate()}`, mins});
    }
    const max = Math.max(1, ...items.map(x=>x.mins));
    return `<div class="load-chart">${items.map(x=>`<div class="load-col"><div class="load-bar-wrap"><div class="load-bar" style="height:${Math.max(2, Math.round(x.mins/max*100))}%"></div></div><span>${x.label}</span><b>${x.mins}</b></div>`).join('')}</div>`;
  }

  function renderLog(){
    const totalMin = logs.reduce((a,b)=>a + (Number(b.duration)||0), 0);
    const avgRpe = logs.length ? (logs.reduce((a,b)=>a + (Number(b.rpe)||0), 0) / logs.length).toFixed(1) : '0';
    const painDays = logs.filter(l => Number(l.pain) >= 3).length;
    const recent = logs.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0, 12);
    const techChecks = CONTENT.techniques.map(t => `<label class="check-pill"><input type="checkbox" name="logTech" value="${esc(t.name)}"><span>${esc(t.icon)} ${esc(t.name)}</span></label>`).join('');
    $('#learn-log').innerHTML = `
      <div class="stat-grid">
        <div class="stat-box"><b>${logs.length}</b><span>训练次数</span></div>
        <div class="stat-box"><b>${totalMin}</b><span>总分钟</span></div>
        <div class="stat-box"><b>${avgRpe}</b><span>平均 RPE</span></div>
        <div class="stat-box"><b>${painDays}</b><span>疼痛≥3 次数</span></div>
      </div>
      <div class="card"><h3>近 8 周训练量（分钟）</h3>${loadChartHTML()}</div>
      <form id="logForm" class="card">
        <h3>记录一次训练</h3>
        <div class="log-form">
          <div class="field"><label>日期</label><input type="date" id="logDate" value="${todayKey()}" required></div>
          <div class="field"><label>类型</label><select id="logType">
            <option>多球</option><option>实战</option><option>体能</option><option>空挥/步法</option><option>教练课</option><option>比赛</option>
          </select></div>
          <div class="field"><label>时长（分钟）</label><input type="number" id="logDuration" value="90" min="10" max="300" required></div>
          <div class="field"><label>强度 RPE <b id="rpeVal">6</b> / 10</label><input type="range" id="logRpe" min="1" max="10" value="6"></div>
          <div class="field"><label>疼痛 <b id="painVal">0</b> / 10</label><input type="range" id="logPain" min="0" max="10" value="0"></div>
          <div class="field"><label>练了什么</label><div class="check-grid">${techChecks}</div></div>
          <div class="field"><label>备注（今天最明显的问题/进步）</label><textarea id="logNotes" placeholder="例如：高远球击球点偏低；反手过渡直线 7/10。"></textarea></div>
          <button class="btn primary block" type="submit">保存日志</button>
        </div>
      </form>
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <h3 style="margin:0">最近记录</h3>
          <div><button class="btn ghost" id="exportLogBtn">导出 CSV</button> <button class="btn danger" id="clearLogBtn">清空</button></div>
        </div>
        ${recent.length ? recent.map(l => `<div class="log-item"><b>${esc(l.date)} · ${esc(l.type)} · ${l.duration} 分钟</b><br>RPE ${l.rpe}/10 · 疼痛 ${l.pain}/10${l.techniques && l.techniques.length ? ' · '+esc(l.techniques.join('、')) : ''}${l.notes ? '<br>'+esc(l.notes) : ''}</div>`).join('') : '<div class="log-empty">还没有记录。每次训练后花 30 秒填一行。</div>'}
      </div>`;
    const form = $('#logForm');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const techniques = [...form.querySelectorAll('input[name="logTech"]:checked')].map(x => x.value);
      logs.push({
        id: Date.now(),
        date: $('#logDate').value,
        type: $('#logType').value,
        duration: Number($('#logDuration').value),
        rpe: Number($('#logRpe').value),
        pain: Number($('#logPain').value),
        techniques,
        notes: $('#logNotes').value.trim()
      });
      saveLogs(); renderLog(); toast('日志已保存');
    });
    $('#logRpe').addEventListener('input', e => $('#rpeVal').textContent = e.target.value);
    $('#logPain').addEventListener('input', e => $('#painVal').textContent = e.target.value);
    $('#exportLogBtn').addEventListener('click', exportLogsCSV);
    $('#clearLogBtn').addEventListener('click', () => {
      if (confirm('清空所有训练日志？')) { logs = []; saveLogs(); renderLog(); toast('日志已清空'); }
    });
  }

  function exportLogsCSV(){
    if (!logs.length) { toast('还没有日志'); return; }
    const head = ['日期','类型','时长(分钟)','RPE','疼痛','技术','备注'];
    const rows = logs.map(l => [l.date,l.type,l.duration,l.rpe,l.pain,(l.techniques||[]).join('、'),l.notes||'']);
    const csv = [head, ...rows].map(r => r.map(x => `"${String(x??'').replace(/"/g,'""')}"`).join(',')).join('\n');
    const blob = new Blob(['\ufeff'+csv], {type:'text/csv;charset=utf-8'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'badminton-log.csv'; a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
  }


  function radarHTML(){
    const axes = [
      {id:'t1',label:'高远'},{id:'t3',label:'反手'},{id:'t4',label:'杀球'},
      {id:'t5',label:'吊球'},{id:'t6',label:'网前'},{id:'t8',label:'步伐'}
    ];
    const cx=150, cy=120, r=82, n=axes.length;
    const pt=(i,scale)=>{const a=-Math.PI/2+i*2*Math.PI/n; return [cx+Math.cos(a)*r*scale, cy+Math.sin(a)*r*scale];};
    const grid=(scale)=>{const ps=axes.map((_,i)=>pt(i,scale).map(x=>x.toFixed(1)).join(',')).join(' '); return `<polygon points="${ps}" fill="none" stroke="#ffffff18" stroke-width="1"/>`;};
    const val=(id)=>{const l=tests[id]?.level; return l==='L3'?1:l==='L2'?0.68:l==='L1'?0.36:0;};
    const ps=axes.map((a,i)=>{const [x,y]=pt(i,val(a.id));return `${x.toFixed(1)},${y.toFixed(1)}`;}).join(' ');
    const labels=axes.map((a,i)=>{const [x,y]=pt(i,1.24);return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="#8b98a8" font-size="11" text-anchor="middle" dominant-baseline="middle">${a.label}</text>`;}).join('');
    return `<svg class="radar" viewBox="0 0 300 245" role="img" aria-label="六项技术自测雷达图">
      ${[0.33,0.66,1].map(grid).join('')}
      ${axes.map((_,i)=>{const [x,y]=pt(i,1);return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#ffffff12"/>`;}).join('')}
      <polygon points="${ps}" fill="#22c55e33" stroke="#22c55e" stroke-width="2"/>
      ${labels}
    </svg>`;
  }

  function renderTestStats(){
    const vals = Object.values(tests);
    const l1 = vals.filter(x=>x.level==='L1').length;
    const l2 = vals.filter(x=>x.level==='L2').length;
    const l3 = vals.filter(x=>x.level==='L3').length;
    const el = $('#testStats');
    if (el) el.innerHTML = `<div class="stat-grid">
      <div class="stat-box"><b>${vals.length}</b><span>已测项目</span></div>
      <div class="stat-box"><b>${l3}</b><span>L3 达标</span></div>
      <div class="stat-box"><b>${l2}</b><span>L2 达标</span></div>
      <div class="stat-box"><b>${l1}</b><span>L1 达标</span></div>
    </div>`;
  }

  function renderTests(){
    const cards = CONTENT.tests.map(t => {
      const saved = tests[t.id] || {};
      return `<div class="card test-card" data-test-card="${t.id}">
        <div class="test-head"><div class="test-name">${esc(t.name)}</div><span class="badge ${saved.level?'':'gray'}">${saved.level || '未测'}</span></div>
        <div class="test-how">${esc(t.how)}</div>
        <div class="test-targets">
          <div><b>L1</b>${esc(t.target.L1)}</div>
          <div><b>L2</b>${esc(t.target.L2)}</div>
          <div><b>L3</b>${esc(t.target.L3)}</div>
        </div>
        <div class="test-input-row">
          <input data-test-actual="${t.id}" placeholder="实际成绩，例如 14 个" value="${esc(saved.actual||'')}">
          <select data-test-level="${t.id}">
            <option value="">等级</option>
            <option value="L1" ${saved.level==='L1'?'selected':''}>L1</option>
            <option value="L2" ${saved.level==='L2'?'selected':''}>L2</option>
            <option value="L3" ${saved.level==='L3'?'selected':''}>L3</option>
          </select>
        </div>
      </div>`;
    }).join('');
    $('#learn-test').innerHTML = `<div id="testStats"></div>
      <div class="card" style="padding:8px 10px"><h3 style="margin:6px 6px 0">技术雷达</h3>${radarHTML()}</div>
      <p class="muted">每 4 周测 2–3 项。L1 基础 / L2 基本 / L3 进阶。</p>
      ${cards}
      <button class="btn danger block" id="clearTestBtn" style="margin:16px 0">清空自测记录</button>`;
    renderTestStats();
    $('#clearTestBtn').addEventListener('click', () => {
      if (confirm('清空所有自测记录？')) { tests = {}; saveTests(); renderTests(); toast('自测记录已清空'); }
    });
  }


  function weekKey(dateStr){
    const d = parseDate(dateStr);
    const day = (d.getDay() + 6) % 7;
    const mon = new Date(d);
    mon.setDate(d.getDate() - day);
    return fmtDate(mon);
  }
  function lastNDates(n){
    const out = [];
    const base = parseDate(todayKey());
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      out.push(fmtDate(d));
    }
    return out;
  }
  function contactDone(date){ return isDone(date) || minDays.has(date); }
  function contactStreak(){
    const dates = ALL_DAYS.map(d => d.date);
    const today = todayKey();
    let idx = dates.indexOf(today);
    if (idx < 0 || !contactDone(today)) idx -= 1;
    let n = 0;
    for (let i = idx; i >= 0; i--) {
      if (contactDone(dates[i])) n++; else break;
    }
    return n;
  }
  function sleepMinutes(bed, wake){
    if (!bed || !wake) return 0;
    const [bh,bm] = bed.split(':').map(Number);
    const [wh,wm] = wake.split(':').map(Number);
    let b = bh*60 + bm, w = wh*60 + wm;
    if (w <= b) w += 1440;
    return w - b;
  }
  function fmtHM(mins){
    const h = Math.floor(mins/60), m = mins%60;
    return `${h}h ${String(m).padStart(2,'0')}m`;
  }
  function copyText(text){
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(()=>toast('已复制')).catch(()=>toast('复制失败'));
    } else {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('已复制'); } catch { toast('复制失败'); }
      ta.remove();
    }
  }

  function renderDaily(){
    $$('.subtab[data-daily]').forEach(b => b.classList.toggle('active', b.dataset.daily === state.daily));
    $('#daily-habit').classList.toggle('hidden', state.daily !== 'habit');
    $('#daily-recovery').classList.toggle('hidden', state.daily !== 'recovery');
    if (state.daily === 'habit') renderHabit();
    if (state.daily === 'recovery') renderRecovery();
  }

  function renderHabit(){
    const today = todayKey();
    const days = lastNDates(30);
    const fullCount = ALL_DAYS.filter(d => isDone(d.date)).length;
    const minCount = minDays.size;
    const streak = contactStreak();
    const wk = weekKey(today);
    const weekFull = ALL_DAYS.filter(d => d.date >= wk && d.date <= today && isDone(d.date)).length;
    const weekMin = [...minDays].filter(d => d >= wk && d <= today).length;
    const weekCourt = ALL_DAYS.filter(d => d.date >= wk && d.date <= today && d.type.startsWith('场地') && isDone(d.date)).length;
    const cells = days.map(d => {
      const dt = parseDate(d);
      const cls = isDone(d) ? 'full' : (minDays.has(d) ? 'min' : '');
      return `<div class="habit-cell ${cls} ${d===today?'today':''}" title="${d}">${dt.getDate()}</div>`;
    }).join('');
    const ifRows = [0,1,2].map(i => {
      const v = ifThen[i] || {};
      return `<div class="ifthen-row"><input data-if-cue="${i}" placeholder="如果……（例如：吃完晚饭）" value="${esc(v.cue||'')}"><input data-if-action="${i}" placeholder="那么……（例如：空挥 10 分钟）" value="${esc(v.action||'')}"></div>`;
    }).join('');
    const rv = reviews[wk] || {};
    const msg = `本周羽毛球：完整完成 ${weekFull} 天（其中场地 ${weekCourt} 次），最低版本 ${weekMin} 次；当前连续接触 ${streak} 天。下周目标：______。`;
    $('#daily-habit').innerHTML = `
      <div class="stat-grid">
        <div class="stat-box"><b>${fullCount}</b><span>完整完成</span></div>
        <div class="stat-box"><b>${minCount}</b><span>最低版本</span></div>
        <div class="stat-box"><b>${streak}</b><span>连续接触天数</span></div>
        <div class="stat-box"><b>${weekFull + weekMin}</b><span>本周接触</span></div>
      </div>
      <div class="card">
        <h3>最近 30 天</h3>
        <div class="habit-grid">${cells}</div>
        <div class="habit-legend"><span><i class="full"></i>完整完成</span><span><i class="min"></i>最低版本</span><span><i class="rest"></i>未接触</span></div>
        <p class="muted" style="margin-top:10px">“最低版本”= 空挥 3 分钟 + 步法 3 分钟 + 拉伸 4 分钟。累的时候做这个，保住链条。</p>
      </div>
      <div class="card">
        <h3>今天的最低版本</h3>
        <p class="muted">不想练/太累/太晚，就做 10 分钟。做完点下面；它不算完整训练，但算“今天没断”。</p>
        <button class="btn ${minDays.has(today)||isDone(today)?'primary done':'primary'}" data-min="${today}">${minDays.has(today)||isDone(today)?'✓ 今天已接触':'我完成了最低版本'}</button>
      </div>
      <div class="card">
        <h3>今天只有 30/60 分钟？</h3>
        <div class="meal-card"><b>10 分钟（最低版本）</b>：空挥 3 分钟 + 步法 3 分钟 + 拉伸 4 分钟。</div>
        <div class="meal-card"><b>30 分钟</b>：热身 5 + 技术空挥 10 + 步法 10 + 拉伸 5。</div>
        <div class="meal-card"><b>60 分钟</b>：热身 8 + 技术 15 + 多球/对拉 25 + 实战 7 + 拉伸 5。</div>
        <div class="meal-card"><b>90 分钟</b>：热身 10 + 技术 15 + 多球 35 + 实战 20 + 拉伸 10。</div>
      </div>
      <div class="card">
        <h3>If–Then 计划</h3>
        <p class="muted">提前决定，别临场挣扎。写 3 条你最常用的。</p>
        ${ifRows}
        <button class="btn ghost" id="saveIfThen">保存 If–Then</button>
      </div>
      <div class="card">
        <h3>本周复盘（${wk}）</h3>
        <div class="review-q"><label>1. 本周哪一次训练最有效？为什么？</label><textarea data-review="q1">${esc(rv.q1||'')}</textarea></div>
        <div class="review-q"><label>2. 最大的阻碍是什么？</label><textarea data-review="q2">${esc(rv.q2||'')}</textarea></div>
        <div class="review-q"><label>3. 下周只改哪一件事？</label><textarea data-review="q3">${esc(rv.q3||'')}</textarea></div>
        <button class="btn primary" id="saveReview">保存本周复盘</button>
      </div>
      <div class="card">
        <h3>绝不连续缺席两次</h3>
        <div class="quote-card">可以漏一天，但不能漏两天。第二天不管多累，都做最低版本。漏一天是生活，漏两天是新习惯的开始。</div>
      </div>
      <div class="card">
        <h3>问责消息模板</h3>
        <p class="muted">每周日发给搭档/教练/朋友，复制即可。</p>
        <div class="quote-card" id="accountabilityMsg">${esc(msg)}</div>
        <button class="btn ghost" id="copyAccountability" style="margin-top:8px">复制消息</button>
      </div>`;
    const saveIf = $('#saveIfThen');
    saveIf.addEventListener('click', () => {
      const obj = {};
      [0,1,2].forEach(i => {
        obj[i] = {
          cue: $(`[data-if-cue="${i}"]`).value.trim(),
          action: $(`[data-if-action="${i}"]`).value.trim()
        };
      });
      ifThen = obj; saveIfThen(); toast('If–Then 已保存');
    });
    $('#saveReview').addEventListener('click', () => {
      reviews[wk] = {
        q1: $('[data-review="q1"]').value.trim(),
        q2: $('[data-review="q2"]').value.trim(),
        q3: $('[data-review="q3"]').value.trim(),
        date: today
      };
      saveReviews(); toast('复盘已保存');
    });
    $('#copyAccountability').addEventListener('click', () => copyText($('#accountabilityMsg').textContent));
  }

  function renderRecovery(){
    const today = todayKey();
    const recent = sleepLogs.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,7);
    const avgMin = recent.length ? Math.round(recent.reduce((a,b)=>a+sleepMinutes(b.bed,b.wake),0)/recent.length) : 0;
    const avgQ = recent.length ? (recent.reduce((a,b)=>a+(Number(b.quality)||0),0)/recent.length).toFixed(1) : '0';
    const caffeineOk = recent.filter(x => x.lastCaffeine && x.lastCaffeine <= '14:00').length;
    const checks = recoveryChecks[today] || [];
    const items = [
      '明天同一时间起床（周末误差 ≤ 1 小时）',
      '14:00 后不喝咖啡/浓茶/能量饮料',
      '晚饭后散步 10 分钟',
      '睡前 60 分钟调暗灯光/屏幕',
      '睡前写 3 行：明天最重要的事'
    ];
    const checkHTML = items.map((x,i)=>`<label><input type="checkbox" data-recovery-check="${i}" ${checks[i]?'checked':''}><span>${esc(x)}</span></label>`).join('');
    const recentHTML = recent.length ? recent.map(x=>{
      const mins = sleepMinutes(x.bed,x.wake);
      return `<div class="sleep-row"><div><b>${esc(x.date)}</b> · ${esc(x.bed)}–${esc(x.wake)} · ${fmtHM(mins)}<br><span>质量 ${x.quality}/5 · 咖啡 ${x.caffeine||0} 杯 · 最后 ${esc(x.lastCaffeine||'-')} · 屏幕 ${x.screens||0} 分钟</span></div></div>`;
    }).join('') : '<div class="log-empty">还没有睡眠记录。今晚开始记一行。</div>';
    $('#daily-recovery').innerHTML = `
      <div class="stat-grid">
        <div class="stat-box"><b>${avgMin?fmtHM(avgMin):'-'}</b><span>近 7 次平均睡眠</span></div>
        <div class="stat-box"><b>${avgQ}</b><span>平均睡眠质量</span></div>
        <div class="stat-box"><b>${caffeineOk}/${recent.length}</b><span>14:00 前最后一杯</span></div>
        <div class="stat-box"><b>${sleepLogs.length}</b><span>累计记录</span></div>
      </div>
      <div class="card">
        <h3>你的基线</h3>
        <p class="muted">23:00 上床 / 7:30 起床（8.5 小时）；晚餐 18:00 食堂；咖啡 3–4 次/周，最后一口通常 15:00。</p>
        <div class="meal-card"><b>先不改上床时间</b>：你的睡眠时长够，先改“22:00 计划加餐 + 22:30 关厨房”，别硬逼自己更早睡。</div>
        <div class="meal-card"><b>咖啡</b>：先试 14:30 截止 2 周；如果睡眠质量 ≤3 或入睡 >20 分钟，再提前到 14:00。</div>
      </div>
      <div class="card">
        <h3>23:00 饿了怎么办</h3>
        <div class="meal-card"><b>先判断</b>：真饿、口渴、还是习惯？先喝水 200–300ml，等 10 分钟。</div>
        <div class="meal-card"><b>计划加餐</b>：22:00 吃 150–200 kcal，蛋白+碳水：无糖酸奶+半根香蕉 / 牛奶+全麦面包 / 酸奶+坚果。</div>
        <div class="meal-card"><b>关厨房</b>：22:30 刷牙，之后不再进食；避免 23:00 吃完立刻躺下。</div>
      </div>
      <div class="card">
        <h3>今晚 5 件事</h3>
        <div class="recovery-check">${checkHTML}</div>
        <p class="muted">不用全做；先挑 2 件，连续做 7 天。</p>
      </div>
      <div class="card">
        <h3>记录睡眠</h3>
        <div class="log-form">
          <div class="field"><label>日期</label><input type="date" id="sleepDate" value="${today}"></div>
          <div class="field"><label>上床时间</label><input type="time" id="sleepBed" value="23:00"></div>
          <div class="field"><label>起床时间</label><input type="time" id="sleepWake" value="07:30"></div>
          <div class="field"><label>睡眠质量（1–5）</label><select id="sleepQuality"><option>1</option><option>2</option><option selected>3</option><option>4</option><option>5</option></select></div>
          <div class="field"><label>咖啡/茶（杯）</label><input type="number" id="sleepCaffeine" value="1" min="0" max="10"></div>
          <div class="field"><label>最后一杯咖啡时间</label><input type="time" id="sleepLastCaffeine" value="15:00"></div>
          <div class="field"><label>睡前屏幕（分钟）</label><input type="number" id="sleepScreens" value="60" min="0" max="600"></div>
          <div class="field"><label>备注</label><textarea id="sleepNotes" placeholder="例如：夜醒 2 次；睡前刷手机 1 小时。"></textarea></div>
          <button class="btn primary block" id="saveSleep">保存睡眠记录</button>
        </div>
      </div>
      <div class="card">
        <h3>最近 7 次</h3>
        ${recentHTML}
      </div>
      <div class="card">
        <h3>吃的默认选项</h3>
        <div class="meal-card"><b>训练日</b>：早餐蛋白+碳水；训练前 1–2h 香蕉/面包；训练后 30–60min 蛋白+碳水；晚餐蔬菜+蛋白+适量主食。</div>
        <div class="meal-card"><b>休息日</b>：三餐正常，每餐 20–30g 蛋白；少油炸/含糖饮料；蔬菜 300–500g。</div>
        <div class="meal-card"><b>加班日</b>：无糖酸奶+饭团+香蕉；或鸡胸沙拉+全麦面包；不要只吃饼干/奶茶当一餐。</div>
      </div>
      <div class="card">
        <h3>4 周睡眠实验</h3>
        <p class="muted">第 1 周只记录；第 2 周固定起床+早上见光；第 3 周咖啡因 14:00 截止；第 4 周睡前脑内清空。每周只改 1 件。</p>
      </div>
      <div class="card">
        <h3>什么时候该看医生</h3>
        <p class="muted">严重打鼾/憋醒、白天极度嗜睡、持续失眠 >3 个月、夜间胸痛/心悸/呼吸困难、训练后关节肿胀疼痛 >1 周。不要只靠意志力。</p>
      </div>`;
    const saveBtn = $('#saveSleep');
    saveBtn.addEventListener('click', () => {
      const entry = {
        id: Date.now(),
        date: $('#sleepDate').value,
        bed: $('#sleepBed').value,
        wake: $('#sleepWake').value,
        quality: Number($('#sleepQuality').value),
        caffeine: Number($('#sleepCaffeine').value),
        lastCaffeine: $('#sleepLastCaffeine').value,
        screens: Number($('#sleepScreens').value),
        notes: $('#sleepNotes').value.trim()
      };
      const idx = sleepLogs.findIndex(x => x.date === entry.date);
      if (idx >= 0) sleepLogs[idx] = entry; else sleepLogs.push(entry);
      saveSleep(); renderRecovery(); toast('睡眠记录已保存');
    });
    $$('[data-recovery-check]').forEach(cb => {
      cb.addEventListener('change', () => {
        const arr = [...$$('[data-recovery-check]')].map(x => x.checked);
        recoveryChecks[today] = arr; saveRecovery();
      });
    });
  }

  function setView(view){
    state.view = view;
    $$('.view').forEach(v => v.classList.add('hidden'));
    const el = $('#view-' + view);
    if (el) el.classList.remove('hidden');
    $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === view));
    if (view === 'today') renderToday();
    if (view === 'month') renderMonth();
    if (view === 'learn') renderLearn();
    if (view === 'daily') renderDaily();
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
    document.addEventListener('keydown', (e) => {
      if (e.target && e.target.id === 'techNoteInput' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        const btn = $('[data-note-add]');
        if (btn) btn.click();
      }
    });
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
      const learnBtn = e.target.closest('[data-learn]');
      if (learnBtn) {
        state.learn = learnBtn.dataset.learn;
        state.techId = null;
        renderLearn();
        return;
      }
      const techBtn = e.target.closest('[data-tech]');
      if (techBtn) {
        state.techId = techBtn.dataset.tech;
        state.learn = 'tech';
        renderLearn();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const techBack = e.target.closest('[data-tech-back]');
      if (techBack) {
        state.techId = null;
        renderTech();
        return;
      }
      const noteAdd = e.target.closest('[data-note-add]');
      if (noteAdd) {
        const id = noteAdd.dataset.noteAdd;
        const ta = $('#techNoteInput');
        const text = ta ? ta.value : '';
        if (!String(text).trim()) {
          toast('先写下要提醒自己的话');
          if (ta) ta.focus();
          return;
        }
        addTechNote(id, text);
        renderTech();
        toast('已记下');
        const ta2 = $('#techNoteInput');
        if (ta2) ta2.focus();
        return;
      }
      const noteFix = e.target.closest('[data-note-fix]');
      if (noteFix) {
        const [techId, noteId] = String(noteFix.dataset.noteFix || '').split('@');
        toggleTechNote(techId, noteId);
        renderTech();
        return;
      }
      const noteDel = e.target.closest('[data-note-del]');
      if (noteDel) {
        const [techId, noteId] = String(noteDel.dataset.noteDel || '').split('@');
        delTechNote(techId, noteId);
        renderTech();
        toast('已删除');
        return;
      }
      const catBtn = e.target.closest('[data-drillcat]');
      if (catBtn) {
        state.drillCat = catBtn.dataset.drillcat;
        renderDrillChips();
        renderDrills();
        return;
      }
      const modeBtn = e.target.closest('[data-drillmode]');
      if (modeBtn) {
        state.drillMode = modeBtn.dataset.drillmode;
        renderDrillChips();
        renderDrills();
        return;
      }
      const dailyBtn = e.target.closest('[data-daily]');
      if (dailyBtn) {
        state.daily = dailyBtn.dataset.daily;
        renderDaily();
        return;
      }
      const minBtn = e.target.closest('[data-min]');
      if (minBtn) {
        const d = minBtn.dataset.min;
        if (isDone(d)) { toast('今天已完成完整训练'); return; }
        if (minDays.has(d)) minDays.delete(d); else minDays.add(d);
        saveMin();
        if (state.view === 'today') renderToday();
        if (state.view === 'daily') renderHabit();
        toast(minDays.has(d) ? '最低版本完成，链条保住了' : '已取消最低版本');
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

    document.addEventListener('change', (e) => {
      const actual = e.target.closest('[data-test-actual]');
      const level = e.target.closest('[data-test-level]');
      const el = actual || level;
      if (!el) return;
      const id = el.dataset.testActual || el.dataset.testLevel;
      if (!id) return;
      const card = el.closest('[data-test-card]');
      const a = card.querySelector('[data-test-actual]').value.trim();
      const l = card.querySelector('[data-test-level]').value;
      tests[id] = { actual: a, level: l, date: todayKey() };
      saveTests();
      const badge = card.querySelector('.badge');
      badge.textContent = l || '未测';
      badge.classList.toggle('gray', !l);
      renderTestStats();
      const radar = document.querySelector('.radar');
      if (radar) radar.outerHTML = radarHTML();
    });

    window.addEventListener('online', () => { if (state.view === 'more') renderMore(); toast('已联网'); });
    window.addEventListener('offline', () => { if (state.view === 'more') renderMore(); toast('已离线，使用缓存'); });

    $$('.tab').forEach(t => t.addEventListener('click', () => setView(t.dataset.view)));
  }

  async function init(){
    loadProgress();
    loadLocal();
    try {
      const [planRes, contentRes] = await Promise.all([
        fetch('data/plan.json'),
        fetch('data/content.json')
      ]);
      if (!planRes.ok) throw new Error('plan HTTP ' + planRes.status);
      if (!contentRes.ok) throw new Error('content HTTP ' + contentRes.status);
      DATA = await planRes.json();
      CONTENT = await contentRes.json();
    } catch (e) {
      $('#todayContent').innerHTML = `<div class="card"><h3>数据加载失败</h3><p class="muted">请联网打开一次，或检查 data/plan.json、data/content.json 是否存在。错误：${esc(e.message)}</p></div>`;
      return;
    }
    TECH_BY_ID = new Map(CONTENT.techniques.map(t => [t.id, t]));
    DRILL_BY_ID = new Map(CONTENT.drills.map(d => [d.id, d]));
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
    const qLearn = params.get('learn');
    const qTech = params.get('tech');
    const qDaily = params.get('daily');
    if (['tech','drills','videos','log','test'].includes(qLearn)) state.learn = qLearn;
    if (qTech && TECH_BY_ID.has(qTech)) { state.techId = qTech; state.learn = 'tech'; }
    if (['habit','recovery'].includes(qDaily)) state.daily = qDaily;
    let initialView = qView;
    if (qView === 'videos') { initialView = 'learn'; state.learn = 'videos'; }
    $('#topDate').textContent = fmtCN(new Date());
    bind();
    setView(['today','month','learn','daily','more'].includes(initialView) ? initialView : 'today');

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
