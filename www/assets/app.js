/* ==========================================================================
   副业课程管理 · 中世纪羊皮纸手札版 (Medieval Vellum Codex)
   真实羊皮纸肌理 + 3D 翻书过场 + 学生拖拽归入「潜在/流失」+ 排课拖拽改期 + 报表下钻
   ========================================================================== */
(function () {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const stage = $('#stage');
  const app = $('#app');
  const tabbar = $('#tabbar');
  const layer = $('#sheetLayer');
  const toastEl = $('#toast');
  const snackEl = $('#snack');
  const screenEl = $('.device-screen');
  const pageTurnStage = $('#pageTurnStage');
  const stuDropDock = $('#stuDropDock');
  const fileInput = $('#importFileInput');

  const params = new URLSearchParams(location.search);
  const savedStyle = localStorage.getItem('teach_codex_style_v2') || 's1';
  const todayStr = DB.today.date;
  const todayMonth = todayStr.slice(0, 7);
  const todayDayIdx = Math.max(0, Number(todayStr.slice(8, 10)) - 1);
  const todayWeekMon = DB.getMonday(todayStr);
  const todayWeekDayIdx = (new Date(todayStr + 'T00:00:00').getDay() + 6) % 7;

  const S = {
    tab: ['students', 'schedule', 'reports', 'settings'].includes(params.get('tab')) ? params.get('tab') : 'students',
    style: ['s1', 's3', 's2'].includes(params.get('style')) ? params.get('style') : (['s1', 's3', 's2'].includes(savedStyle) ? savedStyle : 's1'),
    day: todayWeekDayIdx,
    weekStart: todayWeekMon,
    filter: 'all',
    agencyFilter: 'all',
    q: '',
    sview: params.get('sview') === 'week' ? 'week' : 'month',
    mday: todayDayIdx,
    mmonth: DB.monthKeys.includes(todayMonth) ? todayMonth : (DB.monthKeys[DB.monthKeys.length - 1] || '2026-11'),
    rmonth: DB.monthKeys.includes(params.get('rmonth')) ? params.get('rmonth') : (DB.monthKeys.includes(todayMonth) ? todayMonth : '2026-11'),
    importStrategy: 'merge'
  };

  const sbTimeEl = $('#sbTime');
  if (sbTimeEl) {
    const now = new Date();
    sbTimeEl.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }

  const STYLES = [
    { id: 's1', name: 'S1 · 水墨远山 Ink & Xuan', note: '远山烟灰底色配净白宣纸卡片，分区一目了然', colors: ['#e6e4dc', '#fcfbf9', '#1f363d', '#b03528'] },
    { id: 's3', name: 'S2 · 竹韵青宣 Bamboo Xuan', note: '苍葭竹青配白宣卡片，温润护眼', colors: ['#dfe6e1', '#fbfdfc', '#1c4538', '#256649'] },
    { id: 's2', name: 'S3 · 松烟夜墨 Sumi Night', note: '暗夜玄墨配暖金点缀，夜间查账护眼', colors: ['#121518', '#20252a', '#cfa361', '#58a680'] }
  ];

  const MODES = [
    { id: 'real', name: '真实线上备份', note: '40位学生 · 149节课 · 8家机构' },
    { id: 'showcase', name: '满课演示样板', note: '高密度排课 · 适合体验全套图表' }
  ];

  const SUBJECT_HINTS = ['Python', '数据结构', '计算机组成原理', '操作系统', 'C语言', '计算机网络', '算法', 'Java', '数据库', 'Linux', '408', '毕设辅导'];

  const ICON = {
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19"/><circle cx="10" cy="8" r="3.2"/><path d="M20 19v-1.4a3.4 3.4 0 0 0-2.6-3.3"/><path d="M15.6 5.2a3.2 3.2 0 0 1 0 5.6"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5"/><path d="M4 19h16"/><rect x="7" y="12" width="3.2" height="5" rx=".5"/><rect x="12.4" y="8" width="3.2" height="9" rx=".5"/><rect x="17.8" y="10" width="3.2" height="7" rx=".5"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.1"/><path d="M19.4 14.2a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V20a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H4a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H10a1.6 1.6 0 0 0 1-1.5V4a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V10a1.6 1.6 0 0 0 1.5 1H20a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="6.4"/><path d="m16 16 4 4"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    down: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="m8 10.5 4 4 4-4"/><path d="M5 19h14"/></svg>',
    up: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14V4"/><path d="m8 7.5 4-4 4 4"/><path d="M5 19h14"/></svg>',
    chev: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    shield: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 5 6v5.5c0 4.2 2.9 7.4 7 9 4.1-1.6 7-4.8 7-9V6l-7-2.5Z"/><path d="m9 12 2 2 4-4"/></svg>',
    phone: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M10.6 18.6h2.8"/></svg>',
    bell: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5h-15S6 13 6 9Z"/><path d="M10 18a2 2 0 0 0 4 0"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="16.5" cy="14.5" r="1.2"/></svg>',
    building: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 8h2M13 8h2M9 12h2M13 12h2M9 16h6"/></svg>',
    edit: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>',
    grip: '<svg viewBox="0 0 16 16" fill="currentColor"><circle cx="5.5" cy="3.5" r="1.3"/><circle cx="10.5" cy="3.5" r="1.3"/><circle cx="5.5" cy="8" r="1.3"/><circle cx="10.5" cy="8" r="1.3"/><circle cx="5.5" cy="12.5" r="1.3"/><circle cx="10.5" cy="12.5" r="1.3"/></svg>'
  };

  const TABS = [
    { id: 'students', name: '名册', roman: '一', icon: 'users' },
    { id: 'schedule', name: '排课', roman: '二', icon: 'cal' },
    { id: 'reports', name: '账册', roman: '三', icon: 'chart' },
    { id: 'settings', name: '设置', roman: '四', icon: 'gear' }
  ];

  const STATUS = {
    active: { text: '在学', cls: 'ok', desc: '正常排课在读' },
    inactive: { text: '未学', cls: 'pause', desc: '暂未排课或已结课' }
  };

  const esc = v => String(v ?? '').replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]));
  const statusPill = s => {
    const key = s === 'active' ? 'active' : 'inactive';
    return `<span class="pill ${STATUS[key].cls}">${STATUS[key].text}</span>`;
  };
  const money = v => '¥' + Math.round(Number(v || 0)).toLocaleString('zh-CN');
  const fmtH = v => String(Math.round((Number(v) || 0) * 100) / 100);
  const pad2 = n => String(n).padStart(2, '0');
  const currentMonth = () => DB.months[S.mmonth] || DB.month;
  const currentWeek = () => DB.buildWeek(S.weekStart);
  const dayByDate = dateStr => {
    if (!dateStr) return null;
    const m = DB.months[dateStr.slice(0, 7)];
    return m ? m.days.find(x => x.date === dateStr) : null;
  };
  const findLessonById = id => {
    const numId = Number(id);
    for (const k of DB.monthKeys) {
      for (const d of DB.months[k].days) {
        const hit = d.lessons.find(l => Number(l.id) === numId);
        if (hit) return { lesson: hit, day: d };
      }
    }
    return null;
  };
  const addEndTime = (t, dur) => {
    const [h, m] = String(t || '15:00').split(':').map(Number);
    const total = h * 60 + m + Number(dur || 60);
    return `${pad2(Math.floor(total / 60) % 24)}:${pad2(total % 60)}`;
  };

  /* ---------- Web Audio 羊皮纸翻书声、火漆印章声与金币声 ---------- */
  let audioCtx = null;
  function playSound(kind) {
    if (!DB.settings.soundEnabled) return;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      if (!audioCtx) audioCtx = new Ctor();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime + 0.01;
      const tone = (freq, start, dur, vol, type = 'sine') => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(vol, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      };
      if (kind === 'coin') {
        tone(1046.5, now, 0.14, 0.11, 'triangle');
        tone(1568, now + 0.075, 0.2, 0.09, 'sine');
      } else if (kind === 'stamp') {
        tone(190, now, 0.09, 0.14, 'triangle');
        tone(587.33, now + 0.05, 0.14, 0.08, 'sine');
      } else if (kind === 'page') {
        // 羊皮纸沙沙翻页声 (Filtered white noise burst)
        const bufSize = Math.floor(audioCtx.sampleRate * 0.18);
        const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufSize) * Math.PI);
        }
        const noise = audioCtx.createBufferSource();
        noise.buffer = buf;
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1100, now);
        filter.Q.setValueAtTime(1.4, now);
        const gain = audioCtx.createGain();
        gain.gain.setValueAtTime(0.055, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        noise.start(now);
      } else {
        tone(659.25, now, 0.11, 0.07, 'sine');
        tone(880, now + 0.06, 0.15, 0.06, 'sine');
      }
    } catch (e) {}
  }

  /* ---------- 3D 羊皮纸翻页过场动效 ---------- */
  function triggerPageTurn(dir = 'next') {
    if (!pageTurnStage) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    playSound('page');
    const leaf = document.createElement('div');
    leaf.className = `page-turn-leaf ${dir === 'prev' ? 'flip-prev' : 'flip-next'}`;
    pageTurnStage.innerHTML = '';
    pageTurnStage.appendChild(leaf);
    setTimeout(() => { leaf.remove(); }, 480);
  }

  function spawnWaxStamp(x, y) {
    if (!screenEl) return;
    const sr = screenEl.getBoundingClientRect();
    const seal = document.createElement('div');
    seal.className = 'wax-stamp-burst';
    seal.style.left = `${x - sr.left}px`;
    seal.style.top = `${y - sr.top}px`;
    screenEl.appendChild(seal);
    setTimeout(() => seal.remove(), 680);
  }

  /* ==========================================================================
     页面一：学生名册 (仅保留「在学 / 未学」两类 + 极简一级卡片)
     ========================================================================== */
  function getStatusCounts() {
    const students = DB.students;
    const active = students.filter(s => s.status === 'active').length;
    return {
      all: students.length,
      active,
      inactive: students.length - active
    };
  }

  function renderStuDropDock(currentStuStatus = '') {
    if (!stuDropDock) return;
    const counts = getStatusCounts();
    const normCur = currentStuStatus === 'active' ? 'active' : 'inactive';
    const cats = [
      ['active', '在学'],
      ['inactive', '未学']
    ];
    stuDropDock.innerHTML = `
      <div class="dock-title">
        <b>拖拽归类（也可拖至顶部机构标签）</b>
        <span>松手即刻变更</span>
      </div>
      <div class="stu-dock-grid">
        ${cats.map(([k, label]) => `
          <div class="stu-dock-slot ${normCur === k ? 'current' : ''}" data-stu-drop-status="${k}">
            <b>${label}</b>
            <small>${counts[k]} 人</small>
          </div>`).join('')}
      </div>`;
  }

  function pageStudents() {
    const students = DB.students;
    const counts = getStatusCounts();

    const chips = [
      ['all', '全部', false],
      ['active', '在学', true],
      ['inactive', '未学', true]
    ].map(([k, n, droppable]) => `
      <button class="chip ${S.filter === k ? 'on' : ''}" data-filter="${k}" ${droppable ? `data-stu-drop-status="${k}"` : ''}>
        <span>${n}</span><i>${counts[k]}</i>
      </button>`).join('');

    const agencyNames = ['all', '自己开发', ...DB.agencies.map(a => a.name)];
    const subChips = agencyNames.map(ag => `
      <button class="sub-chip ${S.agencyFilter === ag ? 'on' : ''}" data-agency-filter="${esc(ag)}" ${ag !== 'all' ? `data-stu-drop-agency="${esc(ag)}"` : ''}>
        ${ag === 'all' ? '全部渠道' : esc(ag)}
      </button>`).join('');

    const rows = students.map(s => {
      const stKey = s.status === 'active' ? 'active' : 'inactive';
      const rightBadge = s.isPrepaid
        ? `<span class="s-amt ${s.prepaidRemainingHours <= 2 ? 'low-hours' : ''}" data-prepaid-stu-detail="${s.id}" title="点击查看预付课时与充值"><b>余 ${fmtH(s.prepaidRemainingHours)}h</b><small>${s.prepaidRemainingHours <= 2 ? '待续课时 ›' : '预付课时 ›'}</small></span>`
        : `<span class="s-amt" data-stu-month-bill="${s.id}" title="点击查看本月课值明细"><b>${s.month ? money(s.month) : '—'}</b><small>${s.month ? '本月 ›' : '无课'}</small></span>`;
      return `
      <div class="student" role="button" tabindex="0" data-stu-id="${s.id}" data-status="${stKey}" data-agency="${esc(s.agency)}" data-search="${esc((s.name + ' ' + s.subject + ' ' + s.agency + ' ' + (s.note || '') + ' ' + (s.school || '')).toLowerCase())}">
        <span class="s-main">
          <span class="s-top"><b>${esc(s.name)}</b>${statusPill(stKey)}</span>
          <span class="s-sub">${esc(s.subject)} · ${s.isPrepaid ? '预付课时' : esc(s.agency)}</span>
        </span>
        <span class="s-right">
          ${rightBadge}
          <span class="stu-drag-handle" data-stu-grip="${s.id}" title="按住拖动归类">${ICON.grip}</span>
        </span>
      </div>`;
    }).join('');

    return `
      <header class="app-head">
        <div class="title-row">
          <h1 class="page-title">名册</h1>
          <span class="title-side">在学 ${counts.active} · 未学 ${counts.inactive}</span>
        </div>
        <div class="search">
          ${ICON.search}
          <input id="stuSearch" placeholder="搜索姓名、科目或机构…" value="${esc(S.q)}">
          ${S.q ? '<button class="search-clear" data-act="clear-search">清空</button>' : ''}
        </div>
        <div class="chips" id="stuFilterChips">${chips}</div>
        <div class="sub-chips">${subChips}</div>
      </header>
      <div class="app-body">
        <div class="page">
          <div class="roster" id="roster">${rows}</div>
        </div>
      </div>
      <button class="fab" data-act="add-student">${ICON.plus} 新增学生</button>`;
  }

  function applyRosterFilter() {
    const q = S.q.trim().toLowerCase();
    let shown = 0;
    $$('#roster .student').forEach(el => {
      const st = el.dataset.status;
      const okFilter = S.filter === 'all' || st === S.filter;
      const okAg = S.agencyFilter === 'all' || el.dataset.agency === S.agencyFilter;
      const okQ = !q || el.dataset.search.includes(q);
      const show = okFilter && okAg && okQ;
      el.style.display = show ? '' : 'none';
      if (show) shown++;
    });
    if (!shown && !$('#roster .empty')) {
      const p = document.createElement('div');
      p.className = 'empty';
      p.textContent = '此卷宗分类下尚无门生，可将其他门生拖入此分类';
      $('#roster')?.appendChild(p);
    } else if (shown) {
      $('#roster .empty')?.remove();
    }
  }

  /* ==========================================================================
     页面二：排课手札 (Schedule & Payroll Calendar)
     ========================================================================== */
  function groupLessonsByPerson(lessons) {
    const map = new Map();
    const agMap = new Map();
    let total = 0;
    let paidTotal = 0;
    let totalMin = 0;
    (lessons || []).forEach(l => {
      const amt = Number(l.amount || 0);
      const dur = Number(l.dur || 60);
      const name = l.name || l.student || '临时学生';
      const agency = l.agency || '自己开发';
      total += amt;
      if (l.paid) paidTotal += amt;
      totalMin += dur;

      let entry = map.get(name);
      if (!entry) {
        const stuObj = DB.students.find(s => s.name === name);
        entry = {
          name,
          studentId: l.student_id || (stuObj ? stuObj.id : null),
          agency,
          subject: l.subject || (stuObj ? stuObj.subject : '课程'),
          amount: 0,
          paidAmount: 0,
          unpaidAmount: 0,
          count: 0,
          minutes: 0,
          lessons: []
        };
        map.set(name, entry);
      }
      entry.amount += amt;
      if (l.paid) entry.paidAmount += amt;
      else entry.unpaidAmount += amt;
      entry.count += 1;
      entry.minutes += dur;
      entry.lessons.push(l);

      agMap.set(agency, (agMap.get(agency) || 0) + amt);
    });

    const people = [...map.values()].sort((a, b) => b.amount - a.amount);
    const maxAmt = people[0]?.amount || 1;
    people.forEach(p => {
      p.pct = Math.round((p.amount / maxAmt) * 100);
      p.share = total ? Math.round((p.amount / total) * 100) : 0;
      p.allPaid = p.amount > 0 && p.unpaidAmount === 0;
    });
    const agencies = [...agMap.entries()]
      .map(([name, amount]) => ({ name, amount, share: total ? Math.round((amount / total) * 100) : 0 }))
      .sort((a, b) => b.amount - a.amount);

    return {
      people,
      agencies,
      total,
      paidTotal,
      unpaidTotal: Math.max(0, total - paidTotal),
      totalHours: +(totalMin / 60).toFixed(1),
      count: (lessons || []).length
    };
  }

  function renderWhoSectionHTML(lessons, opts = {}) {
    const stats = groupLessonsByPerson(lessons);
    if (!stats.people.length) return '';
    const title = opts.title || `按人汇总 (${stats.people.length}人)`;
    const dateKey = opts.dateStr || '';
    const tabKey = opts.tabKey || 'all';

    return `
      <div class="who-section">
        <div class="who-sec-head">
          <b>${esc(title)}</b>
          <span>已收 ${money(stats.paidTotal)} / 待收 ${money(stats.unpaidTotal)}</span>
        </div>
        <div class="who-list">
          ${stats.people.map((p, idx) => {
            const onlyPrepaidOrRc = p.lessons.every(x => x.isRecharge || x.isPrepaid);
            const amtLabel = (onlyPrepaidOrRc && p.amount === 0) ? `计${fmtH(p.minutes / 60)}h` : money(p.amount);
            return `
            <div class="who-row">
              <div class="who-main">
                <b ${p.studentId ? `data-open-stu-id="${p.studentId}"` : ''}>${idx + 1}. ${esc(p.name)}</b>
                <small>${esc(p.agency)} · ${p.count}项</small>
              </div>
              <div class="who-right">
                <span class="who-amt">${amtLabel}</span>
                ${onlyPrepaidOrRc ? `
                  <span class="pill ok">${p.amount > 0 ? '已收' : '预付'}</span>
                ` : (dateKey ? `
                  <button type="button" class="od-btn ${p.allPaid ? 'ok' : ''}" data-day-stu-paid="${esc(dateKey)}|${esc(p.name)}|${esc(tabKey)}|${p.allPaid ? '0' : '1'}">
                    ${p.allPaid ? '已收' : '待收'}
                  </button>` : `
                  <span class="pill ${p.allPaid ? 'ok' : 'warn'}">${p.allPaid ? '已收' : '待收'}</span>
                `)}
              </div>
              <div class="who-bar"><i style="width:${Math.max(5, p.pct)}%"></i></div>
            </div>`;
          }).join('')}
        </div>
        ${stats.agencies.length > 1 ? `
          <div class="who-ag-chips">
            ${stats.agencies.map(a => `<span class="who-ag-chip">${esc(a.name)}<b>${money(a.amount)}</b></span>`).join('')}
          </div>` : ''}
      </div>`;
  }

  function agendaHTML(list, day) {
    const date = day ? day.date : '';
    const items = list.length ? list.map(l => `
      <div class="lesson">
        <div class="l-time">
          <span>${l.t}</span>
          <small>${addEndTime(l.t, l.dur)}</small>
        </div>
        <div class="l-card ${l.done ? 'done' : ''}" data-lid="${l.id}" data-lcard="${date}" data-ltime="${l.t}">
          <div class="l-info">
            <b>${esc(l.name)}</b>
            <small>${esc(l.subject)} · ${l.dur}m${l.note ? ` · ${esc(l.note)}` : ''}</small>
          </div>
          <div class="l-right-col">
            ${l.isPrepaid ? `
              <span class="l-amt">计${fmtH(l.hours ?? l.dur / 60)}h</span>
              <span class="pill ok">预付</span>
            ` : `
              <span class="l-amt">${money(l.amount)}</span>
              <button type="button" class="l-pay-btn ${l.paid ? 'is-paid' : ''}" data-toggle-paid-id="${l.id}">
                ${l.paid ? '已收' : '待收'}
              </button>
            `}
          </div>
          <button class="l-check ${l.done ? 'on' : ''}" data-toggle-lesson-id="${l.id}" aria-label="标记已上">${ICON.check}</button>
        </div>
      </div>`).join('') : '<div class="empty">当日暂无排课</div>';

    return items;
  }

  function dayStatsHTML(day) {
    if (!day) return '<span class="day-pill muted">无排课</span>';
    const dueAmt = day.lessonValue ?? day.lessons.reduce((a, l) => a + l.amount, 0);
    const settleAmt = day.paydayTotal || 0;
    const pills = [];
    if (dueAmt > 0) {
      pills.push(`<button type="button" class="day-pill due" data-day-breakdown="${day.date}" data-breakdown-tab="lessons">应收 ${money(dueAmt)} ›</button>`);
    }
    if (settleAmt > 0) {
      pills.push(`<button type="button" class="day-pill settle" data-day-breakdown="${day.date}" data-breakdown-tab="payday">应结 ${money(settleAmt)} ›</button>`);
    }
    if (!pills.length) {
      return '<span class="day-pill muted">无账目</span>';
    }
    return pills.join('');
  }

  function monthCalendarHTML(month) {
    const first = new Date(month.year, month.monthIndex, 1).getDay();
    const lead = (first + 6) % 7;
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push('<div class="mcell blank"></div>');
    month.days.forEach((day, i) => {
      const hasLessons = day.lessons.length > 0;
      const hasPayday = day.paydayTotal > 0;
      const dueAmt = day.lessonValue || 0;
      const settleAmt = day.paydayTotal || 0;
      const cls = [
        'mcell',
        hasLessons ? 'has' : '',
        day.isToday ? 'today' : '',
        i === S.mday ? 'on' : ''
      ].join(' ');
      cells.push(`<button class="${cls}" data-mday="${i}" data-drop-date="${day.date}">
        <span class="mc-top">
          <span class="mc-d">${day.d}</span>
        </span>
        <span class="mc-amts">
          ${dueAmt ? `<span class="mc-a due">¥${dueAmt}</span>` : ''}
          ${settleAmt ? `<span class="mc-a settle">¥${settleAmt}</span>` : ''}
        </span>
      </button>`);
    });
    return `<div class="mcal">
      <div class="mcal-head">${['一', '二', '三', '四', '五', '六', '日'].map(x => `<span>${x}</span>`).join('')}</div>
      <div class="mcal-grid">${cells.join('')}</div>
    </div>`;
  }

  function pageSchedule() {
    const isMonth = S.sview === 'month';
    const month = currentMonth();
    const week = currentWeek();
    const day = week.days[S.day] || week.days[0];
    const weekDayObj = day.dayObj || dayByDate(day.dateFull) || month.days[0];
    const monthDay = month.days[Math.min(S.mday, month.days.length - 1)];
    const mi = DB.monthKeys.indexOf(month.key);
    const activeDayObj = isMonth ? monthDay : weekDayObj;
    const activeDayLabel = isMonth ? monthDay.label : day.label;

    const strip = week.days.map((d, i) => {
      const dLessons = week.lessons[d.key] || [];
      const dObj = d.dayObj || dayByDate(d.dateFull);
      const dueAmt = dObj ? (dObj.lessonValue || 0) : dLessons.reduce((a, l) => a + l.amount, 0);
      const settleAmt = dObj ? (dObj.paydayTotal || 0) : 0;
      return `
      <button class="wd ${i === S.day ? 'on' : ''} ${d.today ? 'today' : ''}" data-day="${i}" data-drop-date="${d.dateFull}">
        <small>${d.name}</small><b>${d.date.split('/')[1]}</b>
        <span class="wd-amts">
          ${dueAmt ? `<span class="wd-amt due">¥${dueAmt}</span>` : ''}
          ${settleAmt ? `<span class="wd-amt settle">¥${settleAmt}</span>` : ''}
          ${(!dueAmt && !settleAmt) ? '<span style="height:4px"></span>' : ''}
        </span>
      </button>`;
    }).join('');

    const legendHTML = `<span class="cal-legend"><span><i class="due"></i>应收</span><span><i class="settle"></i>应结</span></span>`;

    return `
      <header class="app-head">
        <div class="title-row">
          <h1 class="page-title">排课</h1>
          <div class="title-actions">
            <div class="seg">
              <button class="seg-btn ${isMonth ? '' : 'on'}" data-sview="week">周历</button>
              <button class="seg-btn ${isMonth ? 'on' : ''}" data-sview="month">月历</button>
            </div>
            <button class="stamp-btn" data-act="jump-today">今</button>
          </div>
        </div>
      </header>
      <div class="app-body">
        <div class="page">
          <!-- 分区一：日历卡片区 -->
          <section class="ink-section" ${isMonth ? 'data-month-swipe-zone' : ''}>
            ${isMonth ? `
              <div class="cal-top-row">
                <div class="mbar" style="flex:1">
                  <button class="mbar-btn" data-mmonth="-1" ${mi <= 0 ? 'disabled' : ''} aria-label="上一个月">‹</button>
                  <span class="mbar-title">${month.label}</span>
                  <button class="mbar-btn" data-mmonth="1" ${mi >= DB.monthKeys.length - 1 ? 'disabled' : ''} aria-label="下一个月">›</button>
                </div>
                ${legendHTML}
              </div>
              ${monthCalendarHTML(month)}
            ` : `
              <div class="cal-top-row">
                <div class="mbar" style="flex:1">
                  <button class="mbar-btn" data-wshift="-1" aria-label="上一周">‹</button>
                  <span class="mbar-title">${week.rangeLabel}</span>
                  <button class="mbar-btn" data-wshift="1" aria-label="下一周">›</button>
                </div>
                ${legendHTML}
              </div>
              <div class="week">${strip}</div>
            `}
          </section>

          <!-- 分区二：选中日期课表与应收/应结明细入口 -->
          <section class="ink-section">
            <div class="day-head">
              <h2 id="dayLabel">${activeDayLabel}</h2>
              <div class="day-pills" id="daySum">${dayStatsHTML(activeDayObj)}</div>
            </div>
            <div class="agenda" id="agenda">${agendaHTML(activeDayObj ? activeDayObj.lessons : [], activeDayObj)}</div>
          </section>
        </div>
      </div>
      <button class="fab" data-act="add-lesson">${ICON.plus} 新增排课</button>`;
  }

  function refreshDay() {
    if (S.sview === 'month') {
      render();
      return;
    }
    const week = currentWeek();
    const day = week.days[S.day] || week.days[0];
    const md = day.dayObj || dayByDate(day.dateFull);
    $$('.wd').forEach((b, i) => b.classList.toggle('on', i === S.day));
    if ($('#dayLabel')) $('#dayLabel').textContent = day.label;
    const sumEl = $('#daySum');
    if (sumEl) sumEl.innerHTML = dayStatsHTML(md);
    if ($('#agenda')) $('#agenda').innerHTML = agendaHTML(md ? md.lessons : [], md);
  }

  function selectMonthDay(i) {
    S.mday = i;
    const month = currentMonth();
    const day = month.days[i];
    if (!day) return;
    $$('.mcell').forEach(c => c.classList.toggle('on', Number(c.dataset.mday) === i));
    if ($('#dayLabel')) $('#dayLabel').textContent = day.label;
    const sumEl = $('#daySum');
    if (sumEl) sumEl.innerHTML = dayStatsHTML(day);
    if ($('#agenda')) $('#agenda').innerHTML = agendaHTML(day.lessons, day);
  }

  function sheetDayMoneyBreakdown(dateStr, preferredTab = '') {
    const day = dayByDate(dateStr);
    if (!day) return;
    const rechargeRows = (day.recharges || []).map(rc => ({
      id: 'rc_' + rc.id,
      isRecharge: true,
      student_id: rc.student_id,
      name: rc.name,
      subject: `预付充值 +${fmtH(rc.hours)}h`,
      agency: rc.agency,
      dur: Math.round(rc.hours * 60),
      hours: rc.hours,
      amount: rc.amount,
      paid: true,
      date: rc.date,
      t: '充值',
      receivable_date: rc.date
    }));
    const hasLessons = (day.lessons && day.lessons.length > 0) || rechargeRows.length > 0;
    const hasPayday = day.paySettlements && day.paySettlements.length > 0;

    let activeTab = preferredTab;
    if (!activeTab || (activeTab === 'payday' && !hasPayday) || (activeTab === 'lessons' && !hasLessons)) {
      if (hasLessons && hasPayday) activeTab = 'all';
      else if (hasPayday) activeTab = 'payday';
      else activeTab = 'lessons';
    }

    let targetLessons = [];
    if (activeTab === 'payday') {
      targetLessons = day.paySettlements;
    } else if (activeTab === 'lessons') {
      targetLessons = [...rechargeRows, ...(day.lessons || [])];
    } else {
      const map = new Map();
      [...rechargeRows, ...(day.lessons || []), ...(day.paySettlements || [])].forEach(l => map.set(l.id, l));
      targetLessons = [...map.values()];
    }

    const stats = groupLessonsByPerson(targetLessons);
    const tabsHTML = (hasLessons && hasPayday) ? `
      <div class="seg" style="margin:6px 0 10px;width:100%;display:grid;grid-template-columns:1fr 1fr 1fr">
        <button type="button" class="seg-btn ${activeTab === 'lessons' ? 'on' : ''}" data-switch-day-tab="${day.date}|lessons">应收 (${money(day.lessonValue)})</button>
        <button type="button" class="seg-btn ${activeTab === 'payday' ? 'on' : ''}" data-switch-day-tab="${day.date}|payday">应结 (${money(day.paydayTotal)})</button>
        <button type="button" class="seg-btn ${activeTab === 'all' ? 'on' : ''}" data-switch-day-tab="${day.date}|all">全部 (${money(stats.total)})</button>
      </div>` : '';

    if (!targetLessons.length) {
      openSheet(`
        <div class="sheet-grab"></div>
        <div class="sheet-head"><h2>${esc(day.label)}</h2><button class="icon-close" data-close>${ICON.close}</button></div>
        <div class="rep-empty" style="margin:12px 0">当日无排课或应结账目</div>
        <button class="btn-primary" data-add-lesson-date="${day.date}">${ICON.plus} 新增排课</button>`);
      return;
    }

    const tabLabel = activeTab === 'payday' ? '应结' : (activeTab === 'lessons' ? '应收' : '账目');

    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head">
        <h2>${esc(day.label)} · ${tabLabel}明细</h2>
        <button class="icon-close" data-close>${ICON.close}</button>
      </div>
      ${tabsHTML}
      <div class="drill-total">
        <b>${money(stats.total)}</b>
        <span>${stats.people.length} 人 · ${stats.count} 项 · ${stats.totalHours}h</span>
      </div>
      ${renderWhoSectionHTML(targetLessons, {
        title: `按人汇总 (${stats.people.length}人)`,
        dateStr: day.date,
        tabKey: activeTab
      })}
      <div class="panel-head" style="margin:6px 0 4px">
        <h2>明细清单 (${targetLessons.length}项)</h2>
      </div>
      <div class="drill-list" style="max-height:28vh">
        ${targetLessons.map(l => l.isRecharge ? `
          <div class="drill-row" ${l.student_id ? `data-open-stu-id="${l.student_id}"` : ''}>
            <span class="dr-time">充值</span>
            <span class="dr-main">
              <b>${esc(l.name)} · ${esc(l.subject)}</b>
              <small>${esc(l.agency)} · 充值当日入账</small>
            </span>
            <span class="dr-amt">${money(l.amount)}</span>
            <span class="pill ok">已收</span>
          </div>` : `
          <div class="drill-row" data-open-lesson="${l.id}">
            <span class="dr-time">${l.date === day.date ? l.t : l.date.slice(5)}</span>
            <span class="dr-main">
              <b>${esc(l.name)} · ${esc(l.subject)}</b>
              <small>${esc(l.agency)} · ${l.dur}m${l.isPrepaid ? '' : ` · 结 ${l.receivable_date.slice(5)}`}</small>
            </span>
            ${l.isPrepaid ? `
              <span class="dr-amt">计${fmtH(l.hours ?? l.dur / 60)}h</span>
              <span class="pill ok">预付</span>
            ` : `
              <span class="dr-amt">${money(l.amount)}</span>
              <button type="button" class="od-btn ${l.paid ? 'ok' : ''}" data-day-lesson-paid="${l.id}|${day.date}|${activeTab}">
                ${l.paid ? '已收' : '待收'}
              </button>
            `}
          </div>`).join('')}
      </div>
      <button class="btn-primary" style="margin-top:12px" data-add-lesson-date="${day.date}">${ICON.plus} 新增排课</button>
    `);
  }

  function sheetWeekMoneyBreakdown() {
    const week = currentWeek();
    const allWeekLessons = Object.values(week.lessons).flat();
    const stats = groupLessonsByPerson(allWeekLessons);
    if (!allWeekLessons.length) {
      openSheet(`
        <div class="sheet-grab"></div>
        <div class="sheet-head"><h2>本周明细 (${esc(week.rangeLabel)})</h2><button class="icon-close" data-close>${ICON.close}</button></div>
        <div class="rep-empty" style="margin:12px 0">本周无排课</div>`);
      return;
    }

    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head">
        <h2>本周明细 · ${esc(week.rangeLabel)}</h2>
        <button class="icon-close" data-close>${ICON.close}</button>
      </div>
      <div class="drill-total">
        <b>${money(stats.total)}</b>
        <span>${stats.people.length} 人 · ${stats.count} 节 · ${stats.totalHours}h</span>
      </div>
      ${renderWhoSectionHTML(allWeekLessons, {
        title: `按人汇总 (${stats.people.length}人)`
      })}
      <div class="panel-head" style="margin:6px 0 4px">
        <h2>课程清单 (${allWeekLessons.length}节)</h2>
      </div>
      <div class="drill-list" style="max-height:28vh">
        ${allWeekLessons.map(l => `
          <div class="drill-row" data-open-lesson="${l.id}">
            <span class="dr-time">${l.date.slice(5)}</span>
            <span class="dr-main">
              <b>${l.t} ${esc(l.name)} · ${esc(l.subject)}</b>
              <small>${esc(l.agency)} · ${l.dur}m · 结 ${l.receivable_date.slice(5)}</small>
            </span>
            <span class="dr-amt">${money(l.amount)}</span>
            <button type="button" class="od-btn ${l.paid ? 'ok' : ''}" data-week-lesson-paid="${l.id}">
              ${l.paid ? '已收' : '待收'}
            </button>
          </div>`).join('')}
      </div>
    `);
  }

  function sheetStudentMonthBill(stuId) {
    const s = DB.students.find(x => Number(x.id) === Number(stuId));
    if (!s) return;
    const m = DB.month;
    const lessons = [];
    m.days.forEach(d => {
      d.lessons.forEach(l => {
        if (Number(l.student_id) === Number(s.id) || l.name === s.name) {
          lessons.push({ ...l, dayLabel: d.label });
        }
      });
    });
    const total = lessons.reduce((a, l) => a + l.amount, 0);
    const paid = lessons.filter(l => l.paid).reduce((a, l) => a + l.amount, 0);
    const hours = (lessons.reduce((a, l) => a + l.dur, 0) / 60).toFixed(1);

    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head">
        <h2>${esc(s.name)} · ${esc(m.short)}账单</h2>
        <button class="icon-close" data-close>${ICON.close}</button>
      </div>
      <div class="drill-total">
        <b>${money(total)}</b>
        <span>${lessons.length} 节 · ${hours}h（已收 ${money(paid)} / 待收 ${money(total - paid)}）</span>
      </div>
      <div class="drill-list" style="max-height:38vh">
        ${lessons.length ? lessons.map(l => `
          <div class="drill-row" data-open-lesson="${l.id}">
            <span class="dr-time">${l.date.slice(5)}</span>
            <span class="dr-main">
              <b>${l.t} ${esc(l.subject)} (${l.dur}m)</b>
              <small>${esc(l.dayLabel)} · 结 ${l.receivable_date.slice(5)}</small>
            </span>
            <span class="dr-amt">${money(l.amount)}</span>
            <span class="pill ${l.paid ? 'ok' : 'warn'}">${l.paid ? '已收' : '待收'}</span>
          </div>`).join('') : '<div class="rep-empty">本月无排课</div>'}
      </div>
      <button class="btn-ghost" style="margin-top:12px" data-open-stu-id="${s.id}">学生档案</button>
    `);
  }

  /* ==========================================================================
     页面三：账目报表 (Reports & Drilldowns)
     ========================================================================== */
  const currentReport = () => DB.reports[S.rmonth] || DB.report;
  const signedMoney = v => (v >= 0 ? '+' : '−') + '¥' + Math.abs(Math.round(v)).toLocaleString('zh-CN');

  function drillRows(monthKey, kind) {
    const m = DB.months[monthKey];
    if (!m) return [];
    const cutoff = (DB.reports[monthKey] || {}).overdue?.cutoff || '';
    const rows = [];
    m.days.forEach(day => {
      (day.recharges || []).forEach(rc => {
        let okRc = false;
        if (kind === 'due' || kind === 'paid' || kind === 'avg') okRc = true;
        else if (kind.startsWith('day:')) okRc = day.date === kind.slice(4);
        else if (kind.startsWith('week:')) {
          const [a, b] = kind.slice(5).split('-').map(Number);
          okRc = day.d >= a && day.d <= b;
        } else if (kind.startsWith('agency:')) okRc = rc.agency === kind.slice(7);
        if (okRc) rows.push({
          id: 'rc_' + rc.id,
          isRecharge: true,
          student_id: rc.student_id,
          date: day.date, label: day.label, time: '充值',
          name: rc.name, student: rc.name,
          subject: `预付充值 +${fmtH(rc.hours)}h`,
          agency: rc.agency,
          dur: Math.round(rc.hours * 60),
          hours: rc.hours,
          amount: rc.amount, paid: true, due: true, receivable_date: day.date
        });
      });
      day.lessons.forEach(l => {
        const isEarned = day.due || l.done || l.paid;
        let ok = false;
        if (kind === 'hours' || kind === 'avg') ok = isEarned;
        else if (kind === 'due') ok = isEarned && !l.isPrepaid;
        else if (kind === 'paid') ok = isEarned && l.paid && !l.isPrepaid;
        else if (kind === 'unpaid') ok = isEarned && !l.paid && !l.isPrepaid;
        else if (kind === 'overdue') ok = isEarned && !l.paid && !l.isPrepaid && day.date <= cutoff;
        else if (kind === 'pending') ok = isEarned && !l.paid && !l.isPrepaid && day.date > cutoff;
        else if (kind.startsWith('day:')) ok = day.date === kind.slice(4);
        else if (kind.startsWith('week:')) {
          const [a, b] = kind.slice(5).split('-').map(Number);
          ok = day.d >= a && day.d <= b && isEarned && !l.isPrepaid;
        } else if (kind.startsWith('agency:')) ok = l.agency === kind.slice(7) && isEarned && !l.isPrepaid;
        else if (kind.startsWith('student:')) ok = l.name === kind.slice(8) && isEarned;
        if (ok) rows.push({
          id: l.id,
          isPrepaid: l.isPrepaid,
          hours: l.hours,
          date: day.date, label: day.label, time: l.t,
          name: l.name, student: l.name, subject: l.subject, agency: l.agency, dur: l.dur,
          amount: l.amount, paid: l.paid, due: isEarned, receivable_date: l.receivable_date
        });
      });
    });
    return rows;
  }

  function buildPrepaidStatementText(stu) {
    const lessons = stu.prepaidLessons || [];
    const lines = [
      `预付：${fmtH(stu.prepaidTotalHours)}小时（¥${Math.round(stu.prepaidTotalAmount)}）`,
      `已上：${fmtH(stu.prepaidTaughtHours)}小时`,
      ...(stu.prepaidPendingHours > 0 ? [`待上：${fmtH(stu.prepaidPendingHours)}小时`] : []),
      `剩余：${fmtH(stu.prepaidRemainingHours)}小时`,
      '',
      '上课明细：'
    ];
    if (!lessons.length) {
      lines.push('暂无排课记录');
    } else {
      lessons.forEach((l, idx) => {
        const endT = addEndTime(l.t, l.dur);
        const pendingTag = (!l.done && l.date > DB.today.date) ? '（待上）' : '';
        lines.push(`${idx + 1}. ${l.date.slice(5)} ${l.t}-${endT} 计${fmtH(l.hours ?? l.dur / 60)}小时${pendingTag}`);
      });
    }
    return lines.join('\n');
  }

  function openPrepaidStudentDrill(stu) {
    const text = buildPrepaidStatementText(stu);
    const remCls = stu.prepaidRemainingHours <= 2 ? 'diff' : 'ok';
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head">
        <h2>${esc(stu.name)} · 上课明细</h2>
        <button class="icon-close" data-close>${ICON.close}</button>
      </div>
      <div class="recon-hero">
        <div class="recon-kpi">
          <small>预付</small>
          <b>${fmtH(stu.prepaidTotalHours)}h</b>
          <em>¥${Math.round(stu.prepaidTotalAmount).toLocaleString('zh-CN')}</em>
        </div>
        <div class="recon-kpi">
          <small>已上</small>
          <b>${fmtH(stu.prepaidTaughtHours)}h</b>
          <em>${stu.prepaidPendingHours > 0 ? `待上 ${fmtH(stu.prepaidPendingHours)}h` : `共 ${(stu.prepaidLessons || []).length} 节`}</em>
        </div>
        <div class="recon-kpi">
          <small>剩余</small>
          <b class="${remCls}">${fmtH(stu.prepaidRemainingHours)}h</b>
          <em>${stu.prepaidRemainingHours <= 2 ? '待续课时' : '可用课时'}</em>
        </div>
      </div>
      <div class="msg-box prepaid-msg">${esc(text)}</div>
      <div class="btn-row">
        <button class="btn-primary" data-copy-prepaid-stu="${stu.id}">复制上课明细</button>
        <button class="btn-ghost" data-prepaid-recharge="${stu.id}" data-recharge-from="drill">${ICON.plus} 充值课时</button>
      </div>
    `);
  }

  function drillMeta(kind, r) {
    if (kind === 'due') return { title: '本月应收总账', note: '按课程课酬 ÷ 计费时长 × 实际分钟数逐节累加' };
    if (kind === 'paid') return { title: '已收火漆落袋明细', note: '已经确认收款到账的课程款项' };
    if (kind === 'unpaid') return { title: '待收尾款明细', note: '已上课但尚未确认收款的部分（点右侧可一键盖火漆标为已收）' };
    if (kind === 'pending') return { title: '账期内待收', note: '还在机构或家长正常结算周期内的款项' };
    if (kind === 'overdue') return { title: '待催收明细', note: '超过 3 天未结清，建议发消息提醒' };
    if (kind === 'hours') return { title: '已完成课时明细', note: '各节课分钟数累加 ÷ 60' };
    if (kind === 'avg') return { title: '单课均价拆解', note: '应收合计 ÷ 课程总节数' };
    if (kind.startsWith('day:')) {
      const d = dayByDate(kind.slice(4));
      return { title: d ? d.label : '当日明细', note: '当日所有排课与课值明细' };
    }
    if (kind.startsWith('week:')) {
      const [a, b] = kind.slice(5).split('-').map(Number);
      const w = r.weeks.find(x => x.from === a);
      return { title: w ? w.label : '按周明细', note: `本月 ${a} 日 – ${b} 日所有课程明细` };
    }
    if (kind.startsWith('agency:')) return { title: `${kind.slice(7)} · 机构账单`, note: '该机构下所有学生本月的课程明细' };
    if (kind.startsWith('student:')) return { title: `${kind.slice(8)} · 门生账单`, note: '该学生本月的每一节课记录' };
    return { title: '来源明细', note: '' };
  }

  function openDrill(kind) {
    if (kind && kind.startsWith('student:')) {
      const stuName = kind.slice(8);
      const stuObj = DB.students.find(s => s.name === stuName);
      if (stuObj && stuObj.isPrepaid) {
        openPrepaidStudentDrill(stuObj);
        return;
      }
    }
    const r = currentReport();
    const rows = drillRows(r.key, kind);
    const meta = drillMeta(kind, r);
    const isAgency = kind.startsWith('agency:');
    const agName = isAgency ? kind.slice(7) : '';

    let footerBtns = '';
    if (isAgency) {
      if (agName.includes('研鹿')) {
        footerBtns = `
          <div class="btn-row" style="margin-top:10px">
            <button class="btn-primary" data-open-yanlu-recon="${esc(r.key)}">自动核对 &amp; 提现</button>
            <button class="btn-ghost" data-copy-list="${esc(kind)}">复制对账单</button>
          </div>`;
      } else if (agName.includes('新东方')) {
        footerBtns = `
          <div class="btn-row" style="margin-top:10px">
            <button class="btn-primary" data-open-xdf-recon="${esc(r.key)}">自动爬虫核对</button>
            <button class="btn-ghost" data-copy-list="${esc(kind)}">复制对账单</button>
          </div>`;
      } else {
        footerBtns = `<button class="btn-primary" style="margin-top:10px" data-copy-list="${esc(kind)}">复制对账单</button>`;
      }
    }

    if (!rows.length) {
      let emptyAction = '';
      if (isAgency && agName.includes('研鹿')) {
        emptyAction = `<button class="btn-primary" style="margin-top:12px" data-open-yanlu-recon="${esc(r.key)}">自动核对 &amp; 提现</button>`;
      } else if (isAgency && agName.includes('新东方')) {
        emptyAction = `<button class="btn-primary" style="margin-top:12px" data-open-xdf-recon="${esc(r.key)}">自动爬虫核对</button>`;
      }
      openSheet(`
        <div class="sheet-grab"></div>
        <div class="sheet-head"><h2>${esc(meta.title)}</h2><button class="icon-close" data-close>${ICON.close}</button></div>
        <div class="rep-empty" style="margin-top:12px">当前分类下还没有课程记录</div>
        ${emptyAction}`);
      return;
    }

    const total = rows.reduce((a, x) => a + x.amount, 0);
    const lessonRows = rows.filter(x => !x.isRecharge);
    const hours = lessonRows.reduce((a, x) => a + x.dur, 0) / 60;
    const groups = [];
    rows.forEach(x => {
      let g = groups[groups.length - 1];
      if (!g || g.date !== x.date) { g = { date: x.date, label: x.label, rows: [], sum: 0 }; groups.push(g); }
      g.rows.push(x);
      g.sum += x.amount;
    });

    const headValue = kind === 'hours'
      ? `${hours.toFixed(1)} 小时`
      : (kind === 'avg' ? `${money(Math.round(total / (lessonRows.length || 1)))} / 节` : money(total));
    const headSub = kind === 'hours'
      ? `${lessonRows.length} 节 · ${money(total)}`
      : `${rows.length} 项 · ${hours.toFixed(1)} 小时`;

    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>${esc(meta.title)}</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <div class="drill-total">
        <b>${headValue}</b><span>${headSub}</span>
      </div>
      ${!kind.startsWith('student:') ? renderWhoSectionHTML(rows, {
        title: `按人汇总`
      }) : ''}
      <div class="drill-list" style="max-height:32vh">
        ${groups.map(g => `
          <div class="drill-group">
            <div class="drill-ghead"><span>${esc(g.label)}</span><b>${money(g.sum)}</b></div>
            ${g.rows.map(x => x.isRecharge ? `
              <div class="drill-row" style="cursor:default">
                <span class="dr-time">${x.time}</span>
                <span class="dr-main">
                  <b>${esc(x.student)} · ${esc(x.subject)}</b>
                  <small>${esc(x.agency)} · 充值当日入账</small>
                </span>
                <span class="dr-amt">${money(x.amount)}</span>
                <span class="pill ok">已收</span>
              </div>` : `
              <div class="drill-row">
                <span class="dr-time">${x.time}</span>
                <span class="dr-main">
                  <b>${esc(x.student)} · ${esc(x.subject)}</b>
                  <small>${esc(x.agency)} · ${x.dur}m${x.isPrepaid ? '' : ` · 结 ${x.receivable_date.slice(5)}`}</small>
                </span>
                ${x.isPrepaid ? `
                  <span class="dr-amt">计${fmtH(x.hours ?? x.dur / 60)}h</span>
                  <span class="pill ok">预付</span>
                ` : `
                  <span class="dr-amt">${money(x.amount)}</span>
                  <button class="od-btn ${x.paid ? 'ok' : ''}" data-drill-toggle-paid="${x.id}" data-drill-kind="${esc(kind)}">
                    ${x.paid ? '已收' : '待收'}
                  </button>
                `}
              </div>`).join('')}
          </div>`).join('')}
      </div>
      ${footerBtns}`);
  }

  function openCompare() {
    const r = currentReport();
    const c = r.compare;
    if (c.prev == null) {
      openSheet(`
        <div class="sheet-grab"></div>
        <div class="sheet-head"><h2>月度环比</h2><button class="icon-close" data-close>${ICON.close}</button></div>
        <div class="rep-empty">上月无数据</div>`);
      return;
    }
    const rows = [...c.agencies].sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>月度环比</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <div class="cmp-head">
        <b>${money(c.cur)}</b>
        <span>${signedMoney(c.diff)}（${c.pct > 0 ? '+' : ''}${c.pct ?? 0}%）</span>
      </div>
      <div class="cmp-list">
        ${rows.map(a => `
          <div class="cmp-row">
            <span>${esc(a.name)}</span>
            <b class="${a.diff > 0 ? 'up' : (a.diff < 0 ? 'down' : '')}">${signedMoney(a.diff)}</b>
            <small>上月 ${money(a.prev)} → 本月 ${money(a.cur)}</small>
          </div>`).join('')}
      </div>`);
  }

  function openRemind(i) {
    const r = currentReport();
    const x = r.overdue.items[i];
    if (!x) return;
    const isAgency = x.agency && x.agency !== '自己开发' && x.agency !== '熟人介绍';
    const msg = isAgency
      ? `您好，核对一下【${x.agency}】${x.student}同学 ${x.label} 的《${x.subject}》课时费（${money(x.amount)}，应结日 ${x.receivable_date}），麻烦看下结算进度，谢谢～`
      : `${x.student}家长/同学您好，${x.label}的《${x.subject}》课程费用（${money(x.amount)}）方便时麻烦结一下，感谢支持～`;
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>催收核账</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <div class="msg-box" data-copy="${esc(msg)}">${esc(msg)}</div>
      <div class="btn-row">
        <button class="btn-primary" data-copy-now="${esc(msg)}">复制信息</button>
        <button class="btn-ghost" data-mark-overdue-paid="${x.id}">标记已收</button>
      </div>`);
  }

  function sheetReportHelp() {
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>账册卷宗交互说明</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <p class="sheet-desc">账册中的每一笔银两均由底层排课实时汇总，可逐层下钻核对。</p>
      <div class="guide">
        <div class="guide-row"><b>点任意金额数字</b><span>本月应收、已收、待收、课时、均价均可展开对应课程清单</span></div>
        <div class="guide-row"><b>在明细里直接改账</b><span>下钻明细弹窗中点「待收/已收」可即时切换该节课收款状态</span></div>
        <div class="guide-row"><b>点趋势柱与按周柱</b><span>点击单根柱子查看当日或当周的全部课程</span></div>
        <div class="guide-row"><b>点机构榜 / 门生榜</b><span>直接生成该机构或该学生当月的对账单并支持一键誊抄</span></div>
        <div class="guide-row"><b>点环比标签</b><span>查看本月与上月在各机构的增减差额</span></div>
      </div>`);
  }

  function shiftReportMonth(delta) {
    const i = DB.monthKeys.indexOf(S.rmonth);
    const next = DB.monthKeys[Math.max(0, Math.min(DB.monthKeys.length - 1, i + delta))];
    if (!next || next === S.rmonth) { toast(delta > 0 ? '已是最后一卷月份' : '已是第一卷月份'); return; }
    S.rmonth = next;
    triggerPageTurn(delta > 0 ? 'next' : 'prev');
    render();
  }

  function animateNumbers() {
    const els = $$('[data-count]');
    if (!els.length) return;
    const fmtNum = v => {
      const n = Number(v) || 0;
      return Math.abs(n) >= 100 || Number.isInteger(n) ? Math.round(n).toLocaleString('zh-CN') : n.toFixed(1);
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      els.forEach(el => { el.textContent = fmtNum(el.dataset.value); });
      return;
    }
    const t0 = performance.now(), dur = 480;
    const tick = now => {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      els.forEach(el => { el.textContent = fmtNum(Number(el.dataset.value) * e); });
      if (p < 1) requestAnimationFrame(tick);
      else els.forEach(el => { el.textContent = fmtNum(el.dataset.value); });
    };
    requestAnimationFrame(tick);
  }

  function pageReports() {
    const r = currentReport();
    const idx = DB.monthKeys.indexOf(r.key);
    const canPrev = idx > 0;
    const canNext = idx < DB.monthKeys.length - 1;

    const head = `
      <header class="app-head">
        <div class="title-row">
          <h1 class="page-title">账册</h1>
          <div class="mbar" style="margin:0">
            <button class="mbar-btn" data-rmonth="-1" ${canPrev ? '' : 'disabled'} aria-label="上一个月">‹</button>
            <span class="mbar-title" style="min-width:96px;text-align:center">${r.label}</span>
            <button class="mbar-btn" data-rmonth="1" ${canNext ? '' : 'disabled'} aria-label="下一个月">›</button>
          </div>
        </div>
      </header>`;

    if (r.future) {
      return `${head}
        <div class="app-body"><div class="page">
          <section class="hero quiet">
            <div class="hero-top"><div><small>当月应收</small><b class="hero-num">¥0</b></div></div>
          </section>
          <div class="rep-empty-card">
            <b>尚无已结算课值</b>
            <p>${r.label}尚无已完课账目。</p>
            <button class="btn-primary" data-act="back-current">返回本月</button>
          </div>
        </div></div>`;
    }

    const deltaHTML = r.hero.delta == null
      ? ''
      : `<button class="delta ${r.hero.delta >= 0 ? 'up' : 'down'}" data-compare>${r.hero.delta > 0 ? '+' : ''}${r.hero.delta}%<i>环比 ›</i></button>`;

    const rank = r.rank.map(x => `
      <button class="rank-row" data-drill="agency:${esc(x.name)}">
        <b>${esc(x.name)}</b>
        <span>${money(x.amount)}<i class="rshare">${x.share}% ›</i></span>
        <span class="rank-track"><i style="width:${Math.max(4, x.pct)}%"></i></span>
      </button>`).join('');

    const top = r.topStudents.map((x, i) => `
      <button class="top-row" data-drill="student:${esc(x.name)}">
        <span class="top-i">${String(i + 1).padStart(2, '0')}</span>
        <span class="top-main"><b>${esc(x.name)}</b><small>${esc(x.subject)}${x.isPrepaid ? ` · 预付 余${fmtH(x.remainingHours)}h` : ''}</small></span>
        <span class="top-amt">${x.isPrepaid && !x.amount ? `余 ${fmtH(x.remainingHours)}h` : money(x.amount)} ›</span>
      </button>`).join('');

    return `${head}
      <div class="app-body">
        <div class="page">
          <!-- 分区一：当月总账主卡 -->
          <section class="hero">
            <div class="hero-top">
              <div>
                <small>当月应收总额（点击查看所有人明细 ›）</small>
                <b class="hero-num drill" data-drill="due">¥<span data-count data-value="${r.hero.receivable}">0</span></b>
              </div>
              ${deltaHTML}
            </div>
            <div class="hero-bar"><i style="width:${r.hero.progress}%"></i></div>
            <div class="hero-split">
              <button type="button" class="hero-box ok" data-drill="paid">
                <span>已收 ›</span>
                <b>${money(r.hero.received)}</b>
              </button>
              <button type="button" class="hero-box warn" data-drill="unpaid">
                <span>待收 ›</span>
                <b>${money(r.hero.unreceived)}</b>
              </button>
            </div>
          </section>

          <!-- 分区二：机构与渠道账单 -->
          <section class="panel">
            <div class="panel-head"><h2>机构与渠道</h2><span>点击查看明细</span></div>
            ${r.rank.length ? `<div class="rank">${rank}</div>` : `<div class="rep-empty">本月暂无机构收入</div>`}
          </section>

          <!-- 分区三：门生课值榜 -->
          <section class="panel">
            <div class="panel-head"><h2>学生课值</h2><span>点击查看明细</span></div>
            ${r.topStudents.length ? `<div class="toplist">${top}</div>` : `<div class="rep-empty">本月暂无学生课值</div>`}
          </section>
        </div>
      </div>`;
  }

  /* ==========================================================================
     页面四：机构与设置 (Agencies, Weekly Auto-Sync, Backup & Preferences)
     ========================================================================== */
  function pageSettings() {
    const activeStu = DB.students.filter(s => s.status === 'active').length;
    const totalLessons = DB.monthKeys.reduce((a, k) => a + DB.months[k].totals().lessons, 0);
    const curStyleObj = STYLES.find(s => s.id === S.style) || STYLES[0];

    const agencyCards = DB.agencies.slice(0, 4).map(a => `
      <button class="agency-item" data-edit-agency="${a.id}">
        <div class="ag-main">
          <div class="ag-top">
            <b>${esc(a.name)}</b>
            <span class="pill ${a.status === 'active' ? 'ok' : 'pause'}">${a.status === 'active' ? '合作中' : '暂停'}</span>
          </div>
          <div class="ag-sub">¥${a.rate}/${a.minutes}m · ${esc(a.settle)} · 在学 ${a.active_students} 人</div>
        </div>
        <div class="ag-right">
          <b>${money(a.month_receivable)}</b>
          <small>本月 ›</small>
        </div>
      </button>`).join('');

    return `
      <header class="app-head">
        <div class="title-row">
          <h1 class="page-title">设置</h1>
          <span class="title-side">水墨宣纸版 v2.8</span>
        </div>
      </header>
      <div class="app-body">
        <div class="page">
          <button class="me" data-act="edit-profile" style="width:100%;text-align:left">
            <div class="me-seal">印</div>
            <div class="me-main">
              <b>${esc(DB.settings.teacherName)}</b>
              <small>${DB.students.length} 位学生 (${activeStu} 在学) · 累计 ${totalLessons} 节课</small>
            </div>
            <span class="set-side">${ICON.edit}</span>
          </button>

          <p class="set-title">每周自动读写与实时覆盖保存</p>
          <div class="set-group">
            <button class="set-row" data-act="open-folder-setup">
              <span class="set-ico brand">${ICON.building}</span>
              <span class="set-main">
                <b>${DB.sync.hasFolder ? `保存位置：${esc(DB.sync.folderName)}` : '选择自动保存文件夹'}</b>
                <small>本周文件：${esc(DB.sync.weekFile)} · 每次操作自动覆盖</small>
              </span>
              <span class="set-side">${DB.sync.hasFolder ? '更换' : '去选择'} ${ICON.chev}</span>
            </button>
            <button class="set-row" data-act="open-week-files">
              <span class="set-ico mint">${ICON.cal}</span>
              <span class="set-main">
                <b>每周 JSON 存档库 (${DB.sync.files.length || (DB.sync.hasFolder ? 1 : 0)} 周)</b>
                <small id="syncLiveStatus">${DB.sync.hasFolder ? `上次写入：${esc(DB.sync.lastSavedAt || '刚刚')}` : '绑定目录后每周自动读入与覆盖保存'}</small>
              </span>
              <span class="set-side">管理 ${ICON.chev}</span>
            </button>
          </div>

          <div style="display:flex;align-items:baseline;justify-content:space-between;margin:4px 4px -4px">
            <p class="set-title" style="margin:0">机构自动核账 (2号研鹿 · 20号新东方)</p>
            <button class="link-btn" data-act="open-deepseek-cfg">DeepSeek 配置 ›</button>
          </div>
          <div class="set-group">
            <button class="set-row" data-open-yanlu-recon="">
              <span class="set-ico brand">${ICON.wallet}</span>
              <span class="set-main">
                <b>研鹿教育 · 入账核对与提现</b>
                <small>每月 2 号自动核对上月课时 · 校验无误一键提现</small>
              </span>
              <span class="set-side">${DB.yanlu.hasToken() ? '已免登' : '去登录'} ${ICON.chev}</span>
            </button>
            <button class="set-row" data-open-xdf-recon="">
              <span class="set-ico mint">${ICON.cal}</span>
              <span class="set-main">
                <b>新东方 · 21日–20日课时核对</b>
                <small>每月 20 号自动抓取日历课表核对总课时</small>
              </span>
              <span class="set-side">${DB.settings.xdfLoggedIn ? '已保持' : '去核对'} ${ICON.chev}</span>
            </button>
          </div>

          <div style="display:flex;align-items:baseline;justify-content:space-between;margin:4px 4px -4px">
            <p class="set-title" style="margin:0">合作机构 (${DB.agencies.length} 家)</p>
            <button class="link-btn" data-act="open-agencies">全部管理 / 新增 ›</button>
          </div>
          <div class="agency-grid">
            ${agencyCards}
          </div>

          <p class="set-title">手动导出与外部导入</p>
          <div class="set-group">
            <button class="set-row" data-act="export">
              <span class="set-ico brand">${ICON.down}</span>
              <span class="set-main"><b>导出全部数据 (JSON / CSV)</b><small>打包学生、排课、机构与设置到本地文件</small></span>
              <span class="set-side">${DB.backup.size} ${ICON.chev}</span>
            </button>
            <button class="set-row" data-act="import">
              <span class="set-ico pink">${ICON.up}</span>
              <span class="set-main"><b>导入备份恢复</b><small>选择本机 JSON 备份文件，支持合并或覆盖</small></span>
              <span class="set-side">${ICON.chev}</span>
            </button>
            <button class="set-row" data-act="switch-dataset">
              <span class="set-ico mint">${ICON.building}</span>
              <span class="set-main"><b>切换内置数据源</b><small>当前：${DB.mode === 'real' ? '真实备份账本' : '演示样板账本'}</small></span>
              <span class="set-side">切换 ${ICON.chev}</span>
            </button>
          </div>

          <p class="set-title">水墨主题与偏好</p>
          <div class="set-group">
            <button class="set-row" data-act="pick-style">
              <span class="set-ico">${ICON.wallet}</span>
              <span class="set-main"><b>水墨宣纸色调</b><small>水墨远山 / 竹韵青宣 / 松烟夜墨</small></span>
              <span class="set-side">${esc(curStyleObj.name.split(' ')[0])} ${ICON.chev}</span>
            </button>
            <div class="set-row">
              <span class="set-ico mint">${ICON.bell}</span>
              <span class="set-main"><b>翻页与操作音效</b><small>翻页与收款时播放轻音效</small></span>
              <span class="switch ${DB.settings.soundEnabled ? 'on' : ''}" data-act="toggle-sound" role="switch" aria-checked="${DB.settings.soundEnabled}"></span>
            </div>
            <div class="set-row">
              <span class="set-ico">${ICON.phone}</span>
              <span class="set-main"><b>课前提醒</b><small>开课前 30 分钟本地通知提醒</small></span>
              <span class="switch ${DB.settings.reminderEnabled ? 'on' : ''}" data-act="toggle-reminder" role="switch" aria-checked="${DB.settings.reminderEnabled}"></span>
            </div>
          </div>
        </div>
      </div>`;
  }

  /* ==========================================================================
     渲染与导航同步
     ========================================================================== */
  function render() {
    const map = { students: pageStudents, schedule: pageSchedule, reports: pageReports, settings: pageSettings };
    app.innerHTML = map[S.tab]();
    const headEl = $('.app-head', app);
    if (headEl) {
      headEl.insertAdjacentHTML('afterbegin', `
        <div class="mode-switch-row">
          <div class="mode-pill">
            <button type="button" data-ui-mode="agent">Agent</button>
            <button type="button" class="on" data-ui-mode="detail">详细</button>
          </div>
        </div>`);
    }
    if (window.TeachAgent && typeof window.TeachAgent.onDataChanged === 'function') {
      try { window.TeachAgent.onDataChanged(); } catch (e) {}
    }
    tabbar.innerHTML = TABS.map(t => `
      <button class="tab ${S.tab === t.id ? 'on' : ''}" data-tab="${t.id}">
        ${ICON[t.icon]}<span>${t.name}</span>
      </button>`).join('');
    const curTabObj = TABS.find(t => t.id === S.tab) || TABS[0];
    const ribbonSpan = $('#codexRibbon span');
    if (ribbonSpan) ribbonSpan.textContent = curTabObj.roman.slice(-1);
    if (S.tab === 'students') {
      applyRosterFilter();
      renderStuDropDock();
    }
    if (S.tab === 'reports') animateNumbers();
    renderPicker();
  }

  const VIEW_SEQ = [
    { tab: 'students', sview: null, name: '名册' },
    { tab: 'schedule', sview: 'week', name: '排课 · 周历' },
    { tab: 'schedule', sview: 'month', name: '排课 · 月历' },
    { tab: 'reports',  sview: null, name: '账册' },
    { tab: 'settings', sview: null, name: '设置' }
  ];

  function currentViewIndex() {
    if (S.tab === 'students') return 0;
    if (S.tab === 'schedule') return S.sview === 'week' ? 1 : 2;
    if (S.tab === 'reports') return 3;
    return 4;
  }

  function syncSystemBar(isAgent = false) {
    const color = isAgent
      ? '#ffffff'
      : (S.style === 's2' ? '#1a1e22' : (S.style === 's3' ? '#f4f8f5' : '#f7f6f1'));
    const darkIcons = isAgent ? true : S.style !== 's2';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', color);
    if (window.AndroidTeach && typeof window.AndroidTeach.setSystemBarColor === 'function') {
      try { window.AndroidTeach.setSystemBarColor(color, darkIcons); } catch (e) {}
    }
  }

  function stepViewSequence(delta) {
    const cur = currentViewIndex();
    const next = cur + delta;
    if (next < 0) {
      if (window.TeachAgent && typeof window.TeachAgent.setMode === 'function') {
        playSound('page');
        window.TeachAgent.setMode('agent');
        return;
      }
      toast('已是第一页（名册）');
      return;
    }
    if (next >= VIEW_SEQ.length) {
      toast('已是最后一页（设置）');
      return;
    }
    const target = VIEW_SEQ[next];
    S.tab = target.tab;
    if (target.sview) S.sview = target.sview;
    triggerPageTurn(delta > 0 ? 'next' : 'prev');
    render();
    toast(`${target.name} (${next + 1}/${VIEW_SEQ.length})`);
  }

  function switchTab(nextTabId) {
    if (!TABS.some(t => t.id === nextTabId)) return;
    if (nextTabId === 'schedule' && S.tab !== 'schedule') {
      S.sview = 'month';
    }
    if (nextTabId === S.tab) return;
    const oldIdx = TABS.findIndex(t => t.id === S.tab);
    const newIdx = TABS.findIndex(t => t.id === nextTabId);
    S.tab = nextTabId;
    triggerPageTurn(newIdx >= oldIdx ? 'next' : 'prev');
    render();
  }

  function flipNextChapter() {
    const cur = currentViewIndex();
    const next = (cur + 1) % VIEW_SEQ.length;
    const target = VIEW_SEQ[next];
    S.tab = target.tab;
    if (target.sview) S.sview = target.sview;
    triggerPageTurn('next');
    render();
    toast(`翻阅至：${target.name} (${next + 1}/${VIEW_SEQ.length})`);
  }

  function renderPicker() {
    const pl = $('#pickerList');
    if (pl) {
      pl.innerHTML = STYLES.map(s => `
        <button class="pick ${S.style === s.id ? 'on' : ''}" data-style-pick="${s.id}">
          <span class="swatch">${s.colors.map(c => `<i style="background:${c}"></i>`).join('')}</span>
          <span><b>${s.name}</b><small>${s.note}</small></span>
        </button>`).join('');
    }
    const ml = $('#modeList');
    if (ml) {
      ml.innerHTML = MODES.map(m => `
        <button class="mode-btn ${DB.mode === m.id ? 'on' : ''}" data-mode-pick="${m.id}">
          <b>${m.name}</b><small>${m.note}</small>
        </button>`).join('');
    }
  }

  function setStyle(id) {
    if (!['s1', 's3', 's2'].includes(id)) return;
    S.style = id;
    stage.dataset.style = id;
    localStorage.setItem('teach_codex_style_v2', id);
    syncSystemBar(false);
    triggerPageTurn('next');
    renderPicker();
    if (S.tab === 'settings') render();
    closeSheet();
  }

  function switchDatasetMode(mode) {
    DB.switchMode(mode);
    const curM = DB.today.date.slice(0, 7);
    S.mmonth = DB.monthKeys.includes(curM) ? curM : '2026-11';
    S.rmonth = S.mmonth;
    S.weekStart = DB.getMonday(DB.today.date);
    S.day = (new Date(DB.today.date + 'T00:00:00').getDay() + 6) % 7;
    S.mday = Math.max(0, Number(DB.today.date.slice(8, 10)) - 1);
    S.agencyFilter = 'all';
    triggerPageTurn('next');
    render();
    toast(mode === 'real' ? '已翻至：真实线上 SQL 备份账本' : '已翻至：满课交互演示账本');
  }

  /* ==========================================================================
     底部抽屉弹层 (Bottom Sheet) & Android 返回键拦截
     ========================================================================== */
  let sheetToken = 0;
  let isSheetOpen = false;
  let lastSheetCloseAt = 0;

  function openSheet(html) {
    sheetToken++;
    isSheetOpen = true;
    layer.innerHTML = `<div class="scrim" data-close></div><div class="sheet">${html}</div>`;
    layer.classList.add('open');
  }

  function closeSheet() {
    if (!isSheetOpen && !layer.classList.contains('open')) return;
    sheetToken++;
    isSheetOpen = false;
    YANLU_UI.open = false;
    XDF_UI.open = false;
    lastSheetCloseAt = Date.now();
    layer.classList.remove('open');
    setTimeout(() => {
      if (!isSheetOpen && !layer.classList.contains('open')) {
        layer.innerHTML = '';
      }
    }, 260);
  }

  window.__onAndroidBack = function () {
    const openCombo = $('.stu-combo.open');
    if (openCombo) {
      openCombo.classList.remove('open');
      return true;
    }
    if (isSheetOpen || layer.classList.contains('open')) {
      closeSheet();
      return true;
    }
    if (Date.now() - lastSheetCloseAt < 600) {
      return true;
    }
    return false;
  };

  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('on');
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => toastEl.classList.remove('on'), 2100);
  }

  function copyText(text, label) {
    const str = String(text ?? '');
    const ok = () => toast(label ? `已复制 ${label}` : '已复制到剪贴板');
    if (window.AndroidTeach && typeof window.AndroidTeach.copyText === 'function') {
      try {
        if (window.AndroidTeach.copyText(str)) {
          ok();
          return;
        }
      } catch (e) {}
    }
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); ok(); } catch (e) { toast('复制失败，请手动选择'); }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(str).then(ok).catch(fallback);
    } else fallback();
  }

  function buildAgencyStatementText(agName, monthKey) {
    const mk = monthKey || currentReport().key;
    const m = DB.months[mk];
    if (!m) return null;
    const kind = 'agency:' + agName;
    const rows = drillRows(mk, kind);
    if (!rows.length) return null;
    const stuMap = new Map();
    let grandTotal = 0;
    rows.forEach(x => {
      grandTotal += x.amount;
      let g = stuMap.get(x.student);
      if (!g) {
        g = { student: x.student, subtotal: 0, items: [] };
        stuMap.set(x.student, g);
      }
      g.subtotal += x.amount;
      g.items.push(x);
    });

    const lines = [`【${agName} · ${m.label.replace(/\s+/g, '')}对账单】`];
    for (const g of stuMap.values()) {
      lines.push('');
      const unitWord = g.items.every(x => x.isRecharge) ? '笔' : (g.items.some(x => x.isRecharge) ? '项' : '节');
      lines.push(`${g.student}（${g.items.length}${unitWord} · 应收 ${money(g.subtotal)}）`);
      g.items.forEach(x => {
        if (x.isRecharge) {
          lines.push(`· ${x.date.slice(5)} ${x.subject}  ${money(x.amount)}`);
        } else {
          const endT = addEndTime(x.time, x.dur);
          lines.push(`· ${x.date.slice(5)} ${x.time}-${endT}  ${money(x.amount)}`);
        }
      });
    }
    lines.push('');
    lines.push(`合计应收：${money(grandTotal)}`);
    return { text: lines.join('\n'), total: grandTotal, count: rows.length, month: mk };
  }

  function copyDrillRows(kind) {
    if (!kind || !kind.startsWith('agency:')) return;
    const agName = kind.slice(7);
    const res = buildAgencyStatementText(agName, currentReport().key);
    if (!res) {
      toast('当前机构暂无排课记录');
      return;
    }
    copyText(res.text, `${agName}对账单`);
  }

  /* ==========================================================================
     机构自动核账与提现二级弹窗：研鹿教育 (2号) & 新东方 (20号) & DeepSeek 配置
     ========================================================================== */
  const YANLU_UI = {
    open: false,
    month: '',
    accountType: Number(DB.settings.yanluAccountType || 1),
    codeId: '',
    countdown: 0,
    cdTimer: null,
    loading: false,
    recon: null,
    aiLoading: false,
    aiRes: null,
    confirmWithdraw: false,
    withdrawing: false,
    error: ''
  };

  const XDF_UI = {
    open: false,
    cycleMonth: '',
    localMode: 'cycle',
    loading: false,
    statusText: '',
    recon: null,
    aiLoading: false,
    aiRes: null,
    error: ''
  };

  function fmtYMTitle(ym) {
    const [y, m] = String(ym || '2026-11').split('-').map(Number);
    return `${y} 年 ${m} 月`;
  }

  DB.onPortalEvent = function (ev) {
    if (ev && ev.type === 'yanlu_token' && YANLU_UI.open) {
      if (window.AndroidTeach && typeof window.AndroidTeach.closePortalWindow === 'function') {
        window.AndroidTeach.closePortalWindow();
      }
      toast('已捕获并持久保存研鹿登录态');
      render();
      loadYanluMonthData();
    }
  };

  DB.onPortalStatus = function (ev) {
    if (!ev) return;
    if (ev.state === 'XDF_LOGGED_IN') {
      DB.settings.xdfLoggedIn = true;
      DB.settings.xdfLastKeepAliveAt = Date.now();
      DB.saveSettings(true);
      if (window.AndroidTeach && typeof window.AndroidTeach.closePortalWindow === 'function') {
        window.AndroidTeach.closePortalWindow();
      }
      toast('新东方登录成功，正在自动拉取课表核对…');
      render();
      if (XDF_UI.open && !XDF_UI.loading) {
        runXdfCrawlNow(false);
      }
      return;
    }
    if (!XDF_UI.open) return;
    if (ev.message) {
      XDF_UI.statusText = ev.message;
      const el = $('#xdfLiveStatus');
      if (el) el.textContent = ev.message;
    }
  };

  function renderYanluSheetView() {
    if (!isSheetOpen || !YANLU_UI.open) return;
    const hasTok = DB.yanlu.hasToken();

    if (!hasTok) {
      const mobile = DB.settings.yanluMobile || '';
      const t = YANLU_UI.accountType || 1;
      openSheet(`
        <div class="sheet-grab"></div>
        <div class="sheet-head">
          <h2>研鹿教育 · 登录绑定</h2>
          <button class="icon-close" data-close>${ICON.close}</button>
        </div>
        <form id="yanluSmsForm" autocomplete="off">
          <div class="seg" style="width:100%;display:grid;grid-template-columns:1fr 1fr;margin-bottom:10px">
            <button type="button" class="seg-btn ${t === 1 ? 'on' : ''}" data-yanlu-type="1">硕士账户</button>
            <button type="button" class="seg-btn ${t === 2 ? 'on' : ''}" data-yanlu-type="2">博士账户</button>
          </div>
          <div class="sms-row">
            <div class="field" style="margin:0">
              <label>手机号</label>
              <input id="yanluMobileInp" name="mobile" inputmode="tel" value="${esc(mobile)}" required>
            </div>
            <button type="button" class="sms-send-btn" id="yanluSendSmsBtn" ${YANLU_UI.countdown > 0 ? 'disabled' : ''}>
              ${YANLU_UI.countdown > 0 ? `${YANLU_UI.countdown}s` : '获取验证码'}
            </button>
          </div>
          <div class="field" style="margin-top:10px">
            <label>短信验证码（验证一次后自动保活免登）</label>
            <input id="yanluCodeInp" name="code" inputmode="numeric" placeholder="输入收到的验证码" required>
          </div>
          ${YANLU_UI.error ? `<div class="rep-empty" style="color:var(--danger);padding:8px;margin-bottom:8px">${esc(YANLU_UI.error)}</div>` : ''}
          <button class="btn-primary" type="submit">登录并自动核对</button>
          <button class="btn-ghost" type="button" data-act="open-yanlu-web">打开研鹿网页端</button>
        </form>
      `);
      YANLU_UI.open = true;

      $('#yanluSendSmsBtn')?.addEventListener('click', async () => {
        const mob = $('#yanluMobileInp')?.value.trim();
        const btn = $('#yanluSendSmsBtn');
        if (!mob || !btn) return;
        btn.disabled = true;
        btn.textContent = '发送中…';
        YANLU_UI.error = '';
        try {
          const res = await DB.yanlu.sendSms(mob, YANLU_UI.accountType);
          YANLU_UI.codeId = res.codeId;
          YANLU_UI.countdown = 60;
          clearInterval(YANLU_UI.cdTimer);
          YANLU_UI.cdTimer = setInterval(() => {
            YANLU_UI.countdown = Math.max(0, YANLU_UI.countdown - 1);
            const b = $('#yanluSendSmsBtn');
            if (b) {
              b.disabled = YANLU_UI.countdown > 0;
              b.textContent = YANLU_UI.countdown > 0 ? `${YANLU_UI.countdown}s` : '重新获取';
            }
            if (YANLU_UI.countdown <= 0) clearInterval(YANLU_UI.cdTimer);
          }, 1000);
          toast('验证码已发送，请查收短信');
          $('#yanluCodeInp')?.focus();
        } catch (err) {
          YANLU_UI.error = err.message || '发送失败';
          renderYanluSheetView();
        }
      });

      $('#yanluSmsForm')?.addEventListener('submit', async e => {
        e.preventDefault();
        const mob = $('#yanluMobileInp')?.value.trim();
        const code = $('#yanluCodeInp')?.value.trim();
        if (!YANLU_UI.codeId) {
          toast('请先点击获取验证码');
          return;
        }
        const subBtn = e.target.querySelector('button[type="submit"]');
        if (subBtn) { subBtn.disabled = true; subBtn.textContent = '验证中…'; }
        YANLU_UI.error = '';
        try {
          await DB.yanlu.loginBySms(mob, YANLU_UI.codeId, code, YANLU_UI.accountType);
          playSound('stamp');
          render();
          toast('研鹿登录成功，已开启长期免登');
          loadYanluMonthData();
        } catch (err) {
          YANLU_UI.error = err.message || '登录失败';
          renderYanluSheetView();
        }
      });
      return;
    }

    const rc = YANLU_UI.recon;
    let bodyHtml = '';
    if (YANLU_UI.loading) {
      bodyHtml = `<div class="recon-loading">正在拉取研鹿已入账课时与可提现余额…</div>`;
    } else if (YANLU_UI.error) {
      bodyHtml = `
        <div class="rep-empty" style="color:var(--danger);margin:10px 0">${esc(YANLU_UI.error)}</div>
        <div class="btn-row">
          <button class="btn-primary" data-act="yanlu-reload">重试</button>
          <button class="btn-ghost" data-act="yanlu-relogin">重新短信登录</button>
        </div>`;
    } else if (rc) {
      const verdictText = rc.rows.length === 0
        ? '当月无记录'
        : (rc.hasShortfall
            ? `少收 ¥${rc.shortfallAmount}`
            : (rc.extraAmount > 0 ? '✓ 无少收' : '✓ 完全一致'));
      const verdictCls = rc.rows.length === 0 ? '' : (rc.hasShortfall ? 'diff' : 'ok');
      const verdictSub = rc.rows.length === 0
        ? '暂无入账'
        : (rc.hasShortfall
            ? `${rc.shortfallCount}人少给${rc.extraAmount > 0 ? ` · 多给¥${rc.extraAmount}不抵扣` : ''}`
            : (rc.extraAmount > 0 ? `多给 +¥${rc.extraAmount} · 可提现` : '可安心提现'));

      const rowsHtml = rc.rows.length ? rc.rows.map(r => {
        const notes = r.remoteItems.map(x => x.note).filter(Boolean).join('；');
        const rowCls = r.isShort ? 'is-diff' : (r.isExtra ? 'is-extra' : '');
        const pillCls = r.isShort ? 'warn' : 'ok';
        const pillText = r.isShort ? `少 ¥${r.shortfall}` : (r.isExtra ? `多 +¥${r.extra}` : '一致');
        return `
          <div class="recon-row ${rowCls}">
            <div class="recon-main">
              <b>${esc(r.student)}</b>
              <small>研鹿 ${r.remoteCount}笔(${r.remoteHours}课时) · 本地 ${r.localCount}节(${r.localHours}h)</small>
              ${notes ? `<span class="recon-note">${esc(notes)}</span>` : ''}
            </div>
            <div class="recon-side">
              <b>¥${r.remoteAmount} / ¥${r.localAmount}</b>
              <span class="pill ${pillCls}">${pillText}</span>
            </div>
          </div>`;
      }).join('') : `<div class="rep-empty" style="margin-bottom:10px">该月暂无研鹿入账或本地排课</div>`;

      const aiHtml = YANLU_UI.aiLoading
        ? `<div class="ai-box">DeepSeek 正在逐条比对备注与课时…</div>`
        : (YANLU_UI.aiRes ? `
          <div class="ai-box">
            <b>DeepSeek 核账：${esc(YANLU_UI.aiRes.summary || '')}</b>
            ${Array.isArray(YANLU_UI.aiRes.items) && YANLU_UI.aiRes.items.length ? `
              <div class="ai-items">
                ${YANLU_UI.aiRes.items.map(it => {
                  const isEx = it.status === 'extra' || Number(it.remoteAmount) > Number(it.localAmount);
                  const isSh = it.status === 'short' || Number(it.remoteAmount) < Number(it.localAmount);
                  const colorStyle = isSh ? 'color:var(--settle-color)' : (isEx ? 'color:var(--ok)' : '');
                  return `<div style="${colorStyle}">· <b>${esc(it.student)}</b>：平台 ¥${it.remoteAmount} vs 本地 ¥${it.localAmount}（${esc(it.reason || it.status)}）</div>`;
                }).join('')}
              </div>` : ''}
          </div>` : '');

      const wAmt = Number(rc.wallet?.amount || 0);
      const wState = rc.wallet?.currentMonthState || '未提现';
      const acct = (rc.paymentAccounts || []).find(a => a.canWithdraw !== false) || (rc.paymentAccounts || [])[0] || null;
      const acctDesc = acct
        ? `${acct.paymentTypeName || '收款户'} ${String(acct.paymentAccount || '').slice(-4)}`
        : '未检测到收款账户';
      const canWithdraw = wAmt > 0 && !String(wState).includes('已发起');

      bodyHtml = `
        <div class="recon-hero">
          <div class="recon-kpi">
            <small>研鹿已入账</small>
            <b>¥${rc.remoteTotalAmount}</b>
            <em>${rc.remoteCount} 笔 · ${rc.remoteTotalHours} 课时</em>
          </div>
          <div class="recon-kpi">
            <small>本地应收</small>
            <b>¥${rc.localTotalAmount}</b>
            <em>${rc.localCount} 节 · ${rc.localTotalHours}h</em>
          </div>
          <div class="recon-kpi">
            <small>核对结论</small>
            <b class="${verdictCls}">${verdictText}</b>
            <em>${esc(verdictSub)}</em>
          </div>
        </div>
        <div class="recon-list">${rowsHtml}</div>
        ${aiHtml}
        <div class="withdraw-card">
          <div class="withdraw-info">
            <small>可提现余额 · ${esc(wState)} · ${esc(acctDesc)}</small>
            <b>¥${esc(rc.wallet?.amount || '0.00')}</b>
          </div>
          ${canWithdraw ? `
            <button type="button" class="withdraw-btn ${YANLU_UI.confirmWithdraw ? 'confirm' : ''}" data-act="yanlu-withdraw" ${YANLU_UI.withdrawing ? 'disabled' : ''}>
              ${YANLU_UI.withdrawing ? '提交中…' : (YANLU_UI.confirmWithdraw ? `确认提现 ¥${rc.wallet.amount}` : '发起提现')}
            </button>` : `
            <button type="button" class="mini-btn" data-act="open-yanlu-withdraw-web">提现页 ›</button>
          `}
        </div>
        <div class="btn-row" style="margin-top:8px">
          <button type="button" class="btn-ghost" data-act="yanlu-ai-verify" ${YANLU_UI.aiLoading ? 'disabled' : ''}>DeepSeek 复核</button>
          <button type="button" class="btn-ghost" data-act="open-yanlu-entry-web">打开入账官网</button>
        </div>
      `;
    }

    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head">
        <h2>研鹿教育 · 入账核对与提现</h2>
        <button class="icon-close" data-close>${ICON.close}</button>
      </div>
      <div class="recon-bar">
        <div class="mbar" style="margin:0">
          <button class="mbar-btn" data-yanlu-mshift="-1">‹</button>
          <span class="mbar-title" style="min-width:92px;text-align:center">${fmtYMTitle(YANLU_UI.month)}</span>
          <button class="mbar-btn" data-yanlu-mshift="1">›</button>
        </div>
        <div class="recon-bar-actions">
          <button type="button" class="mini-btn" data-act="yanlu-reload">刷新</button>
          <button type="button" class="mini-btn" data-act="yanlu-relogin">换号</button>
        </div>
      </div>
      ${bodyHtml}
    `);
    YANLU_UI.open = true;
  }

  async function loadYanluMonthData() {
    YANLU_UI.loading = true;
    YANLU_UI.error = '';
    YANLU_UI.aiRes = null;
    YANLU_UI.confirmWithdraw = false;
    renderYanluSheetView();
    try {
      YANLU_UI.recon = await DB.yanlu.reconcileMonth(YANLU_UI.month);
    } catch (err) {
      if (err && err.needLogin) {
        YANLU_UI.recon = null;
        YANLU_UI.error = err.message || '';
      } else {
        YANLU_UI.error = err.message || '核对失败';
      }
    } finally {
      YANLU_UI.loading = false;
      renderYanluSheetView();
    }
  }

  function sheetYanluReconcile(preferredMonth = '') {
    const dayNum = Number(DB.today.date.slice(8, 10));
    const curYM = DB.today.date.slice(0, 7);
    YANLU_UI.month = preferredMonth || (dayNum <= 10 ? DB.shiftMonthKey(curYM, -1) : (S.rmonth || curYM));
    YANLU_UI.accountType = Number(DB.settings.yanluAccountType || 1);
    YANLU_UI.error = '';
    YANLU_UI.aiRes = null;
    YANLU_UI.confirmWithdraw = false;
    YANLU_UI.open = true;
    isSheetOpen = true;
    if (DB.yanlu.hasToken()) {
      loadYanluMonthData();
    } else {
      renderYanluSheetView();
    }
  }

  function renderXdfSheetView() {
    if (!isSheetOpen || !XDF_UI.open) return;
    const range = DB.xdf.getCycleRange(XDF_UI.cycleMonth);
    const lMode = XDF_UI.localMode || 'cycle';
    const rc = XDF_UI.recon?.crawlRaw
      ? DB.xdf.reconcilePayload(XDF_UI.recon.crawlRaw, range, lMode)
      : DB.xdf.reconcilePayload({ lessons: [], domDays: [] }, range, lMode);
    if (XDF_UI.recon && !XDF_UI.recon.previewOnly) {
      XDF_UI.recon = rc;
    }
    const hasCrawled = Boolean(XDF_UI.recon && !XDF_UI.recon.previewOnly);
    const prevMNum = Number(range.prevMonth.slice(5));
    const curMNum = Number(range.cycleMonth.slice(5));

    const modeTabs = `
      <div class="seg" style="width:100%;display:grid;grid-template-columns:1fr 1fr 1fr;margin-bottom:9px">
        <button type="button" class="seg-btn ${lMode === 'cycle' ? 'on' : ''}" data-xdf-lmode="cycle">同周期21-20日</button>
        <button type="button" class="seg-btn ${lMode === 'prev_month' ? 'on' : ''}" data-xdf-lmode="prev_month">本地${prevMNum}月汇总</button>
        <button type="button" class="seg-btn ${lMode === 'cur_month' ? 'on' : ''}" data-xdf-lmode="cur_month">本地${curMNum}月汇总</button>
      </div>`;

    let bodyHtml = '';
    if (XDF_UI.loading) {
      bodyHtml = `
        <div class="recon-loading">
          <div id="xdfLiveStatus">${esc(XDF_UI.statusText || `正在抓取 ${range.label} 排课日历…`)}</div>
          <button type="button" class="mini-btn" style="margin-top:10px" data-act="show-xdf-modal">查看登录 / 抓取窗口</button>
        </div>`;
    } else {
      const verdictText = !hasCrawled
        ? '待抓取核对'
        : (rc.rows.length === 0
            ? '无排课记录'
            : (rc.hasShortfall
                ? `少排 ${rc.shortfallHours}h`
                : (rc.extraHours > 0 ? '✓ 无少排' : '✓ 课时一致')));
      const verdictCls = !hasCrawled ? '' : (rc.rows.length === 0 ? '' : (rc.hasShortfall ? 'diff' : 'ok'));
      const verdictSub = !hasCrawled
        ? '总课时对比'
        : (rc.rows.length === 0
            ? '暂无记录'
            : (rc.hasShortfall
                ? `${rc.shortfallCount}人少排${rc.extraHours > 0 ? ` · 多排+${rc.extraHours}h不抵扣` : ''}`
                : (rc.extraHours > 0 ? `多排 +${rc.extraHours}h · 无少排` : '总课时一致')));

      const rowsHtml = rc.rows.length ? rc.rows.map(r => {
        const rowCls = !hasCrawled ? '' : (r.isShort ? 'is-diff' : (r.isExtra ? 'is-extra' : ''));
        const pillCls = !hasCrawled ? 'pause' : (r.isShort ? 'warn' : 'ok');
        const pillText = !hasCrawled ? '待抓取' : (r.isShort ? `少 ${r.shortfall}h` : (r.isExtra ? `多 +${r.extra}h` : '一致'));
        return `
        <div class="recon-row ${rowCls}">
          <div class="recon-main">
            <b>${esc(r.student)}</b>
            <small>${hasCrawled ? (r.remoteBreakdown ? `新东方：${esc(r.remoteBreakdown)}` : '新东方：0h') : `本地排课 ${r.localCount} 节`}</small>
          </div>
          <div class="recon-side">
            <b>${hasCrawled ? `${r.remoteHours}h / ${r.localHours}h` : `本地 ${r.localHours}h`}</b>
            <span class="pill ${pillCls}">${pillText}</span>
          </div>
        </div>`;
      }).join('') : `<div class="rep-empty" style="margin-bottom:10px">当前口径下暂无新东方排课</div>`;

      const aiHtml = XDF_UI.aiLoading
        ? `<div class="ai-box">DeepSeek 正在复核新东方排课小时数…</div>`
        : (XDF_UI.aiRes ? `
          <div class="ai-box">
            <b>DeepSeek 复核：${esc(XDF_UI.aiRes.summary || '')}</b>
            ${Array.isArray(XDF_UI.aiRes.items) && XDF_UI.aiRes.items.length ? `
              <div class="ai-items">
                ${XDF_UI.aiRes.items.map(it => {
                  const isEx = it.status === 'extra' || Number(it.remoteHours) > Number(it.localHours);
                  const isSh = it.status === 'short' || Number(it.remoteHours) < Number(it.localHours);
                  const colorStyle = isSh ? 'color:var(--settle-color)' : (isEx ? 'color:var(--ok)' : '');
                  return `<div style="${colorStyle}">· <b>${esc(it.student)}</b>：新东方 ${it.remoteHours}h vs 本地 ${it.localHours}h（${esc(it.detail || it.status)}）</div>`;
                }).join('')}
              </div>` : ''}
          </div>` : '');

      bodyHtml = `
        ${modeTabs}
        ${XDF_UI.error ? `<div class="rep-empty" style="color:var(--danger);padding:8px;margin-bottom:8px">${esc(XDF_UI.error)}</div>` : ''}
        ${XDF_UI.recon?.previewOnly ? `<div class="rep-empty" style="padding:8px;margin-bottom:8px">当前为桌面浏览器预览，请在手机 APK 内运行自动爬虫抓取</div>` : ''}
        <div class="recon-hero">
          <div class="recon-kpi">
            <small>新东方 (${esc(range.label)})</small>
            <b>${hasCrawled ? `${rc.remoteTotalHours}h` : '—'}</b>
            <em>每项 1 小时</em>
          </div>
          <div class="recon-kpi">
            <small>${esc(rc.localLabel)}</small>
            <b>${rc.localTotalHours}h</b>
            <em>本地账本</em>
          </div>
          <div class="recon-kpi">
            <small>核对结果</small>
            <b class="${verdictCls}">${verdictText}</b>
            <em>${esc(verdictSub)}</em>
          </div>
        </div>
        <div class="recon-list">${rowsHtml}</div>
        ${aiHtml}
        <div class="btn-row" style="margin-top:8px">
          <button type="button" class="btn-primary" data-act="xdf-start-crawl">${hasCrawled ? '重新抓取核对' : '开始自动抓取核对'}</button>
          <button type="button" class="btn-ghost" data-act="xdf-ai-verify" ${(!hasCrawled || XDF_UI.aiLoading) ? 'disabled' : ''}>DeepSeek 复核</button>
        </div>
      `;
    }

    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head">
        <h2>新东方 · 课时核对</h2>
        <button class="icon-close" data-close>${ICON.close}</button>
      </div>
      <div class="recon-bar">
        <div class="mbar" style="margin:0">
          <button class="mbar-btn" data-xdf-cshift="-1">‹</button>
          <span class="mbar-title" style="min-width:116px;text-align:center">周期 ${esc(range.label)}</span>
          <button class="mbar-btn" data-xdf-cshift="1">›</button>
        </div>
        <div class="recon-bar-actions">
          <button type="button" class="mini-btn" data-act="open-xdf-web">课表页 ›</button>
        </div>
      </div>
      ${bodyHtml}
    `);
    XDF_UI.open = true;
  }

  async function runXdfCrawlNow(showWin = false) {
    XDF_UI.loading = true;
    XDF_UI.error = '';
    XDF_UI.aiRes = null;
    XDF_UI.statusText = '正在连接新东方排课系统…';
    renderXdfSheetView();
    try {
      const res = await DB.xdf.crawlAndReconcile(XDF_UI.cycleMonth, showWin, XDF_UI.localMode || 'cycle');
      XDF_UI.recon = res;
      if (!res.previewOnly) {
        playSound('stamp');
        render();
      }
    } catch (err) {
      XDF_UI.error = err.message || '抓取失败';
    } finally {
      XDF_UI.loading = false;
      renderXdfSheetView();
    }
  }

  function sheetXdfReconcile(preferredCycleMonth = '', autoStart = false, fromReportMonth = '') {
    if (fromReportMonth) {
      XDF_UI.cycleMonth = fromReportMonth;
      XDF_UI.localMode = 'cycle';
    } else {
      XDF_UI.cycleMonth = preferredCycleMonth || DB.xdf.defaultCycleMonth(DB.today.date);
      XDF_UI.localMode = 'cycle';
    }
    XDF_UI.loading = false;
    XDF_UI.error = '';
    XDF_UI.recon = null;
    XDF_UI.aiRes = null;
    XDF_UI.open = true;
    isSheetOpen = true;
    renderXdfSheetView();
    if (autoStart) {
      runXdfCrawlNow(false);
    }
  }

  function sheetDeepSeekConfig() {
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>DeepSeek 核账配置</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <form id="dsCfgForm" autocomplete="off">
        <div class="field"><label>API Endpoint</label><input name="endpoint" value="${esc(DB.settings.deepseekEndpoint || 'https://api.deepseek.com')}" required></div>
        <div class="field"><label>Model（自动回退 deepseek-chat）</label><input name="model" value="${esc(DB.settings.deepseekModel || 'deepseek-v4-flash')}" required></div>
        <div class="field"><label>API Key</label><input name="apiKey" value="${esc(DB.settings.deepseekApiKey || '')}" required></div>
        <div class="field-row">
          <div class="field"><label>新东方账号</label><input name="xdfUser" value="${esc(DB.settings.xdfUsername || '')}"></div>
          <div class="field"><label>新东方密码</label><input name="xdfPass" value="${esc(DB.settings.xdfPassword || '')}"></div>
        </div>
        <button class="btn-primary" type="submit">保存配置</button>
      </form>
    `);
    $('#dsCfgForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      DB.settings.deepseekEndpoint = String(fd.get('endpoint') || '').trim();
      DB.settings.deepseekModel = String(fd.get('model') || '').trim();
      DB.settings.deepseekApiKey = String(fd.get('apiKey') || '').trim();
      DB.settings.xdfUsername = String(fd.get('xdfUser') || '').trim();
      DB.settings.xdfPassword = String(fd.get('xdfPass') || '').trim();
      const defApi = DB.getAgentApis ? DB.getAgentApis().find(x => x.id === 'default') : null;
      if (defApi && DB.saveAgentApi) {
        DB.saveAgentApi({
          id: 'default',
          name: defApi.name || '默认 DeepSeek',
          endpoint: DB.settings.deepseekEndpoint,
          model: DB.settings.deepseekModel,
          apiKey: DB.settings.deepseekApiKey
        });
      } else {
        DB.saveSettings();
      }
      playSound('stamp');
      closeSheet();
      toast('已保存核账配置');
    });
  }

  /* ==========================================================================
     学生档案抽屉 & 新增/编辑学生抽屉
     ========================================================================== */
  function sheetStudentDossier(stuId) {
    const s = DB.students.find(x => Number(x.id) === Number(stuId));
    if (!s) return;
    const stuLessons = [];
    DB.monthKeys.forEach(k => {
      DB.months[k].days.forEach(d => {
        d.lessons.forEach(l => {
          if (Number(l.student_id) === Number(s.id) || l.name === s.name) {
            stuLessons.push({ ...l, dayLabel: d.label });
          }
        });
      });
    });
    stuLessons.sort((a, b) => `${b.date} ${b.t}`.localeCompare(`${a.date} ${a.t}`));
    const totalEarned = stuLessons.reduce((a, l) => a + l.amount, 0);
    const unpaidEarned = stuLessons.filter(l => !l.paid).reduce((a, l) => a + l.amount, 0);

    const normStatus = s.status === 'active' ? 'active' : 'inactive';
    const statusBtns = ['active', 'inactive'].map(k => `
      <button type="button" class="qtag" data-quick-stu-status="${s.id}|${k}" style="${normStatus === k ? 'border-style:solid;border-color:var(--brand);background:var(--brand);color:var(--brand-ink);font-weight:700' : ''}">
        ${STATUS[k].text}${normStatus === k ? ' ✓' : ''}
      </button>`).join('');

    const dossierGridHTML = s.isPrepaid ? `
      <div class="dossier-grid">
        <div class="dossier-stat"><small>预付累计</small><b>${fmtH(s.prepaidTotalHours)}h（${money(s.prepaidTotalAmount)}）</b></div>
        <div class="dossier-stat"><small>已上课时</small><b>${fmtH(s.prepaidTaughtHours)}h${s.prepaidPendingHours > 0 ? ` <span style="font-size:11px;color:var(--ink-2)">(待${fmtH(s.prepaidPendingHours)}h)</span>` : ''}</b></div>
        <div class="dossier-stat" data-calibrate-hours="${s.id}" style="cursor:pointer"><small>剩余课时 (点此改)</small><b style="color:${s.prepaidRemainingHours <= 2 ? 'var(--settle-color)' : 'var(--ok)'}">${fmtH(s.prepaidRemainingHours)} 小时 ›</b></div>
        <div class="dossier-stat"><small>结算方式</small><b>预付课时</b></div>
      </div>` : `
      <div class="dossier-grid">
        <div class="dossier-stat"><small>课酬标准</small><b>¥${s.rate} / ${s.minutes}分钟</b></div>
        <div class="dossier-stat"><small>结算方式</small><b>${esc(s.settle)}</b></div>
        <div class="dossier-stat"><small>本月课值 (${s.monthHours}h)</small><b>${money(s.month)}</b></div>
        <div class="dossier-stat"><small>累计课值 (${stuLessons.length}节)</small><b>${money(totalEarned)}${unpaidEarned ? ` <span style="font-size:11px;color:var(--warn)">(待收${money(unpaidEarned)})</span>` : ''}</b></div>
      </div>`;

    const actionBtnsHTML = s.isPrepaid ? `
      <div class="btn-row" style="margin-bottom:8px">
        <button class="btn-primary" data-prepaid-recharge="${s.id}" data-recharge-from="dossier">${ICON.plus} 充值课时</button>
        <button class="btn-ghost" data-stu-schedule="${s.id}">${ICON.plus} 为TA排课</button>
      </div>
      <button class="btn-ghost" style="margin-top:0;margin-bottom:14px" data-stu-edit="${s.id}">${ICON.edit} 修改卷宗</button>` : `
      <div class="btn-row" style="margin-bottom:14px">
        <button class="btn-primary" data-stu-schedule="${s.id}">${ICON.plus} 为TA排课</button>
        <button class="btn-ghost" data-stu-edit="${s.id}">${ICON.edit} 修改卷宗</button>
      </div>`;

    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head">
        <div style="display:flex;align-items:center;gap:8px">
          <h2>${esc(s.name)}</h2>
          <div class="quick-tags" style="margin:0">${statusBtns}</div>
        </div>
        <button class="icon-close" data-close>${ICON.close}</button>
      </div>
      ${dossierGridHTML}
      <div class="dossier-meta">
        <div><span>来源/机构</span><strong>${esc(s.agency)}</strong></div>
        <div><span>所授科目</span><strong>${esc(s.subject)}</strong></div>
        ${(s.school || s.grade || s.major) ? `<div><span>学校年级</span><strong>${esc([s.school, s.grade, s.major].filter(Boolean).join(' · '))}</strong></div>` : ''}
        ${s.phone ? `<div><span>联系电话</span><strong data-copy="${esc(s.phone)}" style="text-decoration:underline;cursor:pointer">${esc(s.phone)} (点此复制)</strong></div>` : ''}
        <div><span>备课批注</span><strong>${esc(s.note || '暂无批注')}</strong></div>
      </div>
      ${actionBtnsHTML}
      <div class="panel-head" style="margin-bottom:6px">
        <h2>授业记录 (${stuLessons.length} 节)</h2>
      </div>
      <div class="drill-list" style="max-height:28vh">
        ${stuLessons.length ? stuLessons.slice(0, 25).map(l => `
          <div class="drill-row" data-open-lesson="${l.id}">
            <span class="dr-time">${l.date.slice(5)}</span>
            <span class="dr-main">
              <b>${l.t}–${addEndTime(l.t, l.dur)} ${esc(l.subject)}</b>
              <small>${l.isPrepaid
                ? `${l.done || l.date <= DB.today.date ? '已上课' : '待上课'}${l.note ? ` · ${esc(l.note)}` : ''}`
                : `应结日 ${l.receivable_date} · ${l.done ? '已上完' : '待上课'}${l.note ? ` · ${esc(l.note)}` : ''}`}</small>
            </span>
            ${l.isPrepaid ? `
              <span class="dr-amt">计${fmtH(l.hours ?? l.dur / 60)}h</span>
              <span class="pill ${l.done || l.date <= DB.today.date ? 'ok' : 'pause'}">${l.done || l.date <= DB.today.date ? '已上' : '待上'}</span>
            ` : `
              <span class="dr-amt">${money(l.amount)}</span>
              <span class="pill ${l.paid ? 'ok' : 'warn'}">${l.paid ? '已收' : '待收'}</span>
            `}
          </div>`).join('') : '<div class="rep-empty">暂无排课记录，点上方「为TA排课」新增</div>'}
      </div>
    `);
  }

  function sheetPrepaidRecharge(stuId, fromView = 'dossier') {
    const s = DB.students.find(x => Number(x.id) === Number(stuId));
    if (!s) return;
    const rcList = s.recharges || [];
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head">
        <h2>${esc(s.name)} · 充值课时</h2>
        <button class="icon-close" data-close>${ICON.close}</button>
      </div>
      <form id="rechargeForm" autocomplete="off" style="margin-top:8px">
        <div class="field-row">
          <div class="field">
            <label>所收金额 *</label>
            <input name="amount" type="number" step="0.01" min="0" inputmode="decimal" placeholder="输入金额（元）" required>
          </div>
          <div class="field">
            <label>课时 *</label>
            <input name="hours" type="number" step="0.25" min="0.25" inputmode="decimal" placeholder="输入课时（小时）" required>
          </div>
        </div>
        <button class="btn-primary" type="submit">确认充值</button>
      </form>
      ${rcList.length ? `
        <div class="panel-head" style="margin:14px 0 6px">
          <h2>充值记录 (${rcList.length} 笔)</h2>
        </div>
        <div class="drill-list" style="max-height:24vh">
          ${rcList.map(rc => `
            <div class="drill-row" style="cursor:default">
              <span class="dr-time">${rc.date.slice(5)}</span>
              <span class="dr-main">
                <b>+${fmtH(rc.hours)} 小时</b>
                <small>${rc.date}</small>
              </span>
              <span class="dr-amt">${money(rc.amount)}</span>
              <button type="button" class="od-btn" data-del-recharge="${rc.id}|${s.id}|${fromView}">删除</button>
            </div>`).join('')}
        </div>` : ''}
    `);

    const form = $('#rechargeForm');
    form?.addEventListener('submit', e => {
      e.preventDefault();
      const fd = new FormData(form);
      const amount = Number(fd.get('amount') || 0);
      const hours = Number(fd.get('hours') || 0);
      if (!(hours > 0)) {
        toast('请填写大于 0 的课时');
        form.elements.hours.focus();
        return;
      }
      DB.addPrepaidRecharge(s.id, amount, hours, DB.today.date);
      playSound('coin');
      render();
      const updated = DB.students.find(x => Number(x.id) === Number(s.id));
      if (fromView === 'drill' && updated) openPrepaidStudentDrill(updated);
      else sheetStudentDossier(s.id);
      toast(`已充值 +${fmtH(hours)}小时（${money(amount)} 已记入今日账册）`);
    });
  }

  function sheetCalibrateHours(stuId) {
    const s = DB.students.find(x => Number(x.id) === Number(stuId));
    if (!s) return;
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head">
        <h2>${esc(s.name)} · 设置剩余课时</h2>
        <button class="icon-close" data-close>${ICON.close}</button>
      </div>
      <form id="calibrateHoursForm" autocomplete="off" style="margin-top:8px">
        <div class="field">
          <label>当前剩余课时 (小时)</label>
          <input name="remaining" type="number" step="0.25" inputmode="decimal" value="${fmtH(s.prepaidRemainingHours)}" required>
        </div>
        <div class="btn-row">
          <button class="btn-primary" type="submit">保存剩余课时</button>
          <button class="btn-ghost" type="button" data-open-stu-id="${s.id}">返回</button>
        </div>
      </form>
    `);
    $('#calibrateHoursForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const val = Number(new FormData(e.target).get('remaining') || 0);
      DB.setStudentRemainingHours(s.id, val);
      playSound('stamp');
      render();
      sheetStudentDossier(s.id);
      toast(`已更新剩余课时为 ${fmtH(val)} 小时`);
    });
  }

  function sheetStudentForm(stuId = null) {
    const item = stuId ? DB.students.find(x => Number(x.id) === Number(stuId)) : null;
    const editing = !!item;
    const agOpts = `<option value="">个人直客 / 自己开发</option>` + DB.agencies.map(a =>
      `<option value="${a.id}" ${item && Number(item.agency_id) === Number(a.id) ? 'selected' : ''}>${esc(a.name)} (¥${a.rate}/${a.minutes}m · ${esc(a.settle)})</option>`
    ).join('');
    const sType = item ? (item.settlement_type || 'per_lesson') : 'per_lesson';
    const sOffset = item ? (item.settlement_offset || 'current') : 'current';
    const sWeekday = item && item.settlement_weekday !== null && item.settlement_weekday !== undefined ? String(item.settlement_weekday) : '5';
    const sDay = item && item.settlement_day ? item.settlement_day : 15;

    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>${editing ? `编辑 · ${esc(item.name)}` : '新增学生'}</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <form id="stuForm" autocomplete="off">
        <input type="hidden" name="id" value="${item ? item.id : ''}">
        <div class="field-row">
          <div class="field"><label>门生姓名 *</label><input name="name" value="${esc(item ? item.name : '')}" placeholder="例如 林子涵" required></div>
          <div class="field"><label>状态</label>
            <select name="status">
              ${[['active', '在学'], ['inactive', '未学']].map(([k, v]) =>
                `<option value="${k}" ${((item && item.status !== 'active') ? 'inactive' : 'active') === k ? 'selected' : ''}>${v}</option>`
              ).join('')}
            </select>
          </div>
        </div>
        <div class="field"><label>所属机构 / 渠道</label>
          <select name="agency_id" id="stuAgencySelect">${agOpts}</select>
        </div>
        <div class="field">
          <label>所授课程</label>
          <input name="subject_name" id="stuSubjectInput" value="${esc(item ? (item.subject_name || item.subject) : '')}" placeholder="例如 Python / 数据结构">
          <div class="quick-tags">
            ${SUBJECT_HINTS.slice(0, 7).map(sub => `<button type="button" class="qtag" data-fill-sub="${esc(sub)}">${esc(sub)}</button>`).join('')}
          </div>
        </div>
        <div class="field-row-3" id="stuSettleRow" style="${sType === 'prepaid' ? 'grid-template-columns:1fr' : ''}">
          <div class="field"><label>结算方式</label>
            <select name="settlement_type" id="stuSettleType">
              <option value="per_lesson" ${sType === 'per_lesson' ? 'selected' : ''}>次结</option>
              <option value="weekly" ${sType === 'weekly' ? 'selected' : ''}>周结</option>
              <option value="monthly" ${sType === 'monthly' ? 'selected' : ''}>月结</option>
              <option value="prepaid" ${sType === 'prepaid' ? 'selected' : ''}>预付课时</option>
            </select>
          </div>
          <div class="field stu-non-prepaid" style="${sType === 'prepaid' ? 'display:none' : ''}"><label>本期 / 下期</label>
            <select name="settlement_offset">
              <option value="current" ${sOffset === 'current' ? 'selected' : ''}>本周/本月</option>
              <option value="next" ${sOffset === 'next' ? 'selected' : ''}>下周/下月</option>
            </select>
          </div>
          <div class="field stu-non-prepaid" style="${sType === 'prepaid' ? 'display:none' : ''}"><label>结算日 (周几/几号)</label>
            <input name="settlement_day" type="number" min="0" max="31" value="${sType === 'weekly' ? sWeekday : sDay}" placeholder="周五填5/月结填15">
          </div>
        </div>
        <div class="field-row" id="stuFeeRow" style="${sType === 'prepaid' ? 'display:none' : ''}">
          <div class="field"><label>单次课酬 (元)</label><input name="billing_amount" type="number" step="0.01" inputmode="decimal" value="${item && item.rate ? item.rate : 160}"></div>
          <div class="field"><label>计费时长 (分钟)</label><input name="billing_minutes" type="number" inputmode="numeric" value="${item ? item.minutes : 60}"></div>
        </div>
        <div class="field" id="stuPrepaidRow" style="${sType === 'prepaid' ? '' : 'display:none'}">
          <label>当前剩余课时 (小时)</label>
          <input name="target_remaining_hours" type="number" step="0.25" inputmode="decimal" value="${item && item.isPrepaid ? fmtH(item.prepaidRemainingHours) : ''}" placeholder="选填，也可保存后点「+ 充值课时」">
        </div>
        <div class="field-row">
          <div class="field"><label>学校 / 年级</label><input name="school" value="${esc(item ? [item.school, item.grade].filter(Boolean).join(' ') : '')}" placeholder="选填，如 浙大 大二"></div>
          <div class="field"><label>联系电话</label><input name="phone" inputmode="tel" value="${esc(item ? item.phone : '')}" placeholder="选填"></div>
        </div>
        <div class="field"><label>备课批注</label><input name="note" value="${esc(item ? item.note : '')}" placeholder="选填，如 基础薄弱需补指针"></div>
        <button class="btn-primary" type="submit">${editing ? '火漆保存修订' : '记入名册'}</button>
        ${editing
          ? `<button class="btn-danger" type="button" data-delete-stu="${item.id}">销毁该学生档案</button>`
          : `<button class="btn-ghost" type="button" id="saveNextStu">保存并继续录入下一位</button>`}
      </form>`);

    const form = $('#stuForm');
    const syncSettleFields = () => {
      const isPre = form.elements.settlement_type?.value === 'prepaid';
      const feeRow = $('#stuFeeRow');
      const settleRow = $('#stuSettleRow');
      const preRow = $('#stuPrepaidRow');
      if (feeRow) feeRow.style.display = isPre ? 'none' : '';
      if (settleRow) settleRow.style.gridTemplateColumns = isPre ? '1fr' : '';
      if (preRow) preRow.style.display = isPre ? '' : 'none';
      $$('.stu-non-prepaid', form).forEach(el => { el.style.display = isPre ? 'none' : ''; });
    };
    $('#stuSettleType')?.addEventListener('change', syncSettleFields);
    $('#stuAgencySelect')?.addEventListener('change', e => {
      const ag = DB.agencies.find(a => String(a.id) === e.target.value);
      if (!ag) return;
      form.elements.billing_amount.value = ag.rate;
      form.elements.billing_minutes.value = ag.minutes;
      form.elements.settlement_type.value = ag.settlement_type || 'monthly';
      form.elements.settlement_offset.value = ag.settlement_offset || 'next';
      form.elements.settlement_day.value = ag.settlement_type === 'weekly' ? (ag.settlement_weekday ?? 5) : (ag.settlement_day ?? 15);
      syncSettleFields();
      toast(`已带入【${ag.name}】默认课酬与结算规则`);
    });

    const submit = keepOpen => {
      const fd = new FormData(form);
      const name = String(fd.get('name') || '').trim();
      if (!name) { form.elements.name.focus(); return; }
      const stType = String(fd.get('settlement_type') || 'per_lesson');
      const dayNum = Number(fd.get('settlement_day') || 15);
      const saved = DB.saveStudent({
        id: fd.get('id') || null,
        name,
        status: fd.get('status'),
        agency_id: fd.get('agency_id') || null,
        subject_name: fd.get('subject_name'),
        billing_amount: stType === 'prepaid' ? 0 : fd.get('billing_amount'),
        billing_minutes: stType === 'prepaid' ? 60 : fd.get('billing_minutes'),
        settlement_type: stType,
        settlement_offset: fd.get('settlement_offset'),
        settlement_weekday: stType === 'weekly' ? Math.min(6, Math.max(0, dayNum)) : null,
        settlement_day: stType === 'monthly' ? Math.min(31, Math.max(1, dayNum)) : null,
        target_remaining_hours: stType === 'prepaid' ? fd.get('target_remaining_hours') : '',
        school: fd.get('school'),
        phone: fd.get('phone'),
        note: fd.get('note')
      });
      playSound('stamp');
      render();
      if (keepOpen) {
        form.reset();
        form.elements.name.focus();
        toast(`已录入 ${saved.name}，可继续输入`);
      } else {
        closeSheet();
        toast(editing ? `已修订 ${saved.name}` : `已录入 ${saved.name}`);
      }
    };
    form.addEventListener('submit', e => { e.preventDefault(); submit(false); });
    $('#saveNextStu')?.addEventListener('click', () => submit(true));
  }

  /* ==========================================================================
     新增 / 编辑课程抽屉 (含自然语言速记排课)
     ========================================================================== */
  function targetDay() {
    const month = currentMonth();
    if (S.sview === 'month') return month.days[Math.min(S.mday, month.days.length - 1)];
    const week = currentWeek();
    const wd = week.days[S.day] || week.days[0];
    return wd.dayObj || dayByDate(wd.dateFull) || month.days[0];
  }

  function sheetLessonForm(opts = {}) {
    const editingLesson = opts.lessonId ? findLessonById(opts.lessonId)?.lesson : null;
    const day = opts.day || (editingLesson ? dayByDate(editingLesson.date) : targetDay());
    const initDate = editingLesson ? editingLesson.date : (day ? day.date : DB.today.date);
    const preStu = opts.studentId ? DB.students.find(s => Number(s.id) === Number(opts.studentId)) : null;
    const stuPool = DB.students.filter(s => s.status === 'active');
    const initName = editingLesson ? editingLesson.name : (preStu ? preStu.name : (stuPool[0]?.name || ''));
    const initSubject = editingLesson ? editingLesson.subject : (preStu ? preStu.subject : (stuPool[0]?.subject || ''));
    const initStuObj = stuPool.find(s => s.name === initName) || null;
    const initIsPrepaid = Boolean(initStuObj && initStuObj.isPrepaid);

    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head">
        <h2>${editingLesson ? '修改排课' : '新增排课'}</h2>
        <button class="icon-close" data-close>${ICON.close}</button>
      </div>
      ${!editingLesson ? `
      <div class="nlp-box">
        <div class="nlp-row">
          <input id="nlpInput" placeholder="一句话速记：如 明天下午3点给张同学上数据结构 90分钟" value="${esc(opts.prefillNlp || '')}">
          <button type="button" id="nlpParseBtn">解析</button>
        </div>
        <div class="nlp-status" id="nlpStatus" style="display:none"></div>
      </div>` : ''}

      <form id="lessonForm" autocomplete="off">
        <input type="hidden" name="id" value="${editingLesson ? editingLesson.id : ''}">
        <div class="field-row">
          <div class="field stu-combo" id="lessonStuCombo">
            <label>在学学生 *</label>
            <div class="stu-combo-wrap">
              <input name="name" id="lessonStuInput" value="${esc(initName)}" placeholder="输入姓名或点 ▾" autocomplete="off" required>
              <button type="button" class="stu-combo-arrow" id="lessonStuToggle" aria-label="展开学生列表">▾</button>
            </div>
            <div class="stu-combo-menu" id="lessonStuMenu" role="listbox"></div>
          </div>
          <div class="field">
            <label>上课日期</label>
            <input name="date" type="date" value="${initDate}" required>
          </div>
        </div>
        <div class="field-row-3">
          <div class="field"><label>开始时间</label><input name="t" type="time" value="${editingLesson ? editingLesson.t : '15:00'}" required></div>
          <div class="field"><label>时长 (分钟)</label><input name="dur" type="number" inputmode="numeric" value="${editingLesson ? editingLesson.dur : 90}" min="15" step="15"></div>
          <div class="field"><label>授课方式</label>
            <select name="mode">
              <option value="线上" ${(!editingLesson || editingLesson.mode === '线上') ? 'selected' : ''}>线上</option>
              <option value="线下" ${(editingLesson && editingLesson.mode === '线下') ? 'selected' : ''}>线下</option>
            </select>
          </div>
        </div>
        <div class="field-row" id="lessonSubFeeRow" style="${initIsPrepaid ? 'grid-template-columns:1fr' : ''}">
          <div class="field"><label>课程科目</label><input name="subject" id="lessonSubInput" value="${esc(initSubject)}" placeholder="默认跟随学生科目"></div>
          <div class="field" id="lessonFixedField" style="${initIsPrepaid ? 'display:none' : ''}"><label>固定总价 (仅临时任务填)</label><input name="fixed_amount" type="number" step="0.01" value="${editingLesson && editingLesson.fixed_amount ? editingLesson.fixed_amount : ''}" placeholder="留空则按课时费算"></div>
        </div>
        <div class="field"><label>课堂批注</label><input name="note" value="${esc(editingLesson ? editingLesson.note : '')}" placeholder="选填，如 讲解第三章习题"></div>
        <button class="btn-primary" type="submit">${editingLesson ? '保存修订' : '记入课历'}</button>
      </form>`);

    const form = $('#lessonForm');
    const combo = $('#lessonStuCombo');
    const stuInp = $('#lessonStuInput');
    const stuMenu = $('#lessonStuMenu');
    const stuToggle = $('#lessonStuToggle');

    function renderStuComboMenu(showAll = false) {
      if (!stuMenu || !stuInp) return;
      const q = showAll ? '' : stuInp.value.trim().toLowerCase();
      // 排课仅匹配「在学」学生 (s.status === 'active')
      const matched = DB.students.filter(s => {
        if (s.status !== 'active') return false;
        if (!q) return true;
        const hay = `${s.name} ${s.subject} ${s.agency} ${s.note || ''}`.toLowerCase();
        return hay.includes(q);
      }).slice(0, 35);

      if (!matched.length) {
        stuMenu.innerHTML = `<div class="stu-combo-empty">未匹配到在学学生，将作为「临时学生」排课（可在下方填固定总价）</div>`;
        return;
      }
      stuMenu.innerHTML = matched.map(s => `
        <button type="button" class="stu-combo-opt ${s.name === stuInp.value.trim() ? 'matched' : ''}" data-pick-stu-name="${esc(s.name)}" data-pick-stu-sub="${esc(s.subject)}">
          <span><b>${esc(s.name)}</b> <small>· ${esc(s.subject)}</small></span>
          <small>${s.isPrepaid ? `预付 · 余${fmtH(s.prepaidRemainingHours)}h` : `${esc(s.agency)} · ¥${s.rate}/${s.minutes}m`}</small>
        </button>`).join('');
    }

    function syncLessonStudentPrepaidUI() {
      const exact = DB.students.find(s => s.status === 'active' && s.name.toLowerCase() === (stuInp?.value || '').trim().toLowerCase());
      const isPre = Boolean(exact && exact.isPrepaid);
      const row = $('#lessonSubFeeRow');
      const ff = $('#lessonFixedField');
      if (row) row.style.gridTemplateColumns = isPre ? '1fr' : '';
      if (ff) ff.style.display = isPre ? 'none' : '';
    }

    function openStuCombo(showAll = false) {
      if (!combo) return;
      renderStuComboMenu(showAll);
      combo.classList.add('open');
    }

    function closeStuCombo() {
      combo?.classList.remove('open');
    }

    stuInp?.addEventListener('focus', () => openStuCombo(true));
    stuInp?.addEventListener('click', () => openStuCombo(true));
    stuInp?.addEventListener('input', () => {
      openStuCombo(false);
      const exact = DB.students.find(s => s.status === 'active' && s.name.toLowerCase() === stuInp.value.trim().toLowerCase());
      if (exact && form.elements.subject) {
        form.elements.subject.value = exact.subject;
      }
      syncLessonStudentPrepaidUI();
    });
    stuToggle?.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      if (combo?.classList.contains('open')) {
        closeStuCombo();
      } else {
        openStuCombo(true);
        stuInp?.focus();
      }
    });
    stuMenu?.addEventListener('click', e => {
      const opt = e.target.closest('[data-pick-stu-name]');
      if (!opt) return;
      e.preventDefault();
      e.stopPropagation();
      stuInp.value = opt.dataset.pickStuName || '';
      if (form.elements.subject && opt.dataset.pickStuSub && opt.dataset.pickStuSub !== '未填课程') {
        form.elements.subject.value = opt.dataset.pickStuSub;
      }
      syncLessonStudentPrepaidUI();
      closeStuCombo();
    });

    const runNlp = () => {
      const txt = $('#nlpInput')?.value.trim();
      if (!txt) { $('#nlpInput')?.focus(); return; }
      const parsed = DB.parseQuickSchedule(txt, initDate);
      if (!parsed) return;
      form.elements.name.value = parsed.name;
      form.elements.date.value = parsed.date;
      form.elements.t.value = parsed.t;
      form.elements.dur.value = parsed.dur;
      form.elements.subject.value = parsed.subject;
      form.elements.mode.value = parsed.mode;
      if (parsed.fixed_amount !== null) form.elements.fixed_amount.value = parsed.fixed_amount;
      syncLessonStudentPrepaidUI();
      const stEl = $('#nlpStatus');
      if (stEl) {
        stEl.style.display = 'block';
        stEl.innerHTML = `<span style="color:var(--ok);font-weight:700">✓ </span>${esc(parsed.date)} ${parsed.t} · <b>${esc(parsed.name)}</b> · ${esc(parsed.subject)} (${parsed.dur}m)`;
      }
      playSound('done');
    };

    $('#nlpParseBtn')?.addEventListener('click', runNlp);
    $('#nlpInput')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); runNlp(); } });
    if (opts.prefillNlp) setTimeout(runNlp, 120);

    form.addEventListener('submit', e => {
      e.preventDefault();
      const fd = new FormData(form);
      const saved = DB.saveLesson({
        id: fd.get('id') || null,
        name: fd.get('name'),
        date: fd.get('date'),
        t: fd.get('t'),
        dur: fd.get('dur'),
        mode: fd.get('mode'),
        subject: fd.get('subject'),
        fixed_amount: fd.get('fixed_amount'),
        note: fd.get('note')
      });
      const targetM = saved.starts_at.slice(0, 7);
      if (DB.months[targetM]) {
        S.mmonth = targetM;
        S.mday = Number(saved.starts_at.slice(8, 10)) - 1;
      }
      closeSheet();
      playSound('stamp');
      render();
      toast(`${editingLesson ? '已修订' : '已排课'}：${fd.get('name')} ${saved.starts_at.slice(5, 16)}`);
    });
  }

  /* ==========================================================================
     合作机构管理抽屉 (Agencies List & Edit)
     ========================================================================== */
  function sheetAgenciesList() {
    const rows = DB.agencies.map(a => `
      <button class="agency-item" data-edit-agency="${a.id}">
        <div class="ag-main">
          <div class="ag-top">
            <b>${esc(a.name)}</b>
            <span class="pill ${a.status === 'active' ? 'ok' : 'pause'}">${a.status === 'active' ? '合作中' : '暂停'}</span>
          </div>
          <div class="ag-sub">默认课酬：¥${a.rate} / ${a.minutes}分钟 · ${esc(a.settle)}</div>
          <div class="ag-sub" style="color:var(--ink-3)">在学 ${a.active_students} 人 · 未学 ${a.inactive_students || 0} 人${a.commission_note ? ` · ${esc(a.commission_note)}` : ''}</div>
        </div>
        <div class="ag-right">
          <b>${money(a.month_receivable)}</b>
          <small>点击修订 ›</small>
        </div>
      </button>`).join('');

    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>合作机构 (${DB.agencies.length} 家)</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <div class="agency-grid" style="max-height:58vh;overflow-y:auto;padding-right:2px;margin-top:8px">${rows}</div>
      <button class="btn-primary" data-act="new-agency">${ICON.plus} 新增合作机构</button>
    `);
  }

  function sheetAgencyForm(agId = null) {
    const a = agId ? DB.agencies.find(x => Number(x.id) === Number(agId)) : null;
    const editing = !!a;
    const sType = a ? (a.settlement_type || 'monthly') : 'monthly';
    const sOffset = a ? (a.settlement_offset || 'next') : 'next';
    const sVal = a ? (sType === 'weekly' ? (a.settlement_weekday ?? 5) : (a.settlement_day ?? 15)) : 15;

    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>${editing ? `修订机构 · ${esc(a.name)}` : '新增合作机构'}</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <form id="agForm" autocomplete="off">
        <input type="hidden" name="id" value="${a ? a.id : ''}">
        <div class="field-row">
          <div class="field"><label>机构名称 *</label><input name="name" value="${esc(a ? a.name : '')}" placeholder="例如 新东方 / 高途" required></div>
          <div class="field"><label>合作状态</label>
            <select name="status">
              <option value="active" ${(!a || a.status === 'active') ? 'selected' : ''}>合作中</option>
              <option value="paused" ${(a && a.status === 'paused') ? 'selected' : ''}>暂停合作</option>
            </select>
          </div>
        </div>
        <div class="field-row">
          <div class="field"><label>默认单次课酬 (元)</label><input name="default_billing_amount" type="number" step="0.01" value="${a ? a.rate : 160}"></div>
          <div class="field"><label>默认计费时长 (分钟)</label><input name="default_billing_minutes" type="number" value="${a ? a.minutes : 60}"></div>
        </div>
        <div class="field-row-3">
          <div class="field"><label>结算方式</label>
            <select name="settlement_type">
              <option value="monthly" ${sType === 'monthly' ? 'selected' : ''}>月结</option>
              <option value="weekly" ${sType === 'weekly' ? 'selected' : ''}>周结</option>
              <option value="per_lesson" ${sType === 'per_lesson' ? 'selected' : ''}>次结</option>
            </select>
          </div>
          <div class="field"><label>结算周期</label>
            <select name="settlement_offset">
              <option value="next" ${sOffset === 'next' ? 'selected' : ''}>下周/下月</option>
              <option value="current" ${sOffset === 'current' ? 'selected' : ''}>本周/本月</option>
            </select>
          </div>
          <div class="field"><label>结算日 (周几/几号)</label>
            <input name="settlement_day" type="number" min="0" max="31" value="${sVal}">
          </div>
        </div>
        <div class="field-row">
          <div class="field"><label>对接联系人</label><input name="contact_name" value="${esc(a ? a.contact_name : '')}" placeholder="选填，如 王老师"></div>
          <div class="field"><label>联系方式</label><input name="contact_phone" value="${esc(a ? a.contact_phone : '')}" placeholder="选填"></div>
        </div>
        <div class="field"><label>报课与发薪说明</label><input name="commission_note" value="${esc(a ? a.commission_note : '')}" placeholder="如 每月10~15号上平台核对课时"></div>
        ${editing ? `
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--brand);margin:6px 0 10px;font-weight:600">
            <input type="checkbox" name="sync_students" value="1" checked style="width:16px;height:16px">
            同步更新该机构名下全部 ${a.total_students} 位门生的课酬与结算规则
          </label>` : ''}
        <button class="btn-primary" type="submit">${editing ? '火漆保存机构盟约' : '保存新机构'}</button>
        <button class="btn-ghost" type="button" data-act="open-agencies">返回机构名录</button>
      </form>`);

    $('#agForm').addEventListener('submit', e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const stType = String(fd.get('settlement_type') || 'monthly');
      const dNum = Number(fd.get('settlement_day') || 15);
      const sync = !!fd.get('sync_students');
      const res = DB.saveAgency({
        id: fd.get('id') || null,
        name: fd.get('name'),
        status: fd.get('status'),
        default_billing_amount: fd.get('default_billing_amount'),
        default_billing_minutes: fd.get('default_billing_minutes'),
        settlement_type: stType,
        settlement_offset: fd.get('settlement_offset'),
        settlement_weekday: stType === 'weekly' ? Math.min(6, Math.max(0, dNum)) : null,
        settlement_day: stType === 'monthly' ? Math.min(31, Math.max(1, dNum)) : null,
        contact_name: fd.get('contact_name'),
        contact_phone: fd.get('contact_phone'),
        commission_note: fd.get('commission_note')
      }, sync);
      playSound('stamp');
      render();
      closeSheet();
      toast(sync && res.syncedCount ? `已更新【${res.record.name}】并同步 ${res.syncedCount} 位门生` : `已保存机构【${res.record.name}】`);
    });
  }

  /* ==========================================================================
     每周目录自动读写 (Weekly Folder Auto-Load & Auto-Save)
     ========================================================================== */
  function sheetFolderSetup(isFirstLaunch = false) {
    const has = DB.sync.hasFolder;
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head">
        <h2>${isFirstLaunch ? '选择自动保存目录' : '自动保存目录'}</h2>
        <button class="icon-close" data-close>${ICON.close}</button>
      </div>
      <div class="guide" style="margin:6px 0 12px">
        <div class="guide-row">
          <b>当前目录</b>
          <span>${has ? esc(DB.sync.folderName) : '未绑定'}</span>
        </div>
        <div class="guide-row">
          <b>本周存档文件</b>
          <span><code>${esc(DB.sync.weekFile)}</code></span>
        </div>
      </div>
      <button class="btn-primary" data-act="pick-sync-folder">
        ${ICON.building} ${has ? '更换保存文件夹' : '选择手机文件夹'}
      </button>
      ${has ? `<button class="btn-ghost" data-act="open-week-files">查看每周 JSON 存档 (${DB.sync.files.length || 1} 周)</button>` : `<button class="btn-ghost" data-close>稍后设置</button>`}
    `);
  }

  function sheetWeekFiles() {
    const files = DB.sync.files && DB.sync.files.length ? DB.sync.files : (DB.sync.hasFolder ? [DB.sync.weekFile] : []);
    const listHtml = files.length ? files.map(fname => {
      const isCur = fname === DB.sync.weekFile;
      return `
        <div class="od-row" style="padding:10px 12px;margin-bottom:6px;background:var(--surface);border:1px solid var(--line);border-radius:8px">
          <span class="od-main">
            <b>${esc(fname)} ${isCur ? '<span class="pill ok" style="margin-left:6px">本周</span>' : ''}</b>
            <small>${isCur ? `上次写入：${esc(DB.sync.lastSavedAt || '刚刚')}` : '历史周存档'}</small>
          </span>
          <button class="od-btn ${isCur ? 'ok' : ''}" data-load-week-file="${esc(fname)}">读入</button>
        </div>`;
    }).join('') : `<div class="rep-empty" style="margin:10px 0">未绑定保存文件夹</div>`;

    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>每周 JSON 存档 (${files.length})</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <div style="max-height:48vh;overflow-y:auto;margin:8px 0 12px">${listHtml}</div>
      <div class="btn-row">
        <button class="btn-primary" data-act="force-week-save">立即保存本周</button>
        <button class="btn-ghost" data-act="pick-sync-folder">${DB.sync.hasFolder ? '更换目录' : '选择目录'}</button>
      </div>
    `);
  }

  window.__onSyncFolderPicked = function (ok) {
    if (!ok) {
      toast('未更改自动保存位置');
      return;
    }
    const syncInfo = DB.initFolderSync();
    playSound('stamp');
    closeSheet();
    render();
    if (syncInfo.source === 'this_week') {
      toast(`已绑定并自动读入本周存档：${syncInfo.weekFile}`);
    } else if (syncInfo.source === 'prev_week') {
      toast(`已自动继承上周数据并建立本周：${syncInfo.weekFile}`);
    } else {
      toast(`已绑定位置并自动写入：${syncInfo.weekFile}`);
    }
  };

  window.__onAutoSaveDone = function (ev) {
    if (!ev) return;
    if (ev.ok) {
      DB.sync.hasFolder = true;
      if (ev.folderName) DB.sync.folderName = ev.folderName;
      if (Array.isArray(ev.files)) DB.sync.files = ev.files;
      const el = $('#syncLiveStatus');
      if (el) {
        el.textContent = `已自动覆盖 ${DB.sync.weekFile} · ${DB.sync.lastSavedAt || '刚刚'}`;
      }
    } else if (ev.error) {
      toast('自动保存提示：' + ev.error);
    }
  };

  /* ==========================================================================
     导出 / 导入 / 账本切换抽屉
     ========================================================================== */
  function triggerDownload(filename, content, mime = 'application/json;charset=utf-8') {
    if (window.AndroidTeach && typeof window.AndroidTeach.saveFile === 'function') {
      window.AndroidTeach.saveFile(filename, content, mime);
      return;
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  function sheetExport() {
    const payload = DB.buildExportPayload();
    const jsonStr = JSON.stringify(payload, null, 2);
    const sizeKB = Math.max(1, (jsonStr.length / 1024).toFixed(1));
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>导出数据</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <div class="done" style="padding:12px 0">
        <b>${DB.backup.file}</b>
        <p>${payload.data.students.length} 学生 · ${payload.data.lessons.length} 节课 · ${sizeKB} KB</p>
      </div>
      <button class="btn-primary" id="dlJsonBtn">${ICON.down} 导出 JSON 备份文件</button>
      <div class="btn-row">
        <button class="btn-ghost" id="dlCsvBtn">导出 Excel (CSV)</button>
        <button class="btn-ghost" id="copyJsonBtn">复制 JSON</button>
      </div>`);
    $('#dlJsonBtn')?.addEventListener('click', () => {
      triggerDownload(DB.backup.file, jsonStr);
      toast('已导出 ' + DB.backup.file);
    });
    $('#dlCsvBtn')?.addEventListener('click', () => {
      const csvName = `teach-ledger-${DB.today.date}.csv`;
      triggerDownload(csvName, DB.buildCSV(), 'text/csv;charset=utf-8');
      toast('已导出 ' + csvName);
    });
    $('#copyJsonBtn')?.addEventListener('click', () => {
      copyText(jsonStr, '备份 JSON');
    });
  }

  function sheetImport() {
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>导入备份</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <button class="import-opt" data-pick-import="merge" style="margin-top:8px">
        <b>合并导入 (推荐)</b>
        <span>保留现有数据，合并更新相同记录</span>
      </button>
      <button class="import-opt danger" data-pick-import="replace">
        <b>覆盖导入</b>
        <span>清空当前数据，完整恢复为备份文件状态</span>
      </button>
      <button class="btn-ghost" data-act="paste-import">粘贴 JSON 文本恢复</button>
    `);
  }

  function sheetPasteImport() {
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>粘贴 JSON 恢复</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <div class="field" style="margin-top:8px">
        <textarea id="pasteJsonArea" placeholder='粘贴 JSON 内容…' style="height:140px;font-family:monospace;font-size:11.5px"></textarea>
      </div>
      <div class="btn-row">
        <button class="btn-primary" data-run-paste="merge">合并导入</button>
        <button class="btn-danger" data-run-paste="replace">覆盖导入</button>
      </div>
    `);
  }

  function executeImportObject(obj, strategy) {
    try {
      const res = DB.importPayload(obj, strategy);
      render();
      openSheet(`
        <div class="sheet-grab"></div>
        <div class="done">
          <img src="assets/img/wax-seal.png" alt="" style="width:50px;height:50px">
          <b>${strategy === 'replace' ? '覆盖恢复完成' : '合并导入完成'}</b>
          <p>当前共 ${res.students} 位门生 · ${res.lessons} 节课 · ${res.agencies} 家机构</p>
        </div>
        <button class="btn-primary" data-close>完成</button>`);
      playSound('stamp');
    } catch (err) {
      toast(err.message || '导入失败，JSON 格式有误');
    }
  }

  fileInput?.addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const obj = JSON.parse(String(reader.result || '{}'));
        executeImportObject(obj, S.importStrategy);
      } catch (err) {
        toast('无法解析该 JSON 文件');
      }
      fileInput.value = '';
    };
    reader.readAsText(file);
  });

  function sheetDatasetSwitcher() {
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>切换数据源</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <div style="margin-top:8px">
        ${MODES.map(m => `
          <button class="import-opt ${DB.mode === m.id ? 'on' : ''}" data-mode-pick="${m.id}" style="${DB.mode === m.id ? 'border-color:var(--brand);box-shadow:inset 0 0 0 1px var(--brand)' : ''}">
            <b>${m.name} ${DB.mode === m.id ? '✓' : ''}</b>
            <span>${m.note}</span>
          </button>`).join('')}
      </div>
      <button class="btn-danger" data-act="reset-current-db">重置当前账本</button>
    `);
  }

  function sheetStylePicker() {
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>水墨主题</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <div style="margin-top:8px">
        ${STYLES.map(s => `
          <button class="import-opt" data-style-pick="${s.id}" style="${S.style === s.id ? 'border-color:var(--brand);box-shadow:inset 0 0 0 1px var(--brand)' : ''}">
            <b>${s.name} ${S.style === s.id ? '✓' : ''}</b><span>${s.note}</span>
          </button>`).join('')}
      </div>`);
  }

  function sheetEditProfile() {
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>手札主人署名</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <form id="profileForm" autocomplete="off">
        <div class="field"><label>学者/教师署名</label><input name="teacherName" value="${esc(DB.settings.teacherName)}" required></div>
        <button class="btn-primary" type="submit">加盖火漆保存</button>
      </form>`);
    $('#profileForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const val = String(new FormData(e.target).get('teacherName') || '').trim();
      if (val) {
        DB.settings.teacherName = val;
        DB.saveSettings();
        playSound('stamp');
        render();
        closeSheet();
        toast('已更新手札主人署名');
      }
    });
  }

  /* ==========================================================================
     手势系统一：学生长按/手柄拖拽归类（拖到「潜在」「已流失」「在学」等）
     ========================================================================== */
  let STU_DND = null, DND = null, PRESS = null, GESTURE = null, SUPPRESS = 0, MOVE_CTX = null, MOVE_PICK = null;

  function beginStuDrag(stuCard, px, py) {
    const stuId = Number(stuCard.dataset.stuId);
    const stu = DB.students.find(s => Number(s.id) === stuId);
    if (!stu) return;
    renderStuDropDock(stu.status);
    const sr = screenEl.getBoundingClientRect();
    const cr = stuCard.getBoundingClientRect();
    const ghost = stuCard.cloneNode(true);
    ghost.classList.add('stu-drag-ghost');
    ghost.style.width = cr.width + 'px';
    ghost.style.left = (cr.left - sr.left) + 'px';
    ghost.style.top = (cr.top - sr.top) + 'px';
    screenEl.appendChild(ghost);

    const hint = document.createElement('div');
    hint.className = 'dnd-hint';
    hint.textContent = `拖动【${stu.name}】至顶部标签或底部归档槽`;
    screenEl.appendChild(hint);

    stuCard.classList.add('stu-lifted');
    screenEl.classList.add('stu-drag-mode');
    STU_DND = {
      stu,
      fromStatus: stu.status,
      card: stuCard,
      ghost,
      hint,
      sr,
      offX: px - cr.left,
      offY: py - cr.top,
      px, py,
      targetStatus: null,
      targetEl: null,
      moved: false
    };
    if (navigator.vibrate) navigator.vibrate(18);
    playSound('page');
  }

  function positionStuGhost() {
    if (!STU_DND) return;
    STU_DND.ghost.style.left = (STU_DND.px - STU_DND.sr.left - STU_DND.offX) + 'px';
    STU_DND.ghost.style.top = (STU_DND.py - STU_DND.sr.top - STU_DND.offY - 18) + 'px';
  }

  function setStuDropTarget(el) {
    if (!STU_DND) return;
    if (STU_DND.targetEl === el) return;
    STU_DND.targetEl?.classList.remove('stu-drop-hover');
    STU_DND.targetEl = el;
    if (!el) {
      STU_DND.targetStatus = null;
      STU_DND.targetAgency = null;
      STU_DND.hint.textContent = `拖至状态分类或机构标签 · 松手取消`;
      return;
    }
    const st = el.dataset.stuDropStatus || null;
    const ag = el.dataset.stuDropAgency || null;
    el.classList.add('stu-drop-hover');
    STU_DND.targetStatus = st;
    STU_DND.targetAgency = ag;
    if (ag) {
      STU_DND.hint.textContent = ag === STU_DND.stu.agency
        ? `【${STU_DND.stu.name}】已归属「${ag}」`
        : `⚜ 松手将【${STU_DND.stu.name}】划归机构「${ag}」`;
    } else if (st) {
      const stName = STATUS[st]?.text || st;
      STU_DND.hint.textContent = st === STU_DND.fromStatus
        ? `【${STU_DND.stu.name}】已在「${stName}」卷宗中`
        : `⚜ 松手将【${STU_DND.stu.name}】归入「${stName}」卷宗`;
    }
  }

  function handleStuDragMove(e) {
    if (!STU_DND) return;
    STU_DND.px = e.clientX;
    STU_DND.py = e.clientY;
    STU_DND.moved = true;
    positionStuGhost();
    const under = document.elementFromPoint(e.clientX, e.clientY);
    setStuDropTarget(under ? under.closest('[data-stu-drop-status],[data-stu-drop-agency]') : null);
  }

  function finishStuDrag(commit) {
    if (!STU_DND) return;
    const d = STU_DND;
    STU_DND = null;
    d.ghost.remove();
    d.hint.remove();
    d.card?.classList.remove('stu-lifted');
    d.targetEl?.classList.remove('stu-drop-hover');
    screenEl.classList.remove('stu-drag-mode');
    SUPPRESS = Date.now() + 420;

    if (!commit || !d.moved || (!d.targetStatus && !d.targetAgency)) return;

    if (d.targetAgency) {
      if (d.targetAgency === d.stu.agency) {
        toast(`【${d.stu.name}】已归属「${d.targetAgency}」`);
        return;
      }
      const oldAg = d.stu.agency;
      const newAg = d.targetAgency;
      const undoFn = DB.updateStudentAgency(d.stu.id, newAg);
      spawnWaxStamp(d.px, d.py);
      playSound('stamp');
      if (navigator.vibrate) navigator.vibrate([15, 30, 20]);
      render();
      showSnack(`已盖火漆：将【${d.stu.name}】从「${oldAg}」划归「${newAg}」`, () => {
        if (undoFn) undoFn();
        playSound('page');
        render();
        hideSnack();
        toast(`已撤销，【${d.stu.name}】恢复为「${oldAg}」`);
      });
      return;
    }

    if (d.targetStatus === d.fromStatus) {
      toast(`【${d.stu.name}】已在「${STATUS[d.fromStatus]?.text}」中`);
      return;
    }
    const newSt = d.targetStatus;
    const oldStName = STATUS[d.fromStatus]?.text || d.fromStatus;
    const newStName = STATUS[newSt]?.text || newSt;
    const undoFn = DB.updateStudentStatus(d.stu.id, newSt);
    spawnWaxStamp(d.px, d.py);
    playSound('stamp');
    if (navigator.vibrate) navigator.vibrate([15, 30, 20]);
    render();
    showSnack(`已盖火漆：将【${d.stu.name}】从「${oldStName}」归入「${newStName}」`, () => {
      if (undoFn) undoFn();
      playSound('page');
      render();
      hideSnack();
      toast(`已撤销，【${d.stu.name}】恢复为「${oldStName}」`);
    });
  }

  /* ==========================================================================
     手势系统二：排课长按拎起拖拽改期 / 左右滑动切日切月
     ========================================================================== */
  const toMin = t => { const [h, m] = String(t || '00:00').split(':').map(Number); return h * 60 + m; };

  function findConflict(day, t, dur, exceptLesson) {
    if (!day) return null;
    const s = toMin(t), e = s + Number(dur || 60);
    return day.lessons.find(l => {
      if (exceptLesson && Number(l.id) === Number(exceptLesson.id)) return false;
      const ls = toMin(l.t), le = ls + Number(l.dur || 60);
      return s < le && ls < e;
    }) || null;
  }

  function showSnack(text, onUndo) {
    if (!snackEl) return;
    snackEl.innerHTML = `<span>${esc(text)}</span><button type="button" data-undo>撤销</button>`;
    snackEl._undo = onUndo;
    snackEl.classList.add('on');
    screenEl.classList.add('snack-open');
    clearTimeout(snackEl._t);
    snackEl._t = setTimeout(() => {
      snackEl.classList.remove('on');
      screenEl.classList.remove('snack-open');
    }, 6500);
  }

  function hideSnack() {
    if (!snackEl) return;
    snackEl.classList.remove('on');
    screenEl.classList.remove('snack-open');
    snackEl._undo = null;
  }

  function beginDrag(card, px, py) {
    const lid = Number(card.dataset.lid);
    const found = findLessonById(lid);
    if (!found) return;
    const { lesson, day } = found;
    const sr = screenEl.getBoundingClientRect();
    const cr = card.getBoundingClientRect();
    const ghost = card.cloneNode(true);
    ghost.classList.add('drag-ghost');
    ghost.style.width = cr.width + 'px';
    ghost.style.left = (cr.left - sr.left) + 'px';
    ghost.style.top = (cr.top - sr.top) + 'px';
    screenEl.appendChild(ghost);
    const hint = document.createElement('div');
    hint.className = 'dnd-hint';
    hint.textContent = '拖到目标日期格上松手改期';
    screenEl.appendChild(hint);
    card.classList.add('lifted');
    screenEl.classList.add('drag-mode');
    DND = {
      lesson, fromDay: day, fromDate: day.date, fromTime: lesson.t,
      ghost, hint, sr, card, offX: px - cr.left, offY: py - cr.top,
      px, py, target: null, targetEl: null, raf: 0,
      monthBtn: null, monthTimer: null, moved: false,
      view: { sview: S.sview, day: S.day, mday: S.mday, mmonth: S.mmonth, weekStart: S.weekStart }
    };
    if (navigator.vibrate) navigator.vibrate(15);
    playSound('page');
    DND.raf = requestAnimationFrame(autoScroll);
  }

  function autoScroll() {
    if (!DND) return;
    const body = $('.app-body');
    if (body) {
      const r = body.getBoundingClientRect();
      if (DND.py < r.top + 66) body.scrollTop -= 12;
      else if (DND.py > r.bottom - 66) body.scrollTop += 12;
    }
    DND.raf = requestAnimationFrame(autoScroll);
  }

  function positionGhost() {
    if (!DND) return;
    DND.ghost.style.left = (DND.px - DND.sr.left - DND.offX) + 'px';
    DND.ghost.style.top = (DND.py - DND.sr.top - DND.offY - 24) + 'px';
  }

  function setDropTarget(el) {
    if (!DND) return;
    if (DND.targetEl === el) return;
    DND.targetEl?.classList.remove('drop-on', 'conflict');
    DND.targetEl = el;
    if (!el) {
      DND.target = null;
      DND.ghost.classList.remove('conflict');
      DND.hint.textContent = '松手取消，课程保持原位';
      return;
    }
    const date = el.dataset.dropDate;
    const day = dayByDate(date);
    const conflict = findConflict(day, DND.fromTime, DND.lesson.dur, DND.lesson);
    el.classList.add('drop-on');
    if (conflict) el.classList.add('conflict');
    DND.target = { date, day, conflict };
    DND.ghost.classList.toggle('conflict', !!conflict);
    DND.hint.textContent = conflict
      ? `时段冲突：${conflict.t} 已有 ${conflict.name}`
      : (date === DND.fromDate ? '松手放回原日期' : `⚜ 松手改期至 ${Number(date.slice(5, 7))}月${Number(date.slice(8))}日`);
  }

  function handleDragMove(e) {
    if (!DND) return;
    DND.px = e.clientX; DND.py = e.clientY;
    DND.moved = true;
    positionGhost();
    const under = document.elementFromPoint(e.clientX, e.clientY);
    setDropTarget(under ? under.closest('[data-drop-date]') : null);

    const btn = under ? under.closest('[data-mmonth],[data-wshift]') : null;
    if (btn && !btn.disabled) {
      if (DND.monthBtn !== btn) {
        clearTimeout(DND.monthTimer);
        DND.monthBtn?.classList.remove('armed');
        DND.monthBtn = btn;
        btn.classList.add('armed');
        DND.monthTimer = setTimeout(() => {
          DND.monthBtn = null;
          if (btn.dataset.mmonth) shiftMonth(Number(btn.dataset.mmonth));
          else if (btn.dataset.wshift) shiftWeek(Number(btn.dataset.wshift));
          if (DND) DND.hint.textContent = '已翻页，继续拖到目标日期上';
        }, 600);
      }
    } else {
      clearTimeout(DND.monthTimer);
      DND.monthBtn?.classList.remove('armed');
      DND.monthBtn = null;
    }
  }

  function finishDrag(commit) {
    if (!DND) return;
    const d = DND;
    DND = null;
    cancelAnimationFrame(d.raf);
    clearTimeout(d.monthTimer);
    d.ghost.remove();
    d.hint.remove();
    d.card?.classList.remove('lifted');
    d.targetEl?.classList.remove('drop-on', 'conflict');
    screenEl.classList.remove('drag-mode');
    SUPPRESS = Date.now() + 420;

    if (!commit || !d.moved) return;
    if (!d.target || !d.target.day) { toast('已取消移动'); return; }
    if (d.target.conflict) {
      if (navigator.vibrate) navigator.vibrate([18, 40, 18]);
      toast(`时间冲突：${d.target.conflict.t} 已有 ${d.target.conflict.name}`);
      return;
    }
    if (d.target.date === d.fromDate) return;

    const toDate = d.target.date;
    const undoFn = DB.moveLessonDate(d.lesson.id, toDate);
    const toDay = dayByDate(toDate);

    if (S.sview === 'month') {
      S.mmonth = toDate.slice(0, 7);
      S.mday = Number(toDate.slice(8, 10)) - 1;
    } else {
      const wk = currentWeek();
      const idx = wk.days.findIndex(w => w.dateFull === toDate);
      if (idx > -1) S.day = idx;
    }
    spawnWaxStamp(d.px, d.py);
    playSound('stamp');
    render();
    showSnack(`已改期至 ${toDay ? toDay.label : toDate} ${d.fromTime}`, () => {
      if (undoFn) undoFn();
      Object.assign(S, d.view);
      render();
      hideSnack();
      toast('已撤销改期');
    });
  }

  function shiftMonth(delta) {
    const i = DB.monthKeys.indexOf(S.mmonth);
    const next = DB.monthKeys[Math.max(0, Math.min(DB.monthKeys.length - 1, i + delta))];
    if (!next || next === S.mmonth) {
      toast(delta > 0 ? '已是最后一卷月份' : '已是第一卷月份');
      return;
    }
    S.mmonth = next;
    S.mday = Math.min(S.mday, DB.months[next].days.length - 1);
    playSound('page');
    render();
    const calEl = $('.mcal');
    if (calEl) {
      calEl.classList.remove('slide-left', 'slide-right');
      void calEl.offsetWidth;
      calEl.classList.add(delta > 0 ? 'slide-left' : 'slide-right');
    }
  }

  function shiftWeek(delta) {
    const nextMonday = DB.addDays(S.weekStart, delta * 7);
    if (!DB.months[nextMonday.slice(0, 7)]) {
      toast('已超出当前账本月份范围');
      return;
    }
    S.weekStart = nextMonday;
    triggerPageTurn(delta > 0 ? 'next' : 'prev');
    render();
  }

  function stepDay(delta) {
    const n = S.day + delta;
    if (n < 0) {
      const prevMon = DB.addDays(S.weekStart, -7);
      if (!DB.months[prevMon.slice(0, 7)]) { toast('已是第一周'); return; }
      S.weekStart = prevMon;
      S.day = 6;
      triggerPageTurn('prev');
      render();
      return;
    }
    if (n > 6) {
      const nextMon = DB.addDays(S.weekStart, 7);
      if (!DB.months[nextMon.slice(0, 7)]) { toast('已是最后一周'); return; }
      S.weekStart = nextMon;
      S.day = 0;
      triggerPageTurn('next');
      render();
      return;
    }
    S.day = n;
    playSound('page');
    refreshDay();
    const agenda = $('#agenda');
    if (agenda) {
      agenda.classList.remove('slide-left', 'slide-right');
      void agenda.offsetWidth;
      agenda.classList.add(delta > 0 ? 'slide-left' : 'slide-right');
    }
  }

  function jumpToToday() {
    const tDate = DB.today.date;
    const tMonth = tDate.slice(0, 7);
    S.mmonth = DB.monthKeys.includes(tMonth) ? tMonth : (DB.monthKeys[DB.monthKeys.length - 1] || '2026-11');
    S.mday = Math.max(0, Number(tDate.slice(8, 10)) - 1);
    S.weekStart = DB.getMonday(tDate);
    S.day = (new Date(tDate + 'T00:00:00').getDay() + 6) % 7;
    triggerPageTurn('prev');
    render();
    toast(`已翻回今日 (${DB.today.short})`);
  }

  /* 课程操作面板 */
  function sheetLessonActions(lid) {
    const found = findLessonById(lid);
    if (!found) return;
    const { lesson: l, day } = found;
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head">
        <h2>${esc(l.name)} · ${esc(l.subject)}</h2>
        <button class="icon-close" data-close>${ICON.close}</button>
      </div>
      <div class="dossier-meta" style="margin:8px 0">
        <div><span>上课时间</span><strong>${esc(day.label)} ${l.t}–${addEndTime(l.t, l.dur)} (${l.dur}m · ${l.mode})</strong></div>
        <div><span>所属机构</span><strong>${esc(l.agency)}</strong></div>
        <div><span>${l.isPrepaid ? '课时扣减' : '课酬与结算'}</span><strong>${l.isPrepaid
          ? `计 ${fmtH(l.hours ?? l.dur / 60)} 小时 · 预付课时`
          : `${money(l.amount)} · 应结日 ${l.receivable_date} (${l.paid ? '已收' : '待收'})`}</strong></div>
        ${l.note ? `<div><span>课堂批注</span><strong>${esc(l.note)}</strong></div>` : ''}
      </div>
      <div class="act-list">
        <button class="act-row" data-edit-lesson="${l.id}">
          <span class="set-ico brand">${ICON.edit}</span>
          <span class="set-main"><b>编辑排课</b></span>
          <span class="chev">${ICON.chev}</span>
        </button>
        <button class="act-row" data-move-lesson="${l.id}">
          <span class="set-ico">${ICON.cal}</span>
          <span class="set-main"><b>调整日期</b></span>
          <span class="chev">${ICON.chev}</span>
        </button>
        <button class="act-row" data-act="sheet-toggle-done" data-lid="${l.id}">
          <span class="set-ico mint">${ICON.check}</span>
          <span class="set-main"><b>${l.done ? '设为「待上课」' : '标记「已上完」'}</b></span>
        </button>
        ${!l.isPrepaid ? `
        <button class="act-row" data-act="sheet-toggle-paid" data-lid="${l.id}">
          <span class="set-ico">${ICON.wallet}</span>
          <span class="set-main"><b>${l.paid ? '设为「待收款」' : '标记「已收款」'}</b></span>
        </button>` : ''}
        <button class="act-row" data-delete-lesson="${l.id}">
          <span class="set-ico pink">${ICON.trash}</span>
          <span class="set-main"><b style="color:var(--danger)">删除排课</b></span>
        </button>
      </div>`);
  }

  function sheetMoveDate(lid) {
    const found = findLessonById(lid);
    if (!found) return;
    const { lesson, day: from } = found;
    MOVE_CTX = { lid: lesson.id, dateStr: from.date, time: lesson.t, from, lesson };
    MOVE_PICK = null;
    const opts = [];
    for (let i = -2; i < 14; i++) {
      const ds = DB.addDays(from.date, i);
      const d = new Date(ds + 'T00:00:00');
      const day = dayByDate(ds);
      const conflict = day ? findConflict(day, lesson.t, lesson.dur, lesson) : null;
      opts.push({
        ds, d: d.getDate(), wd: '日一二三四五六'[d.getDay()],
        month: d.getMonth() + 1,
        conflict, count: day ? day.lessons.length : 0,
        same: ds === from.date, outside: !day
      });
    }
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>调整日期 · ${esc(lesson.name)} (${lesson.t})</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <div class="mdays">
        ${opts.map(o => `
          <button class="mday ${o.same ? 'disabled' : ''} ${o.conflict ? 'conflict' : ''} ${o.outside ? 'disabled' : ''}" data-move-to="${o.ds}">
            <b>${o.d}</b><small>${o.month}月 · 周${o.wd}</small>
            <em>${o.same ? '原日' : (o.conflict ? '冲突' : (o.count ? o.count + '节' : '空闲'))}</em>
          </button>`).join('')}
      </div>
      <button class="btn-primary" id="moveOk" disabled>确认改期</button>`);
  }

  function confirmMove() {
    if (!MOVE_CTX || !MOVE_PICK) return;
    const to = dayByDate(MOVE_PICK);
    if (!to) return;
    const conflict = findConflict(to, MOVE_CTX.time, MOVE_CTX.lesson.dur, MOVE_CTX.lesson);
    if (conflict) { toast(`时间冲突：${conflict.t} 已有 ${conflict.name}`); return; }
    const ctx = MOVE_CTX;
    const prev = { sview: S.sview, day: S.day, mday: S.mday, mmonth: S.mmonth, weekStart: S.weekStart };
    const undoFn = DB.moveLessonDate(ctx.lid, MOVE_PICK);
    closeSheet();
    if (S.sview === 'month') {
      S.mmonth = MOVE_PICK.slice(0, 7);
      S.mday = Number(MOVE_PICK.slice(8, 10)) - 1;
    } else {
      const idx = currentWeek().days.findIndex(w => w.dateFull === MOVE_PICK);
      if (idx > -1) S.day = idx;
      else {
        S.sview = 'month';
        S.mmonth = MOVE_PICK.slice(0, 7);
        S.mday = Number(MOVE_PICK.slice(8, 10)) - 1;
      }
    }
    playSound('stamp');
    render();
    showSnack(`已移至 ${to.label} ${ctx.time}`, () => {
      if (undoFn) undoFn();
      Object.assign(S, prev);
      render();
      hideSnack();
      toast('已撤销改期');
    });
  }

  function sheetInteractions() {
    openSheet(`
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>羊皮纸手札交互指南</h2><button class="icon-close" data-close>${ICON.close}</button></div>
      <p class="sheet-desc">专为手机单手翻阅与归档设计的羊皮卷手势：</p>
      <div class="guide">
        <div class="guide-row"><b>左右滑动切换五卷界面</b><span>手指往左/往右滑，依次切换：名册 ⇄ 排课周历 ⇄ 排课月历 ⇄ 账册 ⇄ 设置</span></div>
        <div class="guide-row"><b>门生半透明拖拽归类</b><span>在名册页按住右侧手柄或长按门生 0.26 秒，半透明浮起后可拖入「潜在」「已流失」或任意机构标签</span></div>
        <div class="guide-row"><b>排课门生自动匹配下拉</b><span>新增排课时输入名字实时过滤门生，点右侧 ▾ 按钮随时展开/收起完整门生列表</span></div>
        <div class="guide-row"><b>长按课程卡拖拽改期</b><span>长按课程卡 0.3 秒拎起，拖到任意日期松手改期并自动重算结算日</span></div>
        <div class="guide-row"><b>6 秒火漆撤销条</b><span>归类门生、改期或删除课程后，底部弹出黑金撤销条，点「撤销」即刻还原</span></div>
      </div>`);
  }

  /* ---------- 全局指针与触摸手势绑定（防滚动误触取消 + 全局左右滑切页） ---------- */
  function clearPress() {
    if (!PRESS) return;
    clearTimeout(PRESS.timer);
    clearTimeout(PRESS.lockTimer);
    PRESS.el?.classList.remove('pressing');
    PRESS = null;
  }

  let SWIPE = null;

  function canStartSwipe(target) {
    if (!target || !target.closest('#app')) return false;
    if (layer.classList.contains('open')) return false;
    if (target.closest('.chips, .sub-chips, input, textarea, select, [data-stu-grip]')) return false;
    return true;
  }

  function initSwipe(cx, cy, target) {
    if (!canStartSwipe(target)) {
      SWIPE = null;
      return;
    }
    const inMonthCal = Boolean(
      S.tab === 'schedule' &&
      S.sview === 'month' &&
      target.closest('[data-month-swipe-zone], .mcal')
    );
    SWIPE = {
      x: cx,
      y: cy,
      curX: cx,
      curY: cy,
      t: Date.now(),
      lockedX: false,
      lockedY: false,
      done: false,
      mode: inMonthCal ? 'month' : 'page'
    };
  }

  function tryFinishSwipe(endX, endY) {
    if (!SWIPE || SWIPE.done || SWIPE.lockedY || STU_DND || DND) return false;
    const x = typeof endX === 'number' ? endX : SWIPE.curX;
    const y = typeof endY === 'number' ? endY : SWIPE.curY;
    const dx = x - SWIPE.x;
    const dy = y - SWIPE.y;
    const dt = Date.now() - SWIPE.t;
    if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy) * 1.12 && dt < 950) {
      const mode = SWIPE.mode;
      SWIPE.done = true;
      SWIPE = null;
      GESTURE = null;
      clearPress();
      SUPPRESS = Date.now() + 420;
      if (mode === 'month') {
        shiftMonth(dx < 0 ? 1 : -1);
      } else {
        stepViewSequence(dx < 0 ? 1 : -1);
      }
      return true;
    }
    return false;
  }

  function startHold(el, x, y, lockMs, triggerMs, onTrigger) {
    clearPress();
    PRESS = {
      el, x, y,
      locked: lockMs <= 0,
      lockTimer: lockMs > 0 ? setTimeout(() => {
        if (SWIPE && (SWIPE.lockedX || SWIPE.lockedY)) {
          clearPress();
          return;
        }
        if (PRESS) {
          PRESS.locked = true;
          el?.classList.add('pressing');
          if (navigator.vibrate) navigator.vibrate(8);
        }
      }, lockMs) : null,
      timer: setTimeout(() => {
        if (SWIPE && (SWIPE.lockedX || SWIPE.lockedY)) {
          clearPress();
          return;
        }
        const curX = PRESS ? PRESS.x : x;
        const curY = PRESS ? PRESS.y : y;
        el?.classList.remove('pressing');
        PRESS = null;
        SUPPRESS = Date.now() + 650;
        onTrigger(curX, curY);
      }, triggerMs)
    };
    if (lockMs <= 0) el?.classList.add('pressing');
  }

  function onPointerDown(e) {
    if (e.button && e.button !== 0) return;

    // 点击空白处关闭排课门生下拉菜单
    const openCombo = $('.stu-combo.open');
    if (openCombo && !e.target.closest('.stu-combo')) {
      openCombo.classList.remove('open');
    }

    // 始终优先记录左右划页手势起点（即使手指落在卡片或带 data-copy 的元素上也可左右划页）
    initSwipe(e.clientX, e.clientY, e.target);

    const copyEl = e.target.closest('[data-copy]');
    if (copyEl && !e.target.closest('[data-drill],[data-drill-toggle-paid],[data-day-breakdown]')) {
      startHold(copyEl, e.clientX, e.clientY, 240, 520, () => {
        copyText(copyEl.dataset.copy, '');
      });
      return;
    }

    if (!e.target.closest('#app')) return;
    if (layer.classList.contains('open')) return;

    // 1. 学生名册页：按住右侧拖拽柄 0ms 立即拖动，或按住学生卡停顿 0.24 秒后拖动归类
    const stuGrip = e.target.closest('[data-stu-grip]');
    const stuCard = e.target.closest('.student[data-stu-id]');
    if (stuGrip && stuCard) {
      SWIPE = null;
      beginStuDrag(stuCard, e.clientX, e.clientY);
      SUPPRESS = Date.now() + 650;
      return;
    }
    if (stuCard && S.tab === 'students' && !e.target.closest('[data-stu-month-bill]')) {
      startHold(stuCard, e.clientX, e.clientY, 220, 320, (cx, cy) => {
        SWIPE = null;
        beginStuDrag(stuCard, cx, cy);
      });
      return;
    }

    // 2. 排课页：长按课程卡片或长按日历格子
    const card = e.target.closest('[data-lid]');
    const cell = e.target.closest('.mcell[data-drop-date]');
    if (card && !e.target.closest('.l-check, [data-toggle-paid-id]')) {
      startHold(card, e.clientX, e.clientY, 220, 320, (cx, cy) => {
        SWIPE = null;
        beginDrag(card, cx, cy);
      });
    } else if (cell) {
      startHold(cell, e.clientX, e.clientY, 240, 480, () => {
        SWIPE = null;
        const day = dayByDate(cell.dataset.dropDate);
        if (day) {
          if (navigator.vibrate) navigator.vibrate(10);
          sheetLessonForm({ day });
        }
      });
    }
  }

  function handleMoveCoords(clientX, clientY, rawEvent) {
    if (STU_DND) {
      if (rawEvent && rawEvent.cancelable) rawEvent.preventDefault();
      handleStuDragMove({ clientX, clientY });
      return;
    }
    if (DND) {
      if (rawEvent && rawEvent.cancelable) rawEvent.preventDefault();
      handleDragMove({ clientX, clientY });
      return;
    }

    if (SWIPE && !SWIPE.done) {
      SWIPE.curX = clientX;
      SWIPE.curY = clientY;
      const dx = clientX - SWIPE.x;
      const dy = clientY - SWIPE.y;
      if (!SWIPE.lockedX && !SWIPE.lockedY && !(PRESS && PRESS.locked)) {
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          SWIPE.lockedX = true;
          clearPress();
        } else if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
          SWIPE.lockedY = true;
          clearPress();
        }
      }
      if (SWIPE.lockedX) {
        if (rawEvent && rawEvent.cancelable) rawEvent.preventDefault();
        return;
      }
    }

    if (PRESS) {
      const dist = Math.hypot(clientX - PRESS.x, clientY - PRESS.y);
      if (PRESS.locked) {
        if (rawEvent && rawEvent.cancelable) rawEvent.preventDefault();
        if (dist > 5) {
          const el = PRESS.el;
          clearPress();
          SUPPRESS = Date.now() + 650;
          SWIPE = null;
          if (el?.matches('.student[data-stu-id]')) {
            beginStuDrag(el, clientX, clientY);
          } else if (el?.matches('[data-lid]')) {
            beginDrag(el, clientX, clientY);
          }
        }
      } else if (dist > 10) {
        clearPress();
      }
    }
  }

  function onPointerMove(e) {
    handleMoveCoords(e.clientX, e.clientY, e);
  }

  function finishGestureAt(clientX, clientY) {
    clearPress();
    if (STU_DND) { finishStuDrag(true); SWIPE = null; return; }
    if (DND) { finishDrag(true); SWIPE = null; return; }
    tryFinishSwipe(clientX, clientY);
    SWIPE = null;
  }

  function onPointerUp(e) {
    finishGestureAt(e.clientX, e.clientY);
  }

  function onPointerCancel() {
    if (PRESS && !PRESS.locked) {
      clearPress();
    }
  }

  document.addEventListener('pointerdown', onPointerDown, { passive: true });
  document.addEventListener('pointermove', onPointerMove, { passive: false });
  document.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointercancel', onPointerCancel);

  // Android WebView 原生 Touch 事件全链路接管（解决 pointercancel 吞掉左右滑动手势的问题）
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    if (t && (!SWIPE || SWIPE.done)) {
      initSwipe(t.clientX, t.clientY, e.target);
    }
  }, { passive: true });

  document.addEventListener('touchmove', e => {
    const t = e.touches[0];
    if (!t) return;
    handleMoveCoords(t.clientX, t.clientY, e);
  }, { passive: false });

  document.addEventListener('touchend', e => {
    const t = e.changedTouches[0];
    if (STU_DND || DND || (PRESS && PRESS.locked)) {
      if (t) finishGestureAt(t.clientX, t.clientY);
      return;
    }
    if (SWIPE && !SWIPE.done) {
      tryFinishSwipe(t ? t.clientX : undefined, t ? t.clientY : undefined);
      SWIPE = null;
    }
  }, { passive: true });

  document.addEventListener('touchcancel', () => {
    clearPress();
    if (STU_DND) { finishStuDrag(false); SWIPE = null; return; }
    if (DND) { finishDrag(false); SWIPE = null; return; }
    if (SWIPE && SWIPE.lockedX && !SWIPE.done) {
      tryFinishSwipe(SWIPE.curX, SWIPE.curY);
    }
    SWIPE = null;
  }, { passive: true });

  /* ---------- 全局点击事件委托 ---------- */
  document.addEventListener('click', e => {
    if (Date.now() < SUPPRESS) return;
    const t = e.target;

    if (t.closest('[data-close]')) { closeSheet(); return; }

    if (t.closest('#codexRibbon') || t.closest('#pageCurlBtn')) {
      flipNextChapter();
      return;
    }

    const undoBtn = t.closest('[data-undo]');
    if (undoBtn) {
      const fn = snackEl && snackEl._undo;
      hideSnack();
      if (fn) fn();
      return;
    }

    // 桌面左侧交互速览快捷触发
    const qDemo = t.closest('[data-quick-demo]');
    if (qDemo) {
      const kind = qDemo.dataset.quickDemo;
      closeSheet();
      if (kind === 'stu-drag') {
        S.tab = 'students';
        S.filter = 'all';
        render();
        setTimeout(() => demoStudentDrag(), 220);
      } else if (kind === 'page-flip') {
        flipNextChapter();
      } else if (kind === 'dossier') {
        S.tab = 'students';
        render();
        const firstStu = DB.students[0];
        if (firstStu) setTimeout(() => sheetStudentDossier(firstStu.id), 140);
      } else if (kind === 'drag') {
        S.tab = 'schedule';
        S.sview = 'month';
        S.mmonth = '2026-11';
        S.mday = 27;
        render();
        setTimeout(() => demoDrag('hold'), 200);
      } else if (kind === 'nlp') {
        S.tab = 'schedule';
        render();
        setTimeout(() => sheetLessonForm({ prefillNlp: '明天下午3点给张同学上数据结构 90分钟' }), 140);
      } else if (kind === 'drill') {
        S.tab = 'reports';
        S.rmonth = '2026-11';
        render();
        setTimeout(() => openDrill('due'), 160);
      }
      return;
    }

    // 档案弹窗里一键切换门生状态
    const qStuSt = t.closest('[data-quick-stu-status]');
    if (qStuSt) {
      const [sid, nextSt] = qStuSt.dataset.quickStuStatus.split('|');
      const stu = DB.students.find(s => Number(s.id) === Number(sid));
      if (stu && stu.status !== nextSt) {
        const oldName = STATUS[stu.status]?.text || stu.status;
        const newName = STATUS[nextSt]?.text || nextSt;
        const undoFn = DB.updateStudentStatus(Number(sid), nextSt);
        playSound('stamp');
        render();
        sheetStudentDossier(Number(sid));
        showSnack(`已将【${stu.name}】从「${oldName}」归入「${newName}」`, () => {
          if (undoFn) undoFn();
          render();
          hideSnack();
          toast(`已恢复为「${oldName}」`);
        });
      }
      return;
    }

    // 切换纸张风格 & 数据源
    const pick = t.closest('[data-style-pick]');
    if (pick) { setStyle(pick.dataset.stylePick); return; }

    const modeBtn = t.closest('[data-mode-pick]');
    if (modeBtn) {
      closeSheet();
      switchDatasetMode(modeBtn.dataset.modePick);
      return;
    }

    // 点击学生名册卡片右侧的本月金额：直接展开该学生本月课值账单
    const stuMonthBill = t.closest('[data-stu-month-bill]');
    if (stuMonthBill) {
      e.stopPropagation();
      sheetStudentMonthBill(Number(stuMonthBill.dataset.stuMonthBill));
      return;
    }

    const prepaidStuDetail = t.closest('[data-prepaid-stu-detail]');
    if (prepaidStuDetail) {
      e.stopPropagation();
      sheetStudentDossier(Number(prepaidStuDetail.dataset.prepaidStuDetail));
      return;
    }

    const prepaidRcBtn = t.closest('[data-prepaid-recharge]');
    if (prepaidRcBtn) {
      e.stopPropagation();
      sheetPrepaidRecharge(Number(prepaidRcBtn.dataset.prepaidRecharge), prepaidRcBtn.dataset.rechargeFrom || 'dossier');
      return;
    }

    const delRcBtn = t.closest('[data-del-recharge]');
    if (delRcBtn) {
      e.stopPropagation();
      const [rcId, sid, fromView] = delRcBtn.dataset.delRecharge.split('|');
      const undoFn = DB.deletePrepaidRecharge(Number(rcId));
      render();
      sheetPrepaidRecharge(Number(sid), fromView || 'dossier');
      if (undoFn) {
        showSnack('已删除该笔预付充值记录', () => {
          undoFn();
          render();
          sheetPrepaidRecharge(Number(sid), fromView || 'dossier');
          hideSnack();
          toast('已恢复充值记录');
        });
      }
      return;
    }

    const calHrsBtn = t.closest('[data-calibrate-hours]');
    if (calHrsBtn) {
      e.stopPropagation();
      sheetCalibrateHours(Number(calHrsBtn.dataset.calibrateHours));
      return;
    }

    const cpPrepaidBtn = t.closest('[data-copy-prepaid-stu]');
    if (cpPrepaidBtn) {
      e.stopPropagation();
      const stu = DB.students.find(s => Number(s.id) === Number(cpPrepaidBtn.dataset.copyPrepaidStu));
      if (stu) {
        copyText(buildPrepaidStatementText(stu), `${stu.name}上课明细`);
      }
      return;
    }

    // 在明细弹窗中点击学生姓名：直接打开该学生完整档案
    const openStuId = t.closest('[data-open-stu-id]');
    if (openStuId) {
      e.stopPropagation();
      sheetStudentDossier(Number(openStuId.dataset.openStuId));
      return;
    }

    // 在排课界面点击当日头部的「应收 ¥xxx › / 应结 ¥xxx ›」按钮：弹出当日钱款来源拆解（每个人多少钱）
    const dayBreakBtn = t.closest('[data-day-breakdown]');
    if (dayBreakBtn) {
      sheetDayMoneyBreakdown(dayBreakBtn.dataset.dayBreakdown, dayBreakBtn.dataset.breakdownTab || '');
      return;
    }

    const switchDayTab = t.closest('[data-switch-day-tab]');
    if (switchDayTab) {
      const [ds, tab] = switchDayTab.dataset.switchDayTab.split('|');
      sheetDayMoneyBreakdown(ds, tab);
      return;
    }

    // 当日钱款来源弹窗中：按某位门生一键切换当日已收/待收
    const dayStuPaid = t.closest('[data-day-stu-paid]');
    if (dayStuPaid) {
      e.stopPropagation();
      const [ds, stuName, tabKey, nextPaidStr] = dayStuPaid.dataset.dayStuPaid.split('|');
      const targetPaid = nextPaidStr === '1';
      const day = dayByDate(ds);
      if (day) {
        const pool = tabKey === 'payday' ? day.paySettlements : (tabKey === 'lessons' ? day.lessons : [...day.lessons, ...day.paySettlements]);
        const seen = new Set();
        pool.forEach(l => {
          if (l.name === stuName && !seen.has(l.id)) {
            seen.add(l.id);
            if (Boolean(l.paid) !== targetPaid) {
              DB.toggleLessonPaid(l.id);
            }
          }
        });
        if (targetPaid) playSound('coin');
        render();
        sheetDayMoneyBreakdown(ds, tabKey);
        toast(targetPaid ? `已标记【${stuName}】当日款项全部已收 ✓` : `已将【${stuName}】改回待收款`);
      }
      return;
    }

    // 当日钱款来源弹窗中：单节课切换已收/待收
    const dayLessonPaid = t.closest('[data-day-lesson-paid]');
    if (dayLessonPaid) {
      e.stopPropagation();
      const [lidStr, ds, tabKey] = dayLessonPaid.dataset.dayLessonPaid.split('|');
      const nowPaid = DB.toggleLessonPaid(Number(lidStr));
      if (nowPaid) playSound('coin');
      render();
      sheetDayMoneyBreakdown(ds, tabKey);
      toast(nowPaid ? '已加盖已收火漆' : '已改回待收款');
      return;
    }

    // 本周钱款来源弹窗中：单节课切换已收/待收
    const weekLessonPaid = t.closest('[data-week-lesson-paid]');
    if (weekLessonPaid) {
      e.stopPropagation();
      const nowPaid = DB.toggleLessonPaid(Number(weekLessonPaid.dataset.weekLessonPaid));
      if (nowPaid) playSound('coin');
      render();
      sheetWeekMoneyBreakdown();
      toast(nowPaid ? '已加盖已收火漆' : '已改回待收款');
      return;
    }

    // 排课卡片上直接点击「待收/已收讫」标签一键切换收款状态
    const quickPaidBtn = t.closest('[data-toggle-paid-id]');
    if (quickPaidBtn) {
      e.stopPropagation();
      const lid = Number(quickPaidBtn.dataset.togglePaidId);
      const nowPaid = DB.toggleLessonPaid(lid);
      if (nowPaid) {
        spawnWaxStamp(e.clientX, e.clientY);
        playSound('coin');
      }
      render();
      toast(nowPaid ? '已加盖火漆：该节课已收款 ✓' : '已改回待收款');
      return;
    }

    // 排课月历页底部/顶部汇总点击展开月度账单拆解
    const schedMonthDrill = t.closest('[data-sched-month-drill]');
    if (schedMonthDrill) {
      S.rmonth = S.mmonth;
      openDrill(schedMonthDrill.dataset.schedMonthDrill);
      return;
    }

    // 指定日期快捷排课
    const addOnDate = t.closest('[data-add-lesson-date]');
    if (addOnDate) {
      const day = dayByDate(addOnDate.dataset.addLessonDate);
      sheetLessonForm({ day });
      return;
    }

    // 下钻明细内部直接切换已收/待收
    const drillPaidBtn = t.closest('[data-drill-toggle-paid]');
    if (drillPaidBtn) {
      const lid = Number(drillPaidBtn.dataset.drillTogglePaid);
      const kind = drillPaidBtn.dataset.drillKind;
      const nowPaid = DB.toggleLessonPaid(lid);
      if (nowPaid) playSound('coin');
      render();
      openDrill(kind);
      toast(nowPaid ? '已加盖已收火漆' : '已改回待收款');
      return;
    }

    const drillEl = t.closest('[data-drill]');
    if (drillEl) { openDrill(drillEl.dataset.drill); return; }

    const rm = t.closest('[data-rmonth]');
    if (rm) { if (!rm.disabled) shiftReportMonth(Number(rm.dataset.rmonth)); return; }

    if (t.closest('[data-compare]')) { openCompare(); return; }

    const remind = t.closest('[data-remind]');
    if (remind) { openRemind(Number(remind.dataset.remind)); return; }

    const markOdPaid = t.closest('[data-mark-overdue-paid]');
    if (markOdPaid) {
      DB.toggleLessonPaid(Number(markOdPaid.dataset.markOverduePaid));
      playSound('coin');
      closeSheet();
      render();
      toast('已加盖火漆确认为已收款');
      return;
    }

    const cpNow = t.closest('[data-copy-now]');
    if (cpNow) { copyText(cpNow.dataset.copyNow, cpNow.dataset.copyLabel || ''); return; }

    const cpList = t.closest('[data-copy-list]');
    if (cpList) { copyDrillRows(cpList.dataset.copyList); return; }

    const openYanluBtn = t.closest('[data-open-yanlu-recon]');
    if (openYanluBtn) {
      sheetYanluReconcile(openYanluBtn.dataset.openYanluRecon || '');
      return;
    }

    const openXdfBtn = t.closest('[data-open-xdf-recon]');
    if (openXdfBtn) {
      const repMonth = openXdfBtn.dataset.openXdfRecon || '';
      sheetXdfReconcile('', false, repMonth);
      return;
    }

    const xdfLModeBtn = t.closest('[data-xdf-lmode]');
    if (xdfLModeBtn) {
      XDF_UI.localMode = xdfLModeBtn.dataset.xdfLmode || 'prev_month';
      renderXdfSheetView();
      return;
    }

    const yanluTypeBtn = t.closest('[data-yanlu-type]');
    if (yanluTypeBtn) {
      YANLU_UI.accountType = Number(yanluTypeBtn.dataset.yanluType || 1);
      DB.settings.yanluAccountType = YANLU_UI.accountType;
      DB.saveSettings(true);
      renderYanluSheetView();
      return;
    }

    const yanluMShift = t.closest('[data-yanlu-mshift]');
    if (yanluMShift) {
      YANLU_UI.month = DB.shiftMonthKey(YANLU_UI.month, Number(yanluMShift.dataset.yanluMshift));
      loadYanluMonthData();
      return;
    }

    const xdfCShift = t.closest('[data-xdf-cshift]');
    if (xdfCShift) {
      XDF_UI.cycleMonth = DB.shiftMonthKey(XDF_UI.cycleMonth, Number(xdfCShift.dataset.xdfCshift));
      XDF_UI.recon = null;
      XDF_UI.aiRes = null;
      XDF_UI.error = '';
      renderXdfSheetView();
      return;
    }

    const tab = t.closest('[data-tab]');
    if (tab) { switchTab(tab.dataset.tab); return; }

    const sv = t.closest('[data-sview]');
    if (sv) {
      S.sview = sv.dataset.sview;
      triggerPageTurn('next');
      render();
      return;
    }

    const mm = t.closest('[data-mmonth]');
    if (mm) { if (!mm.disabled) shiftMonth(Number(mm.dataset.mmonth)); return; }

    const ws = t.closest('[data-wshift]');
    if (ws) { shiftWeek(Number(ws.dataset.wshift)); return; }

    const dayPaidBtn = t.closest('[data-toggle-day-paid]');
    if (dayPaidBtn) {
      const ds = dayPaidBtn.dataset.toggleDayPaid;
      const targetPaid = dayPaidBtn.dataset.nextPaid === '1';
      const cnt = DB.toggleDayPaid(ds, targetPaid);
      if (targetPaid) {
        spawnWaxStamp(e.clientX, e.clientY);
        playSound('coin');
      }
      render();
      toast(targetPaid ? `已加盖火漆：当日 ${cnt} 节课全部收讫` : '已取消当日已收标记');
      return;
    }

    const mto = t.closest('[data-move-to]');
    if (mto) {
      if (mto.classList.contains('disabled')) return;
      MOVE_PICK = mto.dataset.moveTo;
      $$('.mday').forEach(x => x.classList.toggle('on', x === mto));
      const day = dayByDate(MOVE_PICK);
      const conflict = MOVE_CTX ? findConflict(day, MOVE_CTX.time, MOVE_CTX.lesson.dur, MOVE_CTX.lesson) : null;
      const ok = $('#moveOk');
      const hint = $('#mhint');
      if (ok) ok.disabled = !!conflict;
      if (hint) hint.textContent = conflict
        ? `该时段已有 ${conflict.name} 的课，请换一天`
        : `将移至 ${day ? day.label : MOVE_PICK}`;
      return;
    }

    if (t.closest('#moveOk')) { confirmMove(); return; }

    const mv = t.closest('[data-move-lesson]');
    if (mv) { sheetMoveDate(Number(mv.dataset.moveLesson)); return; }

    const edL = t.closest('[data-edit-lesson]');
    if (edL) { sheetLessonForm({ lessonId: Number(edL.dataset.editLesson) }); return; }

    const openL = t.closest('[data-open-lesson]');
    if (openL) { sheetLessonActions(Number(openL.dataset.openLesson)); return; }

    const delL = t.closest('[data-delete-lesson]');
    if (delL) {
      const lid = Number(delL.dataset.deleteLesson);
      const found = findLessonById(lid);
      const undoFn = DB.deleteLesson(lid);
      closeSheet();
      render();
      if (undoFn && found) {
        showSnack(`已抹除 ${found.lesson.name} 的排课`, () => {
          undoFn();
          render();
          hideSnack();
          toast('已恢复课程');
        });
      }
      return;
    }

    if (t.closest('[data-act="sheet-toggle-done"]')) {
      const lid = Number(t.closest('[data-lid]').dataset.lid);
      const done = DB.toggleLessonDone(lid);
      if (done) playSound('stamp');
      closeSheet();
      render();
      toast(done ? '已加盖火漆：已上完' : '已改回待上课');
      return;
    }

    if (t.closest('[data-act="sheet-toggle-paid"]')) {
      const lid = Number(t.closest('[data-lid]').dataset.lid);
      const paid = DB.toggleLessonPaid(lid);
      if (paid) playSound('coin');
      closeSheet();
      render();
      toast(paid ? '已标记为已收款' : '已改回待收款');
      return;
    }

    const mday = t.closest('[data-mday]');
    if (mday) {
      selectMonthDay(Number(mday.dataset.mday));
      return;
    }

    const chip = t.closest('[data-filter]');
    if (chip) {
      S.filter = chip.dataset.filter;
      $$('.chip').forEach(c => c.classList.toggle('on', c.dataset.filter === S.filter));
      applyRosterFilter();
      return;
    }

    const agChip = t.closest('[data-agency-filter]');
    if (agChip) {
      S.agencyFilter = agChip.dataset.agencyFilter;
      $$('.sub-chip').forEach(c => c.classList.toggle('on', c.dataset.agencyFilter === S.agencyFilter));
      applyRosterFilter();
      return;
    }

    const wd = t.closest('[data-day]');
    if (wd) {
      S.day = Number(wd.dataset.day);
      refreshDay();
      return;
    }

    const check = t.closest('[data-toggle-lesson-id]');
    if (check) {
      const lid = Number(check.dataset.toggleLessonId);
      const done = DB.toggleLessonDone(lid);
      if (done) {
        spawnWaxStamp(e.clientX, e.clientY);
        playSound('stamp');
      }
      render();
      toast(done ? '已加盖完课火漆 ✓' : '已取消完课标记');
      return;
    }

    const card = t.closest('[data-lid]');
    if (card) {
      sheetLessonActions(Number(card.dataset.lid));
      return;
    }

    const stuSched = t.closest('[data-stu-schedule]');
    if (stuSched) {
      sheetLessonForm({ studentId: Number(stuSched.dataset.stuSchedule) });
      return;
    }
    const stuEdit = t.closest('[data-stu-edit]');
    if (stuEdit) {
      sheetStudentForm(Number(stuEdit.dataset.stuEdit));
      return;
    }
    const delStu = t.closest('[data-delete-stu]');
    if (delStu) {
      const sid = Number(delStu.dataset.deleteStu);
      const stu = DB.students.find(x => x.id === sid);
      const undoFn = DB.deleteStudent(sid);
      closeSheet();
      render();
      if (undoFn && stu) {
        showSnack(`已从名册移除 ${stu.name}`, () => {
          undoFn();
          render();
          hideSnack();
          toast(`已恢复 ${stu.name}`);
        });
      }
      return;
    }

    const fillSub = t.closest('[data-fill-sub]');
    if (fillSub) {
      const inp = $('#stuSubjectInput');
      if (inp) inp.value = fillSub.dataset.fillSub;
      return;
    }

    const editAg = t.closest('[data-edit-agency]');
    if (editAg) {
      sheetAgencyForm(Number(editAg.dataset.editAgency));
      return;
    }

    const pickImp = t.closest('[data-pick-import]');
    if (pickImp) {
      S.importStrategy = pickImp.dataset.pickImport;
      if (fileInput) fileInput.click();
      return;
    }

    const runPaste = t.closest('[data-run-paste]');
    if (runPaste) {
      const txt = $('#pasteJsonArea')?.value.trim();
      if (!txt) { toast('请先粘贴 JSON 内容'); return; }
      try {
        const obj = JSON.parse(txt);
        executeImportObject(obj, runPaste.dataset.runPaste);
      } catch (err) {
        toast('JSON 格式有误，请检查');
      }
      return;
    }

    const stuRow = t.closest('.student[data-stu-id]');
    if (stuRow && !t.closest('[data-stu-grip]')) {
      sheetStudentDossier(Number(stuRow.dataset.stuId));
      return;
    }

    const loadWeekBtn = t.closest('[data-load-week-file]');
    if (loadWeekBtn) {
      const fname = loadWeekBtn.dataset.loadWeekFile;
      try {
        const res = DB.loadWeekFileFromFolder(fname);
        playSound('stamp');
        closeSheet();
        render();
        toast(`已读入周卷宗 ${fname}（${res.students} 学生 / ${res.lessons} 节课）`);
      } catch (err) {
        toast(err.message || '读取周存档失败');
      }
      return;
    }

    const act = t.closest('[data-act]')?.dataset.act;
    if (act === 'open-folder-setup') return sheetFolderSetup(false);
    if (act === 'open-week-files') return sheetWeekFiles();
    if (act === 'pick-sync-folder') {
      if (window.AndroidTeach && typeof window.AndroidTeach.pickSyncFolder === 'function') {
        window.AndroidTeach.pickSyncFolder();
      } else {
        DB.bindPreviewFolder('内部存储 / Documents/TeachData');
        playSound('stamp');
        closeSheet();
        render();
        toast(`已绑定自动保存位置：${DB.sync.weekFile}`);
      }
      return;
    }
    if (act === 'force-week-save') {
      if (!DB.sync.hasFolder) {
        sheetFolderSetup(false);
        toast('请先选择自动保存文件夹位置');
        return;
      }
      DB.autoSaveToFolder();
      playSound('stamp');
      closeSheet();
      render();
      toast(`已覆盖写入本周卷宗：${DB.sync.weekFile}`);
      return;
    }
    if (act === 'add-student') return sheetStudentForm(null);
    if (act === 'add-lesson') return sheetLessonForm();
    if (act === 'week-breakdown') return sheetWeekMoneyBreakdown();
    if (act === 'nlp-schedule') return sheetLessonForm({ prefillNlp: '' });
    if (act === 'jump-today') return jumpToToday();
    if (act === 'open-agencies') return sheetAgenciesList();
    if (act === 'new-agency') return sheetAgencyForm(null);
    if (act === 'export') return sheetExport();
    if (act === 'import') return sheetImport();
    if (act === 'paste-import') return sheetPasteImport();
    if (act === 'switch-dataset') return sheetDatasetSwitcher();
    if (act === 'pick-style') return sheetStylePicker();
    if (act === 'edit-profile') return sheetEditProfile();
    if (act === 'reset-current-db') {
      DB.resetCurrentMode();
      closeSheet();
      render();
      toast('已恢复当前账本至初始状态');
      return;
    }
    if (act === 'clear-search') {
      S.q = '';
      render();
      return;
    }
    if (act === 'interactions') return sheetInteractions();
    if (act === 'report-help') return sheetReportHelp();
    if (act === 'back-current') { S.rmonth = DB.today.date.slice(0, 7); triggerPageTurn('prev'); render(); return; }
    if (act === 'open-deepseek-cfg') return sheetDeepSeekConfig();
    if (act === 'yanlu-reload') {
      loadYanluMonthData();
      return;
    }
    if (act === 'yanlu-relogin') {
      DB.yanlu.clearToken();
      YANLU_UI.recon = null;
      YANLU_UI.codeId = '';
      YANLU_UI.error = '';
      render();
      renderYanluSheetView();
      return;
    }
    if (act === 'yanlu-ai-verify') {
      if (!YANLU_UI.recon || YANLU_UI.aiLoading) return;
      YANLU_UI.aiLoading = true;
      renderYanluSheetView();
      DB.yanlu.aiReconcile(YANLU_UI.recon)
        .then(res => {
          YANLU_UI.aiRes = res.result;
          playSound('stamp');
        })
        .catch(err => {
          toast('DeepSeek 复核失败：' + (err.message || err));
        })
        .finally(() => {
          YANLU_UI.aiLoading = false;
          renderYanluSheetView();
        });
      return;
    }
    if (act === 'yanlu-withdraw') {
      const rc = YANLU_UI.recon;
      if (!rc || YANLU_UI.withdrawing) return;
      const amt = Number(rc.wallet?.amount || 0);
      const acct = (rc.paymentAccounts || []).find(a => a.canWithdraw !== false) || (rc.paymentAccounts || [])[0] || null;
      if (!acct) {
        toast('未检测到收款卡/支付宝，请点下方打开官网绑定');
        return;
      }
      if (!YANLU_UI.confirmWithdraw) {
        YANLU_UI.confirmWithdraw = true;
        renderYanluSheetView();
        toast('请再点一次确认发起提现');
        return;
      }
      YANLU_UI.withdrawing = true;
      renderYanluSheetView();
      DB.yanlu.submitWithdrawal(amt, acct.id)
        .then(res => {
          playSound('coin');
          toast(res.msg || `已成功发起提现 ¥${amt.toFixed(2)}`);
          YANLU_UI.confirmWithdraw = false;
          return loadYanluMonthData();
        })
        .catch(err => {
          YANLU_UI.confirmWithdraw = false;
          toast('提现失败：' + (err.message || err));
        })
        .finally(() => {
          YANLU_UI.withdrawing = false;
          renderYanluSheetView();
        });
      return;
    }
    if (act === 'open-yanlu-web' || act === 'open-yanlu-entry-web' || act === 'open-yanlu-withdraw-web') {
      const targetUrl = act === 'open-yanlu-withdraw-web'
        ? 'https://teach.houbaoyan.cn/#/accountWithdrawal'
        : (act === 'open-yanlu-entry-web' ? 'https://teach.houbaoyan.cn/#/entryRecord' : 'https://teach.houbaoyan.cn/#/login');
      if (window.AndroidTeach && typeof window.AndroidTeach.openPortalWindow === 'function') {
        window.AndroidTeach.openPortalWindow(targetUrl, '研鹿教育官网', DB.settings.yanluToken || '');
      } else {
        window.open(targetUrl, '_blank');
      }
      return;
    }
    if (act === 'xdf-start-crawl') {
      runXdfCrawlNow(false);
      return;
    }
    if (act === 'xdf-ai-verify') {
      if (!XDF_UI.recon || XDF_UI.aiLoading) return;
      XDF_UI.aiLoading = true;
      renderXdfSheetView();
      DB.xdf.aiReconcile(XDF_UI.recon)
        .then(res => {
          XDF_UI.aiRes = res.result;
          playSound('stamp');
        })
        .catch(err => {
          toast('DeepSeek 复核失败：' + (err.message || err));
        })
        .finally(() => {
          XDF_UI.aiLoading = false;
          renderXdfSheetView();
        });
      return;
    }
    if (act === 'show-xdf-modal') {
      if (window.AndroidTeach && typeof window.AndroidTeach.showPortalModal === 'function') {
        window.AndroidTeach.showPortalModal('新东方 · 登录与核对');
      } else if (window.AndroidTeach && typeof window.AndroidTeach.openPortalWindow === 'function') {
        window.AndroidTeach.openPortalWindow('https://ttime.koolearn.com/classes', '新东方 · 排课课表', '');
      }
      return;
    }
    if (act === 'open-xdf-web') {
      if (window.AndroidTeach && typeof window.AndroidTeach.openPortalWindow === 'function') {
        window.AndroidTeach.openPortalWindow('https://ttime.koolearn.com/classes', '新东方 · 排课课表', '');
      } else {
        window.open('https://ttime.koolearn.com/classes', '_blank');
      }
      return;
    }
    if (act === 'toggle-sound') {
      DB.settings.soundEnabled = !DB.settings.soundEnabled;
      DB.saveSettings();
      if (DB.settings.soundEnabled) playSound('stamp');
      render();
      toast(DB.settings.soundEnabled ? '已开启翻书与火漆音效' : '已静音');
      return;
    }
    if (act === 'toggle-reminder') {
      DB.settings.reminderEnabled = !DB.settings.reminderEnabled;
      DB.saveSettings();
      render();
      toast(DB.settings.reminderEnabled ? '已开启课前 30 分钟提醒' : '已关闭课前提醒');
      return;
    }
  });

  document.addEventListener('input', e => {
    if (e.target.id === 'stuSearch') {
      S.q = e.target.value;
      applyRosterFilter();
    }
  });

  $('#styleFab')?.addEventListener('click', sheetStylePicker);

  if (window.visualViewport) {
    const vv = window.visualViewport;
    const sync = () => {
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      document.documentElement.style.setProperty('--kb', inset + 'px');
      layer.classList.toggle('kb', inset > 80);
    };
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
  }
  document.addEventListener('focusin', e => {
    if (e.target.matches('input, select, textarea') && e.target.closest('.sheet, .ag-modal')) {
      setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 240);
    }
  });

  /* ---------- 自动演示：拖动学生归入「潜在」或「已流失」 ---------- */
  function demoStudentDrag() {
    const stuCard = $$('#roster .student')[1] || $('#roster .student');
    if (!stuCard) return;
    const r = stuCard.getBoundingClientRect();
    beginStuDrag(stuCard, r.left + 120, r.top + 26);
    setTimeout(() => {
      if (!STU_DND) return;
      // 目标选底部托盘中的「未学」或「在学」
      const wantStatus = STU_DND.fromStatus === 'active' ? 'inactive' : 'active';
      const target = $(`.stu-dock-slot[data-stu-drop-status="${wantStatus}"]`) || $(`.chip[data-stu-drop-status="${wantStatus}"]`);
      if (!target) return;
      const tr = target.getBoundingClientRect();
      STU_DND.px = tr.left + tr.width / 2;
      STU_DND.py = tr.top + tr.height / 2;
      STU_DND.moved = true;
      positionStuGhost();
      setStuDropTarget(target);
      setTimeout(() => {
        if (STU_DND) finishStuDrag(true);
      }, 1150);
    }, 320);
  }

  /* ---------- 自动演示：拖拽排课改期 ---------- */
  function demoDrag(mode) {
    const card = $('.l-card[data-lid]');
    if (!card) return;
    const r = card.getBoundingClientRect();
    beginDrag(card, r.left + 60, r.top + 24);
    setTimeout(() => {
      if (!DND) return;
      const all = $$('[data-drop-date]');
      const cells = all.filter(c => {
        const d = dayByDate(c.dataset.dropDate);
        if (!d || d.date === DND.fromDate) return false;
        const conflict = findConflict(d, DND.fromTime, DND.lesson.dur, DND.lesson);
        const wantConflict = mode === 'conflict' || mode === 'dropconflict';
        return wantConflict ? !!conflict : !conflict;
      });
      const target = cells[Math.min(5, cells.length - 1)] || $('.wd[data-drop-date]');
      if (!target) return;
      const tr = target.getBoundingClientRect();
      DND.px = tr.left + tr.width / 2;
      DND.py = tr.top + tr.height / 2;
      DND.moved = true;
      positionGhost();
      setDropTarget(target);
      if (mode === 'drop' || mode === 'dropconflict') {
        setTimeout(() => { if (DND) finishDrag(true); }, 750);
      } else {
        setTimeout(() => { if (DND) finishDrag(false); }, 2200);
      }
    }, 260);
  }

  /* 对 Agent 模式开放的界面能力 */
  window.TeachApp = {
    S,
    render,
    openSheet,
    closeSheet,
    toast,
    copyText,
    playSound,
    showSnack,
    hideSnack,
    switchTab,
    money,
    fmtH,
    esc,
    addEndTime,
    isSheetOpen: () => isSheetOpen || layer.classList.contains('open'),
    sheetLessonActions,
    sheetStudentDossier,
    openDrill,
    sheetYanluReconcile,
    sheetXdfReconcile,
    buildAgencyStatementText,
    buildPrepaidStatementText,
    openReportMonth(monthKey) {
      if (monthKey && DB.monthKeys.includes(monthKey)) S.rmonth = monthKey;
      S.tab = 'reports';
      render();
    },
    openSchedule(view, dateStr) {
      S.tab = 'schedule';
      S.sview = view === 'week' ? 'week' : 'month';
      if (dateStr && DB.months[dateStr.slice(0, 7)]) {
        S.mmonth = dateStr.slice(0, 7);
        S.mday = Number(dateStr.slice(8, 10)) - 1;
        S.weekStart = DB.getMonday(dateStr);
        S.day = (new Date(dateStr + 'T00:00:00').getDay() + 6) % 7;
      }
      render();
    },
    openTab(tab) {
      if (['students', 'schedule', 'reports', 'settings'].includes(tab)) {
        S.tab = tab;
        render();
      }
    },
    syncSystemBar
  };

  /* 初始化 + 登录态静默续期 + 每月 2 号(研鹿) / 20 号(新东方) 自动核账触发 */
  stage.dataset.style = S.style;
  render();
  if (!DB.sync.hasFolder && !sessionStorage.getItem('teach_folder_prompt_shown')) {
    sessionStorage.setItem('teach_folder_prompt_shown', '1');
    setTimeout(() => {
      if (!DB.sync.hasFolder) sheetFolderSetup(true);
    }, 360);
  } else if (DB.sync.hasFolder && DB.sync.source === 'prev_week') {
    setTimeout(() => {
      toast(`新的一周：已自动继承上周数据并建立 ${DB.sync.weekFile}`);
    }, 450);
  }

  setTimeout(() => {
    // 后台静默续期研鹿 Token 与新东方 Cookie，长期保持免登
    DB.yanlu.keepAlive(false).catch(() => {});
    DB.xdf.keepAlive(false);

    const todayDate = DB.today.date;
    const todayDayNum = Number(todayDate.slice(8, 10));
    const curYM = todayDate.slice(0, 7);

    // 每月 2 号自动核对研鹿上月汇总
    if (todayDayNum === 2 && DB.settings.yanluLastCheckMonth !== curYM && !isSheetOpen) {
      DB.settings.yanluLastCheckMonth = curYM;
      DB.saveSettings(true);
      sheetYanluReconcile(DB.shiftMonthKey(curYM, -1));
      toast('今日 2 号：自动核对研鹿上月入账');
    }
    // 每月 20 号自动核对新东方周期 (上月21日–本月20日) 课时
    else if (todayDayNum === 20 && DB.settings.xdfLastCheckCycle !== curYM && !isSheetOpen) {
      DB.settings.xdfLastCheckCycle = curYM;
      DB.saveSettings(true);
      sheetXdfReconcile(curYM, true);
      toast('今日 20 号：自动核对新东方周期课时');
    }
  }, 1100);
})();
