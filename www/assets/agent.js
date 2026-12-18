/* ==========================================================================
   副业课程管理 · Agent 模式
   白底卡片首页 + DeepSeek Function Calling 智能体 + 可撤销修改卡片 + 会话侧栏
   ========================================================================== */
(function () {
  const $ = (s, root = document) => root.querySelector(s);
  const APP = window.TeachApp;
  const PY = window.TeachPinyin;
  if (!APP || !window.DB) return;

  const esc = APP.esc;
  const money = APP.money;
  const fmtH = APP.fmtH;
  const addEndTime = APP.addEndTime;
  const WDN = '日一二三四五六';
  const LS_KEY = 'teach_agent_sessions_v1';
  const IDLE_MS = 10 * 60 * 1000;
  const MAX_SESSIONS = 30;
  const MAX_ROUNDS = 10;
  const MEM_CAT_LABEL = { habit: '习惯', alias: '别名', pref: '偏好' };

  const root = document.getElementById('agentView');
  const screenEl = document.querySelector('.device-screen');
  if (!root) return;

  /* ---------------------------------------------------------------------- */
  /* 状态                                                                   */
  /* ---------------------------------------------------------------------- */
  const params = new URLSearchParams(location.search);
  const ST = {
    mode: params.get('mode') === 'detail' ? 'detail' : 'agent',
    sessions: loadSessions(),
    currentId: null,
    busy: false,
    progress: '',
    drawer: false,
    settingsOpen: false,
    settingsView: 'list',
    editingApiId: null,
    editingMemoryId: null,
    editingSkillId: null,
    testingApi: false,
    ota: { state: 'idle', version: '', notes: '', done: 0, total: 0, apkUrl: '', error: '' },
    lastActiveAt: 0,
    pendingNotes: [],
    workingModel: ''
  };
  const undoFns = new Map();
  const withdrawCtx = new Map();

  function loadSessions() {
    try {
      const arr = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveSessions() {
    ST.sessions.sort((a, b) => b.updatedAt - a.updatedAt);
    if (ST.sessions.length > MAX_SESSIONS) ST.sessions.length = MAX_SESSIONS;
    try { localStorage.setItem(LS_KEY, JSON.stringify(ST.sessions)); } catch (e) {
      ST.sessions.length = Math.max(5, Math.floor(ST.sessions.length / 2));
      try { localStorage.setItem(LS_KEY, JSON.stringify(ST.sessions)); } catch (e2) {}
    }
  }
  const curSession = () => ST.sessions.find(s => s.id === ST.currentId) || null;

  /* ---------------------------------------------------------------------- */
  /* 日期 / 数据工具                                                         */
  /* ---------------------------------------------------------------------- */
  const pad2 = n => String(n).padStart(2, '0');
  const today = () => DB.today.date;
  const wdOf = ds => '周' + WDN[new Date(ds + 'T00:00:00').getDay()];
  const addDays = (ds, n) => DB.addDays(ds, n);
  const nowHM = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  const mdOf = ds => `${Number(ds.slice(5, 7))}月${Number(ds.slice(8, 10))}日`;
  function dayWord(ds) {
    const t = today();
    if (ds === t) return '今天';
    if (ds === addDays(t, 1)) return '明天';
    if (ds === addDays(t, 2)) return '后天';
    return mdOf(ds);
  }
  function normTime(t) {
    const m = String(t || '').trim().match(/^(\d{1,2})(?:[:：点.](\d{1,2}))?$/);
    if (!m) return null;
    const h = Number(m[1]), mi = Number(m[2] || 0);
    if (h > 23 || mi > 59) return null;
    return `${pad2(h)}:${pad2(mi)}`;
  }
  const validDate = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !isNaN(new Date(d + 'T00:00:00').getTime());
  const toMin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };

  function allLessons() {
    const out = [];
    DB.monthKeys.forEach(k => DB.months[k].days.forEach(d => d.lessons.forEach(l => out.push(l))));
    return out;
  }
  const findLesson = id => allLessons().find(l => Number(l.id) === Number(id)) || null;
  function lessonBrief(l) {
    const t = today();
    return {
      id: l.id,
      date: l.date,
      weekday: wdOf(l.date),
      start: l.t,
      end: addEndTime(l.t, l.dur),
      minutes: l.dur,
      student: l.name,
      agency: l.agency,
      subject: l.subject,
      amount: l.isPrepaid ? 0 : l.amount,
      status: l.done ? '已上' : (l.date < t ? '已过期未勾已上' : '待上'),
      pay: l.isPrepaid ? `预付扣${fmtH(l.hours ?? l.dur / 60)}h` : (l.paid ? '已收' : '待收'),
      note: l.note || undefined
    };
  }
  function lessonLine(l) {
    const tail = l.isPrepaid ? `扣预付 ${fmtH(l.hours ?? l.dur / 60)}h` : money(l.amount);
    return `${l.date.slice(5)} ${wdOf(l.date)} ${l.t}–${addEndTime(l.t, l.dur)} ${l.name} · ${tail}`;
  }
  function conflictsOn(date, start, dur, exceptId) {
    const s = toMin(start), e = s + Number(dur || 60);
    return allLessons().filter(l => l.date === date && Number(l.id) !== Number(exceptId || -1) && toMin(l.t) < e && s < toMin(l.t) + Number(l.dur || 60));
  }
  function studentBrief(s) {
    return {
      name: s.name,
      status: s.status === 'active' ? '在学' : '未学',
      agency: s.agency,
      subject: s.subject,
      billing: s.isPrepaid ? `预付课时 · 剩余${fmtH(s.prepaidRemainingHours)}h` : `¥${s.rate}/${s.minutes}分钟 · ${s.settle}`,
      next: s.next || undefined
    };
  }
  function lastDurationOf(stu) {
    const ls = allLessons().filter(l => Number(l.student_id) === Number(stu.id)).sort((a, b) => `${b.date} ${b.t}`.localeCompare(`${a.date} ${a.t}`));
    return ls[0] ? ls[0].dur : 90;
  }

  /* ---------- 人名 / 机构模糊匹配（同音字纠错） ---------- */
  function resolveStudent(name) {
    const heard = String(name || '').trim();
    if (!heard) return { ok: false, error: '缺少学生姓名' };
    const r = PY.resolve(heard, DB.students, s => s.name, { penalty: s => (s.status === 'active' ? 0 : 0.04) });
    if (r.status === 'ok') return { ok: true, stu: r.item, heard, matched: r.matched, corrected: r.matched !== heard };
    return {
      ok: false,
      error: r.status === 'ambiguous' ? `「${heard}」可能对应多个学生，请向用户确认是哪一位` : `名册里没有找到「${heard}」`,
      candidates: r.candidates.map(c => ({ name: c.item.name, agency: c.item.agency, status: c.item.status === 'active' ? '在学' : '未学', similarity: c.score }))
    };
  }
  const SELF_RE = /^(自己|自己开发|个人|个人直客|直客|无|没有|私教|自己的学生)$/;
  function resolveAgency(name, allowSelf = true) {
    const heard = String(name || '').trim();
    if (!heard) return { ok: false, error: '缺少机构名称' };
    if (allowSelf && SELF_RE.test(heard)) return { ok: true, self: true, ag: null, matched: '自己开发' };
    const pool = DB.agencies.map(a => ({ name: a.name, a }));
    if (allowSelf) pool.push({ name: '自己开发', a: null });
    const r = PY.resolve(heard, pool, x => x.name);
    if (r.status === 'ok') return { ok: true, self: !r.item.a, ag: r.item.a, matched: r.matched, corrected: r.matched !== heard };
    return {
      ok: false,
      error: r.status === 'ambiguous' ? `「${heard}」可能对应多个机构，请向用户确认` : `没有找到机构「${heard}」`,
      candidates: r.candidates.map(c => ({ name: c.item.name, similarity: c.score }))
    };
  }
  const fail = (error, extra = {}) => ({ ok: false, result: Object.assign({ ok: false, error }, extra) });
  const fromResolve = r => ({ ok: false, result: { ok: false, error: r.error, candidates: r.candidates } });
  const nameNote = r => (r && r.corrected ? `「${r.heard}」已识别为「${r.matched}」` : undefined);

  /* ---------------------------------------------------------------------- */
  /* 工具定义 (OpenAI / DeepSeek Function Calling 格式)                        */
  /* ---------------------------------------------------------------------- */
  const fnDef = (name, description, properties = {}, required = []) => ({
    type: 'function',
    function: { name, description, parameters: { type: 'object', properties, required } }
  });
  const S_ = (description, extra = {}) => Object.assign({ type: 'string', description }, extra);
  const N_ = (description, extra = {}) => Object.assign({ type: 'number', description }, extra);
  const B_ = description => ({ type: 'boolean', description });

  const TOOLS = [
    fnDef('search_students', '查找学生。给 keyword 时按姓名同音/近音模糊排序；不给则列出名册。', {
      keyword: S_('姓名或片段，可以是语音识别的同音字'),
      status: S_('active=在学(默认) inactive=未学 all=全部', { enum: ['active', 'inactive', 'all'] })
    }),
    fnDef('get_student', '获取单个学生详情：课酬/结算方式、预付余额、最近与即将上的课。', { name: S_('学生姓名（可同音）') }, ['name']),
    fnDef('list_lessons', '查询某段时间的课程。默认从今天起 7 天。', {
      from: S_('开始日期 YYYY-MM-DD'),
      to: S_('结束日期 YYYY-MM-DD（含）'),
      student: S_('只看某个学生（可同音）'),
      agency: S_('只看某个机构（可同音），自己的学生填“自己开发”')
    }),
    fnDef('check_time_slot', '检查某天某时段是否与已有课程冲突，并返回当天所有课。', {
      date: S_('YYYY-MM-DD'), start: S_('HH:MM'), duration_minutes: N_('时长分钟，默认 90')
    }, ['date', 'start']),
    fnDef('get_month_report', '月度账册：应收、已收、待收、按机构和学生拆分、已上课时。', { month: S_('YYYY-MM，默认本月') }),
    fnDef('list_unpaid', '已上课但还没收到钱的课程，按机构/学生汇总。', {
      month: S_('YYYY-MM，不填则统计截至今天的全部'),
      overdue_only: B_('只看超过 3 天未收的')
    }),
    fnDef('get_prepaid_status', '预付课时学生的余额：预付总小时与金额、已上、待上、剩余及上课明细。', { name: S_('学生姓名（可同音）') }, ['name']),
    fnDef('list_agencies', '列出合作机构及默认课酬、结算规则、在学人数、本月收入。'),

    fnDef('add_lesson', '排课（直接写入）。不传 duration_minutes 时沿用该学生上次的时长。可用 repeat_weeks 按周重复排多节。有时间冲突会返回冲突信息且不写入。', {
      student: S_('学生姓名（可同音）'),
      date: S_('YYYY-MM-DD'),
      start: S_('开始时间 HH:MM（24小时制）'),
      duration_minutes: N_('时长（分钟）'),
      subject: S_('科目，不填默认学生科目'),
      note: S_('课堂备注'),
      repeat_weeks: N_('连续排几周（含本周），默认 1'),
      mode: S_('线上/线下', { enum: ['线上', '线下'] }),
      fixed_amount: N_('固定总价（仅临时任务，如出题、答疑包干）'),
      temp_student: B_('名册里没有这个人、作为临时学生排课时设为 true'),
      allow_conflict: B_('用户明确要求即使冲突也排时设为 true')
    }, ['student', 'date', 'start']),
    fnDef('update_lesson', '修改一节课的日期、时间、时长、科目、备注或固定价（直接写入）。', {
      lesson_id: N_('课程 id（先用 list_lessons 查）'),
      date: S_('新日期 YYYY-MM-DD'), start: S_('新开始时间 HH:MM'), duration_minutes: N_('新时长（分钟）'),
      subject: S_('科目'), note: S_('备注'), fixed_amount: N_('固定总价')
    }, ['lesson_id']),
    fnDef('delete_lessons', '删除课程（直接执行，可撤销）。', { lesson_ids: { type: 'array', items: { type: 'number' }, description: '课程 id 列表' } }, ['lesson_ids']),
    fnDef('mark_lessons', '批量标记已上/已收。可按 lesson_ids，或按学生/机构 + 日期范围筛选（不给日期则为截至今天的课）。预付课不参与已收。', {
      lesson_ids: { type: 'array', items: { type: 'number' } },
      student: S_('学生（可同音）'), agency: S_('机构（可同音）'),
      from: S_('YYYY-MM-DD'), to: S_('YYYY-MM-DD'),
      done: B_('true=已上 false=待上'), paid: B_('true=已收 false=待收')
    }),
    fnDef('add_student', '新增学生。挂到机构时自动带入机构课酬和结算规则；自己的学生课酬默认 ¥150/60分钟 次结。预付学生 settlement_type=prepaid。', {
      name: S_('姓名'),
      agency: S_('机构名（可同音），自己的学生填“自己开发”'),
      subject: S_('科目'),
      settlement_type: S_('per_lesson次结 weekly周结 monthly月结 prepaid预付课时', { enum: ['per_lesson', 'weekly', 'monthly', 'prepaid'] }),
      rate: N_('单次课酬（元）'), rate_minutes: N_('课酬对应分钟数，默认 60'),
      settlement_day: N_('结算日：周结填周几(0-6)，月结填几号'),
      settlement_offset: S_('current本期 next下期', { enum: ['current', 'next'] }),
      initial_hours: N_('预付学生的初始剩余小时（不产生收入，有收钱请用 add_recharge）'),
      status: S_('active/inactive', { enum: ['active', 'inactive'] }),
      phone: S_('电话'), school: S_('学校年级'), note: S_('备注')
    }, ['name']),
    fnDef('update_student', '修改学生信息（改名、机构、课酬、结算方式、状态、备注等）。', {
      name: S_('当前姓名（可同音）'), new_name: S_('新名字'),
      agency: S_('新机构（可同音），改成自己的学生填“自己开发”'),
      subject: S_('科目'),
      settlement_type: S_('per_lesson/weekly/monthly/prepaid', { enum: ['per_lesson', 'weekly', 'monthly', 'prepaid'] }),
      rate: N_('单次课酬'), rate_minutes: N_('课酬对应分钟数'),
      settlement_day: N_('结算日'), settlement_offset: S_('current/next', { enum: ['current', 'next'] }),
      status: S_('active在学 inactive未学', { enum: ['active', 'inactive'] }),
      phone: S_('电话'), school: S_('学校年级'), note: S_('备注')
    }, ['name']),
    fnDef('delete_student', '删除学生档案（连同其全部课程和充值记录，可撤销）。', { name: S_('姓名（可同音）') }, ['name']),
    fnDef('add_recharge', '预付学生充值：所收金额和课时分别记录，不做折算；金额计入充值当天收入。', {
      student: S_('学生（可同音）'), amount: N_('所收金额（元）'), hours: N_('课时（小时）'), date: S_('充值日期，默认今天')
    }, ['student', 'amount', 'hours']),
    fnDef('set_remaining_hours', '直接校准预付学生的剩余小时。', { student: S_('学生（可同音）'), hours: N_('剩余小时') }, ['student', 'hours']),
    fnDef('save_agency', '新增或修改合作机构（名字能匹配到已有机构则修改）。', {
      name: S_('机构名（可同音）'), new_name: S_('改名'),
      rate: N_('默认单次课酬'), rate_minutes: N_('对应分钟数'),
      settlement_type: S_('monthly/weekly/per_lesson', { enum: ['monthly', 'weekly', 'per_lesson'] }),
      settlement_day: N_('结算日'), settlement_offset: S_('current/next', { enum: ['current', 'next'] }),
      note: S_('结算说明'), status: S_('active/paused', { enum: ['active', 'paused'] }),
      sync_students: B_('是否同步更新该机构名下学生的课酬与结算规则'),
      create: B_('确定是新建机构时设为 true')
    }, ['name']),

    fnDef('build_statement', '生成对账文本并在界面显示带「复制」按钮的卡片：agency=机构月度对账单（学生+时间+应收），prepaid=预付学生上课明细。', {
      type: S_('agency 或 prepaid', { enum: ['agency', 'prepaid'] }),
      name: S_('机构名或学生名（可同音）'),
      month: S_('YYYY-MM，机构对账单用，默认本月')
    }, ['type', 'name']),
    fnDef('yanlu_withdraw', '研鹿教育提现：自动核对上月入账并读取可提现余额与收款账户，在界面弹出「确认提现」卡片，用户点一下才真正提交。', {
      month: S_('核对的月份 YYYY-MM，默认上月')
    }),
    fnDef('xdf_reconcile', '新东方课时核对：自动爬虫抓取新东方排课系统，对比每位学生的总小时数（默认同周期：上月21日–本月20日，多排不抵扣少排），并在界面展示核对结果卡片。', {
      cycle_month: S_('周期截止月份 YYYY-MM（如 2026-12 代表 11.21–12.20），不填默认当前周期'),
      local_mode: S_('本地对比口径：cycle=同周期21-20日(默认) prev_month=上月整月 cur_month=本月整月', { enum: ['cycle', 'prev_month', 'cur_month'] })
    }),
    fnDef('open_view', '在界面上打开某个详细页面或弹窗给用户看。', {
      view: S_('lesson课程操作 student学生档案 agency_bill机构月账单 month_report月账册 schedule排课月历 yanlu_reconcile研鹿核对 xdf_reconcile新东方核对 settings设置', {
        enum: ['lesson', 'student', 'agency_bill', 'month_report', 'schedule', 'yanlu_reconcile', 'xdf_reconcile', 'settings']
      }),
      lesson_id: N_('view=lesson 时'),
      name: S_('学生或机构名'),
      month: S_('YYYY-MM'),
      date: S_('YYYY-MM-DD')
    }, ['view']),

    fnDef('get_skill', '读取某个技能（Skill）的完整执行步骤（SOP）。当用户的需求命中「可用技能」目录里的某个场景时，必须先调用此工具读出步骤再按步骤执行。', {
      skill: S_('技能 ID 或技能名称')
    }, ['skill']),
    fnDef('save_memory', '保存或更新一条跨会话的长期记忆。用户明确说“记住…/以后都…”或纠正你的理解（如外号别名、作息忌讳、默认时长、沟通语气、月目标）时主动调用；临时一次性安排不要存。', {
      text: S_('简洁明确的一句话记忆内容（100字以内）'),
      category: S_('habit=作息与排课习惯 alias=学生/机构别名与背景 pref=沟通风格/目标/备注', { enum: ['habit', 'alias', 'pref'] }),
      id: S_('更新已有记忆时传原记忆 ID（如 mem_xxx），新增留空')
    }, ['text']),
    fnDef('delete_memory', '删除一条已过时或用户要求忘掉的长期记忆。', {
      id_or_keyword: S_('记忆 ID（优先）或记忆里的关键词')
    }, ['id_or_keyword']),
    fnDef('save_skill', '新增或更新一个技能（Skill / 标准多步工作流 SOP）。当用户说“以后我说 XX，你就按这几步做…”或要修改已有技能流程时调用。', {
      name: S_('简短技能名称（如：周末复盘）'),
      description: S_('一句话触发条件：说明什么场景自动匹配此技能'),
      steps: S_('详细的执行步骤与输出要求（写清调用哪些工具、如何整理结果）'),
      id: S_('修改已有技能时传原技能 ID（如 sk_xxx），新建留空')
    }, ['name', 'description', 'steps']),
    fnDef('delete_skill', '删除自定义技能，或停用某个内置技能。', {
      skill: S_('技能 ID 或名称')
    }, ['skill'])
  ];

  const TOOL_LABEL = {
    search_students: '查找学生', get_student: '查看学生档案', list_lessons: '查询课表', check_time_slot: '检查时间冲突',
    get_month_report: '统计账册', list_unpaid: '统计待收款', get_prepaid_status: '查询预付课时', list_agencies: '查看机构',
    add_lesson: '排课', update_lesson: '修改课程', delete_lessons: '删除课程', mark_lessons: '批量标记',
    add_student: '新增学生', update_student: '修改学生', delete_student: '删除学生', add_recharge: '预付充值',
    set_remaining_hours: '校准课时', save_agency: '保存机构', build_statement: '生成对账单', yanlu_withdraw: '核对研鹿余额',
    xdf_reconcile: '抓取新东方排课', open_view: '打开页面',
    get_skill: '读取技能步骤', save_memory: '记录长期记忆', delete_memory: '删除记忆', save_skill: '保存技能', delete_skill: '删除技能'
  };

  /* ---------------------------------------------------------------------- */
  /* 工具实现                                                                */
  /* ---------------------------------------------------------------------- */
  const READ = {
    search_students(a) {
      const status = a.status || 'active';
      let pool = DB.students.filter(s => status === 'all' || s.status === status);
      if (a.keyword) {
        const ranked = DB.students
          .map(s => ({ s, sc: PY.score(a.keyword, s.name) }))
          .filter(x => x.sc >= 0.45)
          .sort((x, y) => y.sc - x.sc)
          .slice(0, 8);
        return { ok: true, results: ranked.map(x => Object.assign(studentBrief(x.s), { similarity: x.sc })) };
      }
      return { ok: true, count: pool.length, results: pool.slice(0, 60).map(studentBrief) };
    },

    get_student(a) {
      const r = resolveStudent(a.name);
      if (!r.ok) return r;
      const s = r.stu;
      const t = today();
      const ls = allLessons().filter(l => Number(l.student_id) === Number(s.id));
      const upcoming = ls.filter(l => l.date >= t).sort((x, y) => `${x.date} ${x.t}`.localeCompare(`${y.date} ${y.t}`)).slice(0, 6);
      const recent = ls.filter(l => l.date < t).sort((x, y) => `${y.date} ${y.t}`.localeCompare(`${x.date} ${x.t}`)).slice(0, 8);
      const out = Object.assign(studentBrief(s), {
        ok: true,
        name_note: nameNote(r),
        phone: s.phone || undefined,
        school: [s.school, s.grade, s.major].filter(Boolean).join(' ') || undefined,
        note: s.note || undefined,
        this_month_value: s.month,
        total_lessons: s.totalLessons,
        upcoming: upcoming.map(lessonBrief),
        recent: recent.map(lessonBrief)
      });
      if (s.isPrepaid) {
        out.prepaid = {
          total_hours: s.prepaidTotalHours, total_amount: s.prepaidTotalAmount,
          taught_hours: s.prepaidTaughtHours, pending_hours: s.prepaidPendingHours, remaining_hours: s.prepaidRemainingHours
        };
      }
      return out;
    },

    list_lessons(a) {
      const from = validDate(a.from) ? a.from : today();
      const to = validDate(a.to) ? a.to : addDays(from, 6);
      let stuR = null, agR = null;
      if (a.student) { stuR = resolveStudent(a.student); if (!stuR.ok) return stuR; }
      if (a.agency) { agR = resolveAgency(a.agency); if (!agR.ok) return agR; }
      const list = allLessons()
        .filter(l => l.date >= from && l.date <= to)
        .filter(l => !stuR || Number(l.student_id) === Number(stuR.stu.id))
        .filter(l => !agR || l.agency === agR.matched)
        .sort((x, y) => `${x.date} ${x.t}`.localeCompare(`${y.date} ${y.t}`));
      return {
        ok: true,
        range: `${from} ~ ${to}`,
        name_note: nameNote(stuR) || nameNote(agR),
        count: list.length,
        total_hours: Math.round(list.reduce((s, l) => s + l.dur, 0) / 6) / 10,
        total_amount: list.reduce((s, l) => s + (l.isPrepaid ? 0 : l.amount), 0),
        lessons: list.slice(0, 80).map(lessonBrief),
        truncated: list.length > 80 || undefined
      };
    },

    check_time_slot(a) {
      const start = normTime(a.start);
      if (!validDate(a.date) || !start) return { ok: false, error: '日期或时间格式不正确' };
      const dur = Number(a.duration_minutes) || 90;
      const c = conflictsOn(a.date, start, dur);
      const day = allLessons().filter(l => l.date === a.date).sort((x, y) => x.t.localeCompare(y.t));
      return { ok: true, date: `${a.date} ${wdOf(a.date)}`, free: !c.length, conflicts: c.map(lessonBrief), day_lessons: day.map(lessonBrief) };
    },

    get_month_report(a) {
      const mk = /^\d{4}-\d{2}$/.test(a.month || '') ? a.month : today().slice(0, 7);
      const r = DB.reports[mk];
      if (!r) return { ok: false, error: `没有 ${mk} 的账册数据` };
      return {
        ok: true,
        month: r.label,
        receivable: r.hero.receivable,
        received: r.hero.received,
        unreceived: r.hero.unreceived,
        progress_pct: r.hero.progress,
        vs_last_month_pct: r.hero.delta,
        last_month_receivable: r.hero.prevReceivable,
        completed_lessons: r.completedCount,
        completed_hours: r.completedHours,
        overdue_total: r.overdue.total,
        by_agency: r.rank.map(x => ({ name: x.name, amount: x.amount, share_pct: x.share })),
        by_student: r.topStudents.slice(0, 12).map(x => ({ name: x.name, amount: x.amount, prepaid_remaining_hours: x.isPrepaid ? x.remainingHours : undefined }))
      };
    },

    list_unpaid(a) {
      const t = today();
      const cutoff = addDays(t, -3);
      const mk = /^\d{4}-\d{2}$/.test(a.month || '') ? a.month : '';
      const list = allLessons().filter(l => {
        if (mk && l.date.slice(0, 7) !== mk) return false;
        const earned = l.date <= t || l.done || l.paid;
        if (!earned || l.paid || l.isPrepaid || !(l.amount > 0)) return false;
        if (a.overdue_only && l.date > cutoff) return false;
        return true;
      });
      const groups = new Map();
      list.forEach(l => {
        let g = groups.get(l.agency);
        if (!g) { g = { agency: l.agency, total: 0, count: 0, students: new Map() }; groups.set(l.agency, g); }
        g.total += l.amount; g.count += 1;
        let s = g.students.get(l.name);
        if (!s) { s = { name: l.name, total: 0, count: 0, oldest: l.date, settle_date: l.receivable_date }; g.students.set(l.name, s); }
        s.total += l.amount; s.count += 1;
        if (l.date < s.oldest) s.oldest = l.date;
      });
      return {
        ok: true,
        scope: mk || `截至 ${t}`,
        total: list.reduce((s, l) => s + l.amount, 0),
        count: list.length,
        groups: [...groups.values()].sort((x, y) => y.total - x.total).map(g => ({
          agency: g.agency, total: g.total, count: g.count,
          students: [...g.students.values()].sort((x, y) => y.total - x.total)
        }))
      };
    },

    get_prepaid_status(a) {
      const r = resolveStudent(a.name);
      if (!r.ok) return r;
      const s = r.stu;
      if (!s.isPrepaid) return { ok: false, error: `${s.name} 不是预付课时学生（当前：${s.settle}）` };
      return {
        ok: true,
        name: s.name,
        name_note: nameNote(r),
        total_hours: s.prepaidTotalHours, total_amount: s.prepaidTotalAmount,
        taught_hours: s.prepaidTaughtHours, pending_hours: s.prepaidPendingHours, remaining_hours: s.prepaidRemainingHours,
        recharges: (s.recharges || []).map(rc => ({ date: rc.date, amount: rc.amount, hours: rc.hours })),
        statement: APP.buildPrepaidStatementText(s)
      };
    },

    list_agencies() {
      return {
        ok: true,
        agencies: DB.agencies.map(ag => ({
          name: ag.name, status: ag.status === 'active' ? '合作中' : '暂停',
          default_rate: `¥${ag.rate}/${ag.minutes}分钟`, settle: ag.settle,
          active_students: ag.active_students, month_receivable: ag.month_receivable, note: ag.commission_note || undefined
        }))
      };
    },

    get_skill(a) {
      const sk = DB.getAgentSkill ? DB.getAgentSkill(a.skill) : null;
      if (!sk || !sk.enabled) {
        const avail = DB.getAgentSkills ? DB.getAgentSkills(true).map(s => ({ id: s.id, name: s.name })) : [];
        return { ok: false, error: sk ? `技能「${sk.name}」当前已停用` : `未找到技能「${a.skill || ''}」`, available: avail };
      }
      return { ok: true, id: sk.id, name: sk.name, description: sk.description, steps: sk.steps };
    }
  };

  /* 写入类：返回 { ok, result, card:{title, lines} }，外层统一做快照撤销 */
  const WRITE = {
    add_lesson(a) {
      const start = normTime(a.start);
      if (!validDate(a.date)) return fail('日期格式应为 YYYY-MM-DD');
      if (!start) return fail('开始时间格式应为 HH:MM');
      let stu = null, r = null;
      r = resolveStudent(a.student);
      if (r.ok) stu = r.stu;
      else if (!a.temp_student) return fromResolve(r);
      const dur = Math.max(15, Math.round(Number(a.duration_minutes) || (stu ? lastDurationOf(stu) : 90)));
      const weeks = Math.max(1, Math.min(20, Math.round(Number(a.repeat_weeks) || 1)));
      const dates = Array.from({ length: weeks }, (_, i) => addDays(a.date, i * 7));
      if (!a.allow_conflict) {
        const clashes = [];
        dates.forEach(d => conflictsOn(d, start, dur).forEach(c => clashes.push(lessonBrief(c))));
        if (clashes.length) return fail('时间冲突，未写入。请告诉用户冲突的课，问是否换时间或仍然要排', { conflicts: clashes });
      }
      if (stu && stu.status !== 'active') DB.updateStudentStatus(stu.id, 'active');
      const ids = dates.map(d => DB.saveLesson({
        student_id: stu ? stu.id : null,
        name: stu ? stu.name : String(a.student).trim(),
        date: d,
        t: start,
        dur,
        subject: a.subject || (stu ? stu.subject_name || '' : '') || undefined,
        note: a.note || '',
        mode: a.mode === '线下' ? '线下' : '线上',
        fixed_amount: a.fixed_amount !== undefined && a.fixed_amount !== null ? a.fixed_amount : undefined
      }).id);
      const views = ids.map(findLesson).filter(Boolean);
      const who = stu ? stu.name : `${a.student}（临时）`;
      return {
        ok: true,
        result: { ok: true, name_note: nameNote(r), created: views.map(lessonBrief), student_reactivated: stu && stu.status !== 'active' ? true : undefined },
        card: { title: `已排课 · ${who}${weeks > 1 ? ` · ${weeks} 节` : ''}`, lines: views.map(lessonLine) }
      };
    },

    update_lesson(a) {
      const l = findLesson(a.lesson_id);
      if (!l) return fail(`找不到 id=${a.lesson_id} 的课程`);
      const date = a.date !== undefined ? a.date : l.date;
      const start = a.start !== undefined ? normTime(a.start) : l.t;
      if (!validDate(date) || !start) return fail('日期或时间格式不正确');
      const dur = a.duration_minutes !== undefined ? Math.max(15, Math.round(Number(a.duration_minutes))) : l.dur;
      const c = conflictsOn(date, start, dur, l.id);
      if (c.length) return fail('修改后与其他课冲突，未写入', { conflicts: c.map(lessonBrief) });
      const raw = l.raw || {};
      const before = lessonLine(l);
      DB.saveLesson({
        id: l.id,
        student_id: raw.student_id,
        agency_id: raw.agency_id,
        name: l.name,
        date,
        t: start,
        dur,
        subject: a.subject !== undefined ? a.subject : l.subject,
        note: a.note !== undefined ? a.note : l.note,
        mode: l.mode,
        fixed_amount: a.fixed_amount !== undefined ? a.fixed_amount : raw.fixed_amount,
        receivable_date: date === l.date ? raw.receivable_date : undefined
      });
      const after = findLesson(l.id);
      return {
        ok: true,
        result: { ok: true, updated: lessonBrief(after) },
        card: { title: `已修改课程 · ${l.name}`, lines: [`原：${before}`, `新：${lessonLine(after)}`] }
      };
    },

    delete_lessons(a) {
      const ids = (Array.isArray(a.lesson_ids) ? a.lesson_ids : [a.lesson_ids]).filter(x => x !== undefined && x !== null);
      if (!ids.length) return fail('缺少 lesson_ids');
      const found = ids.map(findLesson).filter(Boolean);
      if (!found.length) return fail('没有找到这些课程');
      const lines = found.map(lessonLine);
      found.forEach(l => DB.deleteLesson(l.id));
      return {
        ok: true,
        result: { ok: true, deleted: found.length, missing: ids.length - found.length || undefined },
        card: { title: `已删除 ${found.length} 节课`, lines }
      };
    },

    mark_lessons(a) {
      if (a.done === undefined && a.paid === undefined) return fail('需要指定 done 或 paid');
      let list = [];
      let stuR = null, agR = null;
      if (Array.isArray(a.lesson_ids) && a.lesson_ids.length) {
        list = a.lesson_ids.map(findLesson).filter(Boolean);
      } else {
        if (!a.student && !a.agency && !a.from && !a.to) return fail('请提供 lesson_ids，或学生/机构/日期范围');
        if (a.student) { stuR = resolveStudent(a.student); if (!stuR.ok) return fromResolve(stuR); }
        if (a.agency) { agR = resolveAgency(a.agency); if (!agR.ok) return fromResolve(agR); }
        const from = validDate(a.from) ? a.from : '0000-00-00';
        const to = validDate(a.to) ? a.to : today();
        list = allLessons().filter(l => l.date >= from && l.date <= to)
          .filter(l => !stuR || Number(l.student_id) === Number(stuR.stu.id))
          .filter(l => !agR || l.agency === agR.matched);
      }
      let doneCnt = 0, paidCnt = 0, paidAmt = 0;
      list.slice(0, 300).forEach(l => {
        if (a.done !== undefined && Boolean(l.done) !== Boolean(a.done)) { DB.toggleLessonDone(l.id); doneCnt++; }
        if (a.paid !== undefined && !l.isPrepaid && Boolean(l.paid) !== Boolean(a.paid)) { DB.toggleLessonPaid(l.id); paidCnt++; paidAmt += l.amount; }
      });
      if (!doneCnt && !paidCnt) return { ok: true, result: { ok: true, changed: 0, note: '符合条件的课程状态本来就是目标状态，无需修改', matched: list.length } };
      const lines = [];
      if (doneCnt) lines.push(`${a.done ? '标记已上' : '改回待上'} ${doneCnt} 节`);
      if (paidCnt) lines.push(`${a.paid ? '标记已收' : '改回待收'} ${paidCnt} 节 · ${money(paidAmt)}`);
      const scope = [stuR ? stuR.matched : '', agR ? agR.matched : '', a.from || a.to ? `${a.from || ''}~${a.to || ''}` : ''].filter(Boolean).join(' · ');
      return {
        ok: true,
        result: { ok: true, name_note: nameNote(stuR) || nameNote(agR), done_changed: doneCnt, paid_changed: paidCnt, paid_amount: paidAmt },
        card: { title: `已批量标记${scope ? ' · ' + scope : ''}`, lines }
      };
    },

    add_student(a) {
      const name = String(a.name || '').trim();
      if (!name) return fail('缺少姓名');
      if (DB.students.some(s => s.name === name)) return fail(`名册里已有「${name}」`);
      let ag = null;
      if (a.agency) {
        const agR = resolveAgency(a.agency);
        if (!agR.ok) return fromResolve(agR);
        ag = agR.ag;
      }
      const type = a.settlement_type || (ag ? ag.settlement_type || 'monthly' : 'per_lesson');
      const dayVal = a.settlement_day !== undefined ? a.settlement_day : null;
      DB.saveStudent({
        name,
        status: a.status === 'inactive' ? 'inactive' : 'active',
        agency_id: ag ? ag.id : null,
        source_type: ag ? 'agency' : 'self',
        subject_name: a.subject || '',
        billing_amount: a.rate !== undefined ? a.rate : (ag ? ag.rate : 150),
        billing_minutes: a.rate_minutes !== undefined ? a.rate_minutes : (ag ? ag.minutes : 60),
        settlement_type: type,
        settlement_weekday: type === 'weekly' ? (dayVal ?? (ag ? ag.settlement_weekday : 5) ?? 5) : null,
        settlement_day: type === 'monthly' ? (dayVal ?? (ag ? ag.settlement_day : 15) ?? 15) : null,
        settlement_offset: a.settlement_offset || (ag ? ag.settlement_offset : 'current') || 'current',
        target_remaining_hours: type === 'prepaid' && a.initial_hours !== undefined ? a.initial_hours : '',
        phone: a.phone || '',
        school: a.school || '',
        note: a.note || ''
      });
      const s = DB.students.find(x => x.name === name);
      return {
        ok: true,
        result: { ok: true, student: studentBrief(s) },
        card: { title: `已新增学生 · ${name}`, lines: [`${s.agency} · ${s.subject}`, studentBrief(s).billing] }
      };
    },

    update_student(a) {
      const r = resolveStudent(a.name);
      if (!r.ok) return fromResolve(r);
      const s = r.stu;
      const changes = [];
      let agencyId = s.agency_id ? Number(s.agency_id) : null;
      let sourceType = s.source_type || (agencyId ? 'agency' : 'self');
      let rate = s.billing_amount, mins = s.billing_minutes;
      let type = s.settlement_type || 'per_lesson';
      let wday = s.settlement_weekday, mday = s.settlement_day, offset = s.settlement_offset || 'current';
      if (a.agency !== undefined) {
        const agR = resolveAgency(a.agency);
        if (!agR.ok) return fromResolve(agR);
        if (agR.self) { agencyId = null; sourceType = 'self'; }
        else {
          agencyId = Number(agR.ag.id); sourceType = 'agency';
          rate = agR.ag.rate; mins = agR.ag.minutes;
          type = agR.ag.settlement_type || type; wday = agR.ag.settlement_weekday; mday = agR.ag.settlement_day; offset = agR.ag.settlement_offset || offset;
        }
        changes.push(`机构 → ${agR.matched}`);
      }
      if (a.rate !== undefined) { rate = a.rate; changes.push(`课酬 → ¥${a.rate}`); }
      if (a.rate_minutes !== undefined) { mins = a.rate_minutes; changes.push(`计费 → ${a.rate_minutes}分钟`); }
      if (a.settlement_type !== undefined) { type = a.settlement_type; changes.push(`结算 → ${DB.settlementLabel(type, wday, mday, offset)}`); }
      if (a.settlement_day !== undefined) { if (type === 'weekly') wday = a.settlement_day; else mday = a.settlement_day; changes.push(`结算日 → ${a.settlement_day}`); }
      if (a.settlement_offset !== undefined) { offset = a.settlement_offset; changes.push(`结算期 → ${offset === 'next' ? '下期' : '本期'}`); }
      if (a.new_name) changes.push(`改名 → ${a.new_name}`);
      if (a.subject !== undefined) changes.push(`科目 → ${a.subject}`);
      if (a.status !== undefined) changes.push(`状态 → ${a.status === 'active' ? '在学' : '未学'}`);
      if (a.phone !== undefined) changes.push('更新电话');
      if (a.school !== undefined) changes.push('更新学校');
      if (a.note !== undefined) changes.push(`备注 → ${a.note}`);
      if (!changes.length) return fail('没有需要修改的字段');
      DB.saveStudent({
        id: s.id,
        name: a.new_name || s.name,
        school: a.school !== undefined ? a.school : s.school,
        grade: s.grade, major: s.major,
        phone: a.phone !== undefined ? a.phone : s.phone,
        source_type: sourceType,
        agency_id: agencyId,
        subject_name: a.subject !== undefined ? a.subject : s.subject_name,
        status: a.status !== undefined ? a.status : s.status,
        billing_amount: rate,
        billing_minutes: mins,
        settlement_type: type,
        settlement_weekday: type === 'weekly' ? (wday ?? 5) : null,
        settlement_day: type === 'monthly' ? (mday ?? 15) : null,
        settlement_offset: offset,
        expected_start_date: s.expected_start_date,
        next_followup_at: s.next_followup_at,
        followup_state: s.followup_state,
        note: a.note !== undefined ? a.note : s.note
      });
      const s2 = DB.students.find(x => Number(x.id) === Number(s.id));
      return {
        ok: true,
        result: { ok: true, name_note: nameNote(r), student: studentBrief(s2) },
        card: { title: `已修改学生 · ${s.name}`, lines: changes }
      };
    },

    delete_student(a) {
      const r = resolveStudent(a.name);
      if (!r.ok) return fromResolve(r);
      const s = r.stu;
      const n = allLessons().filter(l => Number(l.student_id) === Number(s.id)).length;
      const rc = (s.recharges || []).length;
      DB.deleteStudent(s.id);
      return {
        ok: true,
        result: { ok: true, name_note: nameNote(r), deleted: s.name, lessons_removed: n, recharges_removed: rc },
        card: { title: `已删除学生 · ${s.name}`, lines: [`连同 ${n} 节课${rc ? `、${rc} 笔充值` : ''}`] }
      };
    },

    add_recharge(a) {
      const r = resolveStudent(a.student);
      if (!r.ok) return fromResolve(r);
      const s = r.stu;
      if (!s.isPrepaid) return fail(`${s.name} 不是预付课时学生。如需改为预付，先调用 update_student 设置 settlement_type=prepaid`);
      const hours = Number(a.hours), amount = Number(a.amount);
      if (!(hours > 0)) return fail('课时必须大于 0');
      if (!(amount >= 0)) return fail('金额不能为负');
      const date = validDate(a.date) ? a.date : today();
      DB.addPrepaidRecharge(s.id, amount, hours, date);
      const s2 = DB.students.find(x => Number(x.id) === Number(s.id));
      return {
        ok: true,
        result: { ok: true, name_note: nameNote(r), remaining_hours: s2.prepaidRemainingHours },
        card: { title: `已充值 · ${s.name}`, lines: [`+${fmtH(hours)} 小时 · ${money(amount)}（${date.slice(5)} 计入收入）`, `剩余 ${fmtH(s2.prepaidRemainingHours)} 小时`] }
      };
    },

    set_remaining_hours(a) {
      const r = resolveStudent(a.student);
      if (!r.ok) return fromResolve(r);
      const s = r.stu;
      if (!s.isPrepaid) return fail(`${s.name} 不是预付课时学生`);
      const before = s.prepaidRemainingHours;
      DB.setStudentRemainingHours(s.id, Number(a.hours));
      return {
        ok: true,
        result: { ok: true, name_note: nameNote(r), remaining_hours: Number(a.hours) },
        card: { title: `已校准课时 · ${s.name}`, lines: [`剩余 ${fmtH(before)}h → ${fmtH(a.hours)}h`] }
      };
    },

    save_agency(a) {
      const heard = String(a.name || '').trim();
      if (!heard) return fail('缺少机构名');
      let ag = null;
      if (!a.create) {
        const agR = resolveAgency(heard, false);
        if (agR.ok) ag = agR.ag;
      }
      const type = a.settlement_type || (ag ? ag.settlement_type : 'monthly');
      const dayVal = a.settlement_day !== undefined ? a.settlement_day : (ag ? (type === 'weekly' ? ag.settlement_weekday : ag.settlement_day) : (type === 'weekly' ? 5 : 15));
      const res = DB.saveAgency({
        id: ag ? ag.id : null,
        name: a.new_name || (ag ? ag.name : heard),
        contact_name: ag ? ag.contact_name : '',
        contact_phone: ag ? ag.contact_phone : '',
        default_billing_amount: a.rate !== undefined ? a.rate : (ag ? ag.default_billing_amount : 150),
        default_billing_minutes: a.rate_minutes !== undefined ? a.rate_minutes : (ag ? ag.default_billing_minutes : 60),
        settlement_type: type,
        settlement_weekday: type === 'weekly' ? dayVal : null,
        settlement_day: type === 'monthly' ? dayVal : null,
        settlement_offset: a.settlement_offset || (ag ? ag.settlement_offset : 'next'),
        commission_note: a.note !== undefined ? a.note : (ag ? ag.commission_note : ''),
        status: a.status || (ag ? ag.status : 'active'),
        note: ag ? ag.note : ''
      }, Boolean(a.sync_students));
      const ag2 = DB.agencies.find(x => Number(x.id) === Number(res.record.id));
      return {
        ok: true,
        result: { ok: true, created: !ag, agency: { name: ag2.name, default_rate: `¥${ag2.rate}/${ag2.minutes}分钟`, settle: ag2.settle }, students_synced: res.syncedCount },
        card: { title: `${ag ? '已修改' : '已新增'}机构 · ${ag2.name}`, lines: [`¥${ag2.rate}/${ag2.minutes}分钟 · ${ag2.settle}${res.syncedCount ? ` · 同步 ${res.syncedCount} 位学生` : ''}`] }
      };
    },

    save_memory(a) {
      const text = String(a.text || '').trim();
      if (!text) return fail('记忆内容不能为空');
      if (!DB.saveAgentMemory) return fail('当前版本不支持长期记忆');
      const res = DB.saveAgentMemory({ id: a.id || null, category: a.category || 'habit', text });
      if (!res) return fail('保存记忆失败');
      const catLabel = MEM_CAT_LABEL[res.entry.category] || '习惯';
      return {
        ok: true,
        result: { ok: true, id: res.entry.id, updated: res.isUpdate, category: res.entry.category, text: res.entry.text },
        card: { title: `${res.isUpdate ? '已更新记忆' : '已记住'} · ${catLabel}`, lines: [res.entry.text] }
      };
    },

    delete_memory(a) {
      const key = String(a.id_or_keyword || '').trim();
      if (!key) return fail('请提供要删除的记忆 ID 或关键词');
      if (!DB.deleteAgentMemory) return fail('当前版本不支持长期记忆');
      const removed = DB.deleteAgentMemory(key);
      if (!removed) return fail(`未找到匹配「${key}」的记忆`);
      return {
        ok: true,
        result: { ok: true, deleted_id: removed.id, text: removed.text },
        card: { title: '已删除记忆', lines: [removed.text] }
      };
    },

    save_skill(a) {
      const name = String(a.name || '').trim();
      const desc = String(a.description || '').trim();
      const steps = String(a.steps || '').trim();
      if (!name || !steps) return fail('请提供技能名称和具体执行步骤');
      if (!DB.saveAgentSkill) return fail('当前版本不支持技能保存');
      const res = DB.saveAgentSkill({ id: a.id || null, name, description: desc, steps, enabled: true });
      if (!res) return fail('保存技能失败');
      return {
        ok: true,
        result: { ok: true, id: res.skill.id, updated: res.isUpdate, name: res.skill.name, description: res.skill.description },
        card: { title: `${res.isUpdate ? '已更新技能' : '已学会新技能'} · ${res.skill.name}`, lines: [res.skill.description] }
      };
    },

    delete_skill(a) {
      const key = String(a.skill || '').trim();
      if (!key) return fail('请提供技能 ID 或名称');
      if (!DB.deleteAgentSkill) return fail('当前版本不支持删除技能');
      const res = DB.deleteAgentSkill(key);
      if (!res) return fail(`未找到技能「${key}」`);
      return {
        ok: true,
        result: { ok: true, id: res.skill.id, name: res.skill.name, disabled_builtin: res.disabledBuiltin },
        card: { title: `${res.disabledBuiltin ? '已停用内置技能' : '已删除技能'} · ${res.skill.name}`, lines: [res.skill.description] }
      };
    }
  };

  const SPECIAL = {
    build_statement(a) {
      if (a.type === 'prepaid') {
        const r = resolveStudent(a.name);
        if (!r.ok) return r;
        if (!r.stu.isPrepaid) return { ok: false, error: `${r.stu.name} 不是预付课时学生` };
        const text = APP.buildPrepaidStatementText(r.stu);
        addUi({ t: 'stmt', title: `${r.stu.name} · 上课明细`, text });
        return { ok: true, name_note: nameNote(r), shown: true, note: '已在界面显示带复制按钮的卡片，回复里不要重复全文' };
      }
      const agR = resolveAgency(a.name);
      if (!agR.ok) return agR;
      const mk = /^\d{4}-\d{2}$/.test(a.month || '') ? a.month : today().slice(0, 7);
      const res = APP.buildAgencyStatementText(agR.matched, mk);
      if (!res) return { ok: false, error: `${agR.matched} 在 ${mk} 没有已上课程` };
      addUi({ t: 'stmt', title: `${agR.matched} · ${Number(mk.slice(5))}月对账单`, text: res.text });
      return { ok: true, name_note: nameNote(agR), total: res.total, lessons: res.count, shown: true, note: '已在界面显示带复制按钮的卡片，回复里不要重复全文' };
    },

    async yanlu_withdraw(a) {
      if (!DB.yanlu.hasToken()) {
        return { ok: false, error: '研鹿账号未登录或登录已失效', hint: '可调用 open_view(view=yanlu_reconcile) 打开研鹿页面让用户短信登录' };
      }
      const mk = /^\d{4}-\d{2}$/.test(a.month || '') ? a.month : DB.shiftMonthKey(today().slice(0, 7), -1);
      let recon;
      try {
        recon = await DB.yanlu.reconcileMonth(mk);
      } catch (e) {
        return { ok: false, error: '读取研鹿数据失败：' + (e.message || e) };
      }
      const amount = Number(recon.wallet?.amount || 0);
      const acct = (recon.paymentAccounts || []).find(x => x.canWithdraw !== false) || (recon.paymentAccounts || [])[0] || null;
      const reconText = recon.hasShortfall
        ? `${Number(mk.slice(5))}月核对：少收 ${money(recon.shortfallAmount)}（${recon.shortfallCount} 人）`
        : (recon.rows.length ? `${Number(mk.slice(5))}月核对：一致${recon.extraAmount >= 1 ? `，平台多给 ${money(recon.extraAmount)}` : ''}` : `${Number(mk.slice(5))}月暂无入账记录`);
      const base = { reconcile: reconText, available_amount: amount, account: acct ? `${acct.paymentTypeName || '收款户'} 尾号${String(acct.paymentAccount || '').slice(-4)}` : null };
      if (!(amount > 0)) return Object.assign({ ok: true, withdrawable: false, note: '当前可提现余额为 0，无需提现' }, base);
      if (!acct) return Object.assign({ ok: false, error: '没有可用收款账户，请在研鹿官网绑定' }, base);
      const id = 'wd_' + Date.now();
      withdrawCtx.set(id, { amount, acctId: acct.id });
      addUi({ t: 'withdraw', id, amount, account: base.account, recon: reconText, short: recon.hasShortfall, state: 'pending' });
      return Object.assign({ ok: true, withdrawable: true, note: '已在界面显示「确认提现」卡片，等待用户点击；回复一句话提示用户核对后点确认即可' }, base);
    },

    async xdf_reconcile(a) {
      const cycleMonth = /^\d{4}-\d{2}$/.test(a.cycle_month || '') ? a.cycle_month : DB.xdf.defaultCycleMonth(today());
      const localMode = ['cycle', 'prev_month', 'cur_month'].includes(a.local_mode) ? a.local_mode : 'cycle';
      let recon;
      try {
        recon = await DB.xdf.crawlAndReconcile(cycleMonth, false, localMode);
      } catch (e) {
        return {
          ok: false,
          error: '抓取新东方排课失败：' + (e.message || e),
          hint: '如需手动过滑块验证，可调用 open_view(view=xdf_reconcile) 打开核对窗口'
        };
      }
      if (recon.previewOnly) {
        return {
          ok: false,
          error: '自动爬虫抓取新东方排课仅在安卓 App 内可用（当前为桌面浏览器预览）',
          cycle: recon.range.label,
          local_total_hours: recon.localTotalHours,
          local_rows: recon.rows.map(r => ({ student: r.student, local_hours: r.localHours }))
        };
      }
      const rows = recon.rows.map(r => ({
        student: r.student,
        remote: r.remoteHours,
        local: r.localHours,
        breakdown: r.remoteBreakdown || '',
        status: r.isShort ? 'short' : (r.isExtra ? 'extra' : 'ok'),
        shortfall: r.shortfall,
        extra: r.extra
      }));
      addUi({
        t: 'xdf_recon',
        cycleMonth,
        range: recon.range.label,
        localLabel: recon.localLabel,
        remoteTotal: recon.remoteTotalHours,
        localTotal: recon.localTotalHours,
        hasShortfall: recon.hasShortfall,
        shortfallHours: recon.shortfallHours,
        extraHours: recon.extraHours,
        rows
      });
      return {
        ok: true,
        cycle: recon.range.label,
        local_window: recon.localLabel,
        remote_total_hours: recon.remoteTotalHours,
        local_total_hours: recon.localTotalHours,
        has_shortfall: recon.hasShortfall,
        shortfall_hours: recon.shortfallHours,
        extra_hours: recon.extraHours,
        rows,
        note: '已在界面展示新东方核对结果卡片（多排标绿且不抵扣少排），回复 1–2 句总结结论即可'
      };
    },

    open_view(a) {
      const v = a.view;
      try {
        if (v === 'lesson') {
          if (!findLesson(a.lesson_id)) return { ok: false, error: '找不到该课程' };
          APP.sheetLessonActions(Number(a.lesson_id));
        } else if (v === 'student') {
          const r = resolveStudent(a.name); if (!r.ok) return r;
          APP.sheetStudentDossier(r.stu.id);
        } else if (v === 'agency_bill') {
          const agR = resolveAgency(a.name); if (!agR.ok) return agR;
          const mk = /^\d{4}-\d{2}$/.test(a.month || '') ? a.month : today().slice(0, 7);
          if (DB.reports[mk]) APP.S.rmonth = mk;
          APP.openDrill('agency:' + agR.matched);
        } else if (v === 'month_report') {
          setMode('detail'); APP.openReportMonth(a.month);
        } else if (v === 'schedule') {
          setMode('detail'); APP.openSchedule('month', validDate(a.date) ? a.date : today());
        } else if (v === 'yanlu_reconcile') {
          APP.sheetYanluReconcile(/^\d{4}-\d{2}$/.test(a.month || '') ? a.month : '');
        } else if (v === 'xdf_reconcile') {
          APP.sheetXdfReconcile('', true);
        } else if (v === 'settings') {
          setMode('detail'); APP.openTab('settings');
        } else return { ok: false, error: '未知页面' };
      } catch (e) {
        return { ok: false, error: '打开失败：' + (e.message || e) };
      }
      return { ok: true, opened: v };
    }
  };

  async function execTool(name, args) {
    if (READ[name]) return READ[name](args);
    if (SPECIAL[name]) return await SPECIAL[name](args);
    if (WRITE[name]) {
      const before = DB.snapshotRaw();
      let out;
      try {
        out = WRITE[name](args);
      } catch (e) {
        const rb = DB.buildUndo(before); if (rb) rb();
        return { ok: false, error: '执行出错：' + (e.message || e) };
      }
      if (!out || !out.ok) {
        const rb = DB.buildUndo(before); if (rb) rb();
        return out ? out.result : { ok: false, error: '执行失败' };
      }
      const undo = DB.buildUndo(before);
      if (undo && out.card) {
        const id = 'op_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        undoFns.set(id, undo);
        addUi({ t: 'op', id, title: out.card.title, lines: out.card.lines || [] });
      }
      APP.render();
      return out.result;
    }
    return { ok: false, error: `未知工具 ${name}` };
  }

  /* ---------------------------------------------------------------------- */
  /* System Prompt                                                          */
  /* ---------------------------------------------------------------------- */
  function buildSystemPrompt() {
    const t = today();
    const dates = [];
    for (let i = -3; i <= 21; i++) {
      const d = addDays(t, i);
      dates.push(`${d}${wdOf(d)}${i === 0 ? '(今天)' : ''}`);
    }
    const active = DB.students.filter(s => s.status === 'active')
      .map(s => `${s.name}(${s.isPrepaid ? `预付余${fmtH(s.prepaidRemainingHours)}h` : s.agency}${s.subject && s.subject !== '未填课程' ? '·' + s.subject : ''})`);
    const inactive = DB.students.filter(s => s.status !== 'active').map(s => s.name);
    const memories = DB.getAgentMemories ? DB.getAgentMemories() : [];
    const skills = DB.getAgentSkills ? DB.getAgentSkills(true) : [];
    const memLines = memories.length
      ? memories.map(m => `- [${m.id}] (${MEM_CAT_LABEL[m.category] || '习惯'}) ${m.text}`)
      : ['（暂无；遇到用户长期作息习惯、学生外号/别名、沟通偏好或目标时可主动调用 save_memory 记下）'];
    const skillLines = skills.length
      ? skills.map(sk => `- [${sk.id}] ${sk.name}：${sk.description}`)
      : ['（当前没有已启用的技能）'];
    return [
      '你是「副业课程管理」App 里的助手，用户是一位一对一辅导老师。你通过工具查询和修改他的本地排课与账本。',
      '',
      '# 现在',
      `${t} ${wdOf(t)} ${nowHM()}`,
      `日期对照：${dates.join('，')}`,
      '',
      '# 规则',
      '1. 用户大多用输入法语音输入，人名、机构名经常是同音或近音错字（例如“沿路”=研鹿教育、“章同学”=张同学、“新东风”=新东方）。凡涉及学生或机构，把听到的名字原样传给工具，工具会按拼音做模糊匹配。工具返回 name_note 时，在回复里用括号注明，例如“（已识别为张同学）”。工具返回多个候选或找不到时，列出候选请用户选，不要自己猜。',
      '2. 所有新增、修改、删除都直接调用工具执行，不需要先征求同意。App 会给每次修改显示一张可撤销的小卡片。',
      '3. 时间换算：“下午3点”=15:00，“晚上7点半”=19:30，“上午10点”=10:00。没说上午下午时，1–7 点按下午理解。“下周三”等相对日期按上面的日期对照换算成 YYYY-MM-DD。回复里写清楚“12月23日 周三 15:00–16:30”这样的具体时间。',
      '4. 用户没说时长时不要传 duration_minutes（会沿用该学生上次的时长）。1 课时 = 1 小时。预付学生按小时扣课时，不计课酬。',
      '4b. 写入类工具自带名字模糊匹配和时间冲突检查，直接调用即可，不必先 search_students 或 check_time_slot，以减少步骤。',
      '5. 研鹿提现调用 yanlu_withdraw（App 会显示确认卡片，用户点一下才真正提现）；新东方课时核对调用 xdf_reconcile（自动抓取并在对话显示核对结果卡片，默认同周期 21–20 日）。',
      '6. 生成对账单或上课明细后，不要在回复里重复全文，App 已显示带复制按钮的卡片。',
      '7. 数据必须来自工具结果，不要编造。如果用户说“撤销”某条修改，告诉他点那张卡片右上角的 ✕ 即可。',
      '8. 回复用中文，简短直接，一般 1–3 句话（执行多步技能或生成微信文案时按技能要求输出）。不要用表格和标题，需要列举时用简短的短横线列表。',
      '9. 长期记忆（主动维护）：当用户明确要求「记住…/以后都…」，或在纠错、闲聊中透露了长期有效的作息忌讳、学生外号/别名、排课习惯、沟通语气或月目标时，直接调用 save_memory 记下（每次都会弹带 ✕ 的小卡片，用户不想要随时可点 ✕ 撤销）；临时一次性安排不要存。旧记忆过时或冲突时用 save_memory(id) 更新或 delete_memory 删除。',
      '10. 技能自动匹配（Skill）：下方「可用技能」仅列出目录以省 Token。只要用户的意图命中某个技能的触发条件，先调用 get_skill 读取完整步骤，再严格按步骤执行；如果用户教你一套新的固定流程（「以后我说…你就…」），直接调用 save_skill 保存为新技能。',
      '',
      '# 名册快照',
      `在学：${active.join('、') || '无'}`,
      inactive.length ? `未学：${inactive.join('、')}` : '',
      `机构：${DB.agencies.map(a => a.name).join('、')}；另有“自己开发”表示自己的学生`,
      '',
      '# 长期记忆',
      ...memLines,
      '',
      '# 可用技能（命中场景先调 get_skill 读步骤）',
      ...skillLines
    ].filter(x => x !== null).join('\n');
  }

  /* ---------------------------------------------------------------------- */
  /* AI API 配置与 Agent 循环                                               */
  /* ---------------------------------------------------------------------- */
  function getActiveApi() {
    if (typeof DB.getActiveAgentApi === 'function') return DB.getActiveAgentApi();
    const s = DB.settings;
    return {
      id: 'default',
      name: '默认 DeepSeek',
      endpoint: String(s.deepseekEndpoint || 'https://api.deepseek.com').trim(),
      model: String(s.deepseekModel || 'deepseek-v4-flash').trim(),
      apiKey: String(s.deepseekApiKey || '').trim(),
      isDefault: true
    };
  }

  function buildChatUrl(endpoint) {
    const base = String(endpoint || '').trim().replace(/\/+$/, '');
    if (!base) return '';
    return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  }

  async function callModel(messages) {
    const cfg = getActiveApi();
    const apiKey = String(cfg.apiKey || '').trim();
    if (!apiKey) throw new Error(`「${cfg.name}」尚未填写 API Key（点右上角齿轮配置）`);
    const url = buildChatUrl(cfg.endpoint);
    if (!url) throw new Error(`「${cfg.name}」尚未填写 API 地址（点右上角齿轮配置）`);
    const primary = String(cfg.model || '').trim();
    if (!primary) throw new Error(`「${cfg.name}」尚未填写模型名称（点右上角齿轮配置）`);
    const isDeepSeek = /deepseek\.com/i.test(url);
    const cacheKey = `${cfg.id}|${url}|${primary}`;
    const cachedModel = ST.workingModel && ST.workingModel.startsWith(cacheKey + '|')
      ? ST.workingModel.slice(cacheKey.length + 1) : '';
    const models = cachedModel
      ? [cachedModel]
      : (isDeepSeek && primary !== 'deepseek-chat' ? [primary, 'deepseek-chat'] : [primary]);
    let lastErr = `${cfg.name} 调用失败`;
    for (const model of models) {
      const res = await DB.httpJson(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        timeoutMs: 80000,
        body: { model, messages, tools: TOOLS, tool_choice: 'auto', temperature: 0.2 }
      });
      const msg = res.data && res.data.choices && res.data.choices[0] && res.data.choices[0].message;
      if (res.ok && msg) {
        ST.workingModel = `${cacheKey}|${model}`;
        return msg;
      }
      lastErr = res.data?.error?.message || res.error || `HTTP ${res.status}`;
      if (res.status !== 400 && res.status !== 404 && res.status !== 422) break;
    }
    throw new Error(lastErr);
  }

  async function testActiveApi() {
    const cfg = getActiveApi();
    const apiKey = String(cfg.apiKey || '').trim();
    const url = buildChatUrl(cfg.endpoint);
    const primary = String(cfg.model || '').trim();
    if (!apiKey || !url || !primary) throw new Error('请先补全 API 地址、模型与 Key');
    const isDeepSeek = /deepseek\.com/i.test(url);
    const models = isDeepSeek && primary !== 'deepseek-chat' ? [primary, 'deepseek-chat'] : [primary];
    let lastErr = '连接失败';
    for (const model of models) {
      const res = await DB.httpJson(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        timeoutMs: 25000,
        body: { model, messages: [{ role: 'user', content: 'hi' }], max_tokens: 4 }
      });
      if (res.ok && res.data && res.data.choices && res.data.choices[0]) {
        ST.workingModel = `${cfg.id}|${url}|${primary}|${model}`;
        return { ok: true, model };
      }
      lastErr = res.data?.error?.message || res.error || `HTTP ${res.status}`;
      if (res.status !== 400 && res.status !== 404 && res.status !== 422) break;
    }
    throw new Error(lastErr);
  }

  function apiMessages(sess) {
    let lastUser = -1;
    sess.msgs.forEach((m, i) => { if (m.role === 'user') lastUser = i; });
    let msgs = sess.msgs.map((m, i) => {
      if (m.role === 'assistant' && m.reasoning_content && i < lastUser) {
        const c = Object.assign({}, m); delete c.reasoning_content; return c;
      }
      return m;
    });
    if (msgs.length > 40) {
      let cut = msgs.length - 30;
      while (cut < msgs.length && msgs[cut].role !== 'user') cut++;
      msgs = msgs.slice(cut);
    }
    return [{ role: 'system', content: buildSystemPrompt() }, ...msgs];
  }

  async function runLoop() {
    const sess = curSession();
    if (!sess || ST.busy) return;
    ST.busy = true;
    ST.progress = '思考中';
    renderChat();
    try {
      for (let round = 0; round < MAX_ROUNDS; round++) {
        const msg = await callModel(apiMessages(sess));
        const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
        if (calls.length) {
          const am = { role: 'assistant', content: msg.content || '', tool_calls: calls };
          if (msg.reasoning_content) am.reasoning_content = msg.reasoning_content;
          sess.msgs.push(am);
          for (const tc of calls) {
            const name = tc.function && tc.function.name;
            let args = {};
            try { args = JSON.parse((tc.function && tc.function.arguments) || '{}') || {}; } catch (e) { args = null; }
            ST.progress = (TOOL_LABEL[name] || name || '处理') + '中';
            renderChat();
            let result;
            if (args === null) result = { ok: false, error: '参数不是合法 JSON' };
            else {
              try { result = await execTool(name, args); } catch (e) { result = { ok: false, error: String(e.message || e) }; }
            }
            let content = JSON.stringify(result);
            if (content.length > 8000) content = content.slice(0, 8000) + '…(已截断)';
            sess.msgs.push({ role: 'tool', tool_call_id: tc.id, content });
          }
          sess.updatedAt = Date.now();
          saveSessions();
          ST.progress = '整理结果';
          renderChat();
          continue;
        }
        const text = String(msg.content || '').trim() || '好的。';
        const am = { role: 'assistant', content: text };
        sess.msgs.push(am);
        addUi({ t: 'ai', text });
        break;
      }
      const last = sess.msgs[sess.msgs.length - 1];
      if (last && last.role === 'tool') {
        addUi({ t: 'ai', text: '这次操作步骤太多，我先停在这里。上面的卡片是已经完成的修改。' });
        sess.msgs.push({ role: 'assistant', content: '（步骤过多已中止）' });
      }
    } catch (e) {
      addUi({ t: 'err', text: String(e.message || e) });
    } finally {
      ST.busy = false;
      ST.progress = '';
      ST.lastActiveAt = Date.now();
      sess.updatedAt = Date.now();
      saveSessions();
      renderChat();
    }
  }

  function addUi(item) {
    const sess = curSession();
    if (!sess) return;
    sess.ui.push(item);
    sess.updatedAt = Date.now();
    saveSessions();
    renderChat();
  }

  function send(text) {
    const val = String(text || '').trim();
    if (!val || ST.busy) return;
    if (ST.settingsOpen) closeSettings();
    if (root.scrollTop) root.scrollTop = 0;
    if (screenEl && screenEl.scrollTop) screenEl.scrollTop = 0;
    let sess = curSession();
    if (sess && Date.now() - ST.lastActiveAt > IDLE_MS) sess = null;
    if (!sess) {
      sess = { id: 's_' + Date.now(), title: val.slice(0, 24), createdAt: Date.now(), updatedAt: Date.now(), msgs: [], ui: [] };
      ST.sessions.unshift(sess);
      ST.currentId = sess.id;
      ST.pendingNotes = [];
    }
    const notes = ST.pendingNotes.splice(0);
    const content = notes.length ? `（系统备注：${notes.join('；')}）\n${val}` : val;
    sess.msgs.push({ role: 'user', content });
    sess.ui.push({ t: 'user', text: val });
    ST.lastActiveAt = Date.now();
    saveSessions();
    const inp = $('#agInput', root);
    if (inp) { inp.value = ''; autoGrow(inp); }
    renderAll();
    runLoop();
  }

  /* ---------------------------------------------------------------------- */
  /* 首页卡片                                                               */
  /* ---------------------------------------------------------------------- */
  function lessonStartMs(l) {
    const [y, m, d] = String(l.date || '').split('-').map(Number);
    const [hh, mm] = String(l.t || '0:0').split(':').map(Number);
    return new Date(y || 2000, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0).getTime();
  }
  function lessonGapMin(prev, next) {
    const prevEnd = lessonStartMs(prev) + (Number(prev.dur) || 0) * 60000;
    return Math.round((lessonStartMs(next) - prevEnd) / 60000);
  }
  function fmtGapDur(absMin) {
    const m = Math.max(0, Math.round(absMin));
    const days = Math.floor(m / 1440);
    const hrs = Math.floor((m % 1440) / 60);
    const mins = m % 60;
    if (days > 0) {
      if (hrs > 0 && mins > 0) return `${days}天${hrs}小时${mins}分`;
      if (hrs > 0) return `${days}天${hrs}小时`;
      if (mins > 0) return `${days}天${mins}分`;
      return `${days}天`;
    }
    if (hrs > 0) return mins > 0 ? `${hrs}小时${mins}分` : `${hrs}小时`;
    return `${mins}分钟`;
  }
  function gapBarHTML(prev, next) {
    const gap = lessonGapMin(prev, next);
    if (gap < 0) return `<div class="ag-up-gap bad">时间冲突 · 重叠 ${fmtGapDur(-gap)}</div>`;
    if (gap === 0) return `<div class="ag-up-gap warn">无缝衔接 · 相隔 0 分钟</div>`;
    return `<div class="ag-up-gap ok">相隔 ${fmtGapDur(gap)}</div>`;
  }

  function upcomingLessons(n) {
    const t = today(), hm = nowHM();
    return allLessons()
      .filter(l => l.date > t || (l.date === t && addEndTime(l.t, l.dur) > hm))
      .sort((a, b) => lessonStartMs(a) - lessonStartMs(b) || (Number(a.dur) || 0) - (Number(b.dur) || 0))
      .slice(0, n);
  }

  function recentIncome(n) {
    const t = today();
    const groups = new Map();
    allLessons().forEach(l => {
      const pa = l.raw && l.raw.paid_at ? String(l.raw.paid_at).slice(0, 10) : '';
      if (!l.paid || l.isPrepaid || !(l.amount > 0) || !pa || pa > t) return;
      const self = l.agency === '自己开发' || l.agency === '熟人介绍';
      const key = `${pa}|${self ? 'S' + l.name : 'A' + l.agency}`;
      let g = groups.get(key);
      if (!g) { g = { date: pa, label: self ? l.name : l.agency, sub: '', amount: 0, count: 0 }; groups.set(key, g); }
      g.amount += l.amount; g.count += 1;
    });
    const items = [...groups.values()].map(g => Object.assign(g, { sub: `${g.count} 节课` }));
    DB.monthKeys.forEach(k => DB.months[k].days.forEach(d => (d.recharges || []).forEach(rc => {
      if (rc.date <= t) items.push({ date: rc.date, label: rc.name, sub: `预付 +${fmtH(rc.hours)}h`, amount: rc.amount });
    })));
    return items.sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount).slice(0, n);
  }

  function weekStats() {
    const t = today();
    const wk = DB.buildWeek(DB.getMonday(t));
    let done = 0, pending = 0, count = 0;
    const days = wk.days.map(d => {
      const ls = wk.lessons[d.key] || [];
      let h = 0;
      ls.forEach(l => {
        const hr = l.dur / 60;
        h += hr; count++;
        if (l.done || d.dateFull < t) done += hr; else pending += hr;
      });
      return { name: d.name, h, today: d.today, past: d.dateFull < t };
    });
    return { days, done, pending, count, max: Math.max(1, ...days.map(d => d.h)) };
  }

  function reconReminder() {
    const d = Number(today().slice(8, 10));
    const out = [];
    if (d >= 1 && d <= 5) out.push({ key: 'yanlu', title: '研鹿教育 · 上月入账', sub: '每月 2 号核对上月课时，无误后提现' });
    if (d >= 18 && d <= 23) out.push({ key: 'xdf', title: '新东方 · 周期课时', sub: '上月 21 日 – 本月 20 日总课时核对' });
    return out;
  }

  function homeHTML() {
    const t = today();
    const h = new Date().getHours();
    const hello = h < 5 ? '夜深了' : h < 11 ? '上午好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好';
    const up = upcomingLessons(3);
    const rep = DB.reports[t.slice(0, 7)];
    const inc = recentIncome(4);
    const wk = weekStats();
    const rem = reconReminder();

    const upHTML = up.length ? up.map((l, idx) => `
      ${idx > 0 ? gapBarHTML(up[idx - 1], l) : ''}
      <button type="button" class="ag-up" data-ag-lesson="${l.id}">
        <span class="ag-up-when"><b>${l.t}</b><small>${dayWord(l.date)}</small></span>
        <span class="ag-up-main"><b>${esc(l.name)}</b><small>${esc(l.subject)} · ${l.isPrepaid ? '预付' : esc(l.agency)}</small></span>
        <span class="ag-up-side">${fmtH(l.dur / 60)}h</span>
      </button>`).join('') : '<div class="ag-empty">接下来暂时没有排课</div>';

    const repHTML = rep ? `
      <div class="ag-big">${money(rep.hero.receivable)}</div>
      <div class="ag-bar"><i style="width:${Math.min(100, rep.hero.progress)}%"></i></div>
      <div class="ag-kv"><span>已收 ${money(rep.hero.received)}</span><span>待收 ${money(rep.hero.unreceived)}</span></div>` : '<div class="ag-empty">暂无数据</div>';

    const incHTML = inc.length ? inc.map(x => `
      <div class="ag-inc">
        <span class="ag-inc-date">${x.date.slice(5).replace('-', '/')}</span>
        <span class="ag-inc-main"><b>${esc(x.label)}</b><small>${esc(x.sub)}</small></span>
        <span class="ag-inc-amt">+${money(x.amount)}</span>
      </div>`).join('') : '<div class="ag-empty">还没有入账记录</div>';

    const wkHTML = `
      <div class="ag-big">${fmtH(wk.done + wk.pending)}<small> h</small></div>
      <div class="ag-bars">${wk.days.map(d => `
        <span class="${d.today ? 'today' : ''} ${d.past ? 'past' : ''}"><i style="height:${d.h ? Math.max(8, Math.round(d.h / wk.max * 100)) : 0}%"></i><em>${d.name}</em></span>`).join('')}
      </div>
      <div class="ag-kv"><span>已上 ${fmtH(wk.done)}h</span><span>待上 ${fmtH(wk.pending)}h</span></div>`;

    const remHTML = rem.map(x => `
      <div class="ag-card ag-remind">
        <div class="ag-remind-main"><b>${x.title}</b><small>${x.sub}</small></div>
        <div class="ag-remind-btns">
          ${x.key === 'yanlu'
            ? `<button type="button" data-ag-recon="yanlu">核对</button><button type="button" class="dark" data-ag-send="研鹿提现">提现</button>`
            : `<button type="button" data-ag-recon="xdf">详情</button><button type="button" class="dark" data-ag-send="帮我核对新东方这个周期的课时">核对</button>`}
        </div>
      </div>`).join('');

    const ota = ST.ota;
    const otaBanner = ota.state === 'ready' ? `
      <div class="ag-card ag-ota-banner">
        <div class="ag-remind-main"><b>新版本 v${esc(ota.version)} 已就绪</b><small>${esc(ota.notes || '点击立即刷新生效，数据不会丢失')}</small></div>
        <button type="button" class="ag-ota-btn" data-ag-ota-reload>立即刷新</button>
      </div>` : (ota.state === 'native_required' ? `
      <div class="ag-card ag-remind">
        <div class="ag-remind-main"><b>发现新版安装包 v${esc(ota.version)}</b><small>${esc(ota.notes || '本次含底层更新，需下载安装 APK')}</small></div>
        <button type="button" class="ag-ota-btn" data-ag-ota-apk>下载 APK</button>
      </div>` : '');

    return `
      <div class="ag-home">
        <div class="ag-hello"><b>${hello}</b><span>${DB.today.label}</span></div>
        ${otaBanner}
        ${remHTML}
        <div class="ag-card">
          <div class="ag-card-head"><b>接下来的课</b><button type="button" data-ag-goto="schedule">课表 ›</button></div>
          <div class="ag-ups">${upHTML}</div>
        </div>
        <div class="ag-grid">
          <button type="button" class="ag-card ag-tap" data-ag-goto="reports">
            <div class="ag-card-head"><b>${rep ? Number(rep.key.slice(5)) + '月账册' : '本月账册'}</b><span>${rep && rep.hero.delta != null && rep.hero.receivable > 0 ? `${rep.hero.delta > 0 ? '+' : ''}${rep.hero.delta}%` : ''}</span></div>
            ${repHTML}
          </button>
          <button type="button" class="ag-card ag-tap" data-ag-goto="week">
            <div class="ag-card-head"><b>本周课时</b><span>${wk.count} 节</span></div>
            ${wkHTML}
          </button>
        </div>
        <div class="ag-card">
          <div class="ag-card-head"><b>最近入账</b><button type="button" data-ag-goto="paid">明细 ›</button></div>
          ${incHTML}
        </div>
      </div>`;
  }

  /* ---------------------------------------------------------------------- */
  /* 对话渲染                                                               */
  /* ---------------------------------------------------------------------- */
  function md(text) {
    let h = esc(text);
    h = h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`\n]+)`/g, '<code>$1</code>');
    h = h.replace(/^#{1,4}\s*(.+)$/gm, '<b>$1</b>');
    return h.replace(/\n/g, '<br>');
  }

  const ICON_COPY_SM = '<svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const ICON_CHECK_SM = '<svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

  function itemHTML(it, idx) {
    if (it.t === 'user') return `
      <div class="ag-msg user">
        <div class="ag-user-wrap">
          <div class="ag-bubble">${esc(it.text).replace(/\n/g, '<br>')}</div>
          <div class="ag-msg-bar user">
            <button type="button" class="ag-ai-act" data-ag-copy-msg="${idx}" aria-label="复制消息">${ICON_COPY_SM}<span>复制</span></button>
          </div>
        </div>
      </div>`;
    if (it.t === 'ai') return `
      <div class="ag-msg ai">
        <div class="ag-ai-wrap">
          <div class="ag-ai">${md(it.text)}</div>
          <div class="ag-ai-bar">
            <button type="button" class="ag-ai-act" data-ag-copy-msg="${idx}" aria-label="复制回复">${ICON_COPY_SM}<span>复制</span></button>
          </div>
        </div>
      </div>`;
    if (it.t === 'err') return `
      <div class="ag-msg ai"><div class="ag-err">
        <span>出错了：${esc(it.text)}</span>
        <button type="button" data-ag-retry>重试</button>
      </div></div>`;
    if (it.t === 'op') {
      const can = undoFns.has(it.id);
      return `
        <div class="ag-op">
          <span class="ag-op-ico">✓</span>
          <div class="ag-op-main"><b>${esc(it.title)}</b>${(it.lines || []).map(x => `<small>${esc(x)}</small>`).join('')}</div>
          ${can ? `<button type="button" class="ag-op-x" data-ag-undo="${it.id}" aria-label="撤销这次修改" title="关闭即撤销">✕</button>` : ''}
        </div>`;
    }
    if (it.t === 'stmt') return `
      <div class="ag-stmt">
        <div class="ag-stmt-head"><b>${esc(it.title)}</b><button type="button" data-ag-copy="${idx}">复制</button></div>
        <pre>${esc(it.text)}</pre>
      </div>`;
    if (it.t === 'xdf_recon') {
      const verdict = !it.rows.length
        ? '无排课记录'
        : (it.hasShortfall ? `少排 ${it.shortfallHours}h` : (it.extraHours > 0 ? `✓ 无少排（多 +${it.extraHours}h）` : '✓ 课时一致'));
      const vCls = !it.rows.length ? '' : (it.hasShortfall ? 'bad' : 'ok');
      return `
        <div class="ag-wd">
          <div class="ag-card-head" style="margin-bottom:2px">
            <b>新东方 · ${esc(it.range)}</b>
            <button type="button" data-ag-xdf-detail="${esc(it.cycleMonth || '')}">详情 ›</button>
          </div>
          <div class="ag-kv">
            <span>新东方 <b>${it.remoteTotal}h</b> · ${esc(it.localLabel)} <b>${it.localTotal}h</b></span>
            <span class="${vCls}"><b>${verdict}</b></span>
          </div>
          ${it.rows.length ? `<div class="ag-xdf-list">${it.rows.map(r => {
            const cls = r.status === 'short' ? 'short' : (r.status === 'extra' ? 'extra' : '');
            const tag = r.status === 'short' ? `少 ${r.shortfall}h` : (r.status === 'extra' ? `多 +${r.extra}h` : '一致');
            return `
              <div class="ag-xdf-row ${cls}">
                <div class="ag-xdf-main"><b>${esc(r.student)}</b><small>${esc(r.breakdown || '新东方：0h')}</small></div>
                <div class="ag-xdf-side"><b>${r.remote}h / ${r.local}h</b><span>${tag}</span></div>
              </div>`;
          }).join('')}</div>` : '<div class="ag-empty">该周期暂无新东方排课</div>'}
        </div>`;
    }
    if (it.t === 'withdraw') {
      const live = withdrawCtx.has(it.id);
      let foot = '';
      if (it.state === 'pending' && live) foot = `<div class="ag-wd-btns"><button type="button" data-ag-wd-cancel="${it.id}">取消</button><button type="button" class="dark" data-ag-wd-ok="${it.id}">确认提现 ${money(it.amount)}</button></div>`;
      else if (it.state === 'sending') foot = `<div class="ag-wd-state">提交中…</div>`;
      else if (it.state === 'done') foot = `<div class="ag-wd-state ok">✓ ${esc(it.msg || '提现申请已提交')}</div>`;
      else if (it.state === 'error') foot = `<div class="ag-wd-state bad">提现失败：${esc(it.msg || '')}</div>`;
      else if (it.state === 'cancel') foot = `<div class="ag-wd-state">已取消</div>`;
      else foot = `<div class="ag-wd-state">已过期，请重新发起</div>`;
      return `
        <div class="ag-wd">
          <small>研鹿教育 · 可提现</small>
          <div class="ag-big">${money(it.amount)}</div>
          <div class="ag-kv"><span>${esc(it.account || '')}</span><span class="${it.short ? 'bad' : 'ok'}">${esc(it.recon || '')}</span></div>
          ${foot}
        </div>`;
    }
    return '';
  }

  function chatHTML(sess) {
    const items = sess.ui.map(itemHTML).join('');
    const typing = ST.busy ? `<div class="ag-msg ai"><div class="ag-typing"><i></i><i></i><i></i><span>${esc(ST.progress)}…</span></div></div>` : '';
    return `<div class="ag-chat">${items}${typing}</div>`;
  }

  const CHIPS = [
    { label: '排一节课', fill: '帮我排课：' },
    { label: '找空档排课', send: '帮我看看未来几天什么时候有空档可以排课' },
    { label: '本周课表', send: '这周还有哪些课？' },
    { label: '每周复盘', send: '帮我做一下本周复盘' },
    { label: '本月收入', send: '这个月收入情况怎么样？' },
    { label: '谁还没给钱', send: '现在还有哪些课没收到钱？' },
    { label: '新东方核对', send: '帮我核对新东方这个周期的课时' },
    { label: '研鹿提现', send: '研鹿提现' }
  ];

  function drawerHTML() {
    const list = ST.sessions.slice().sort((a, b) => b.updatedAt - a.updatedAt);
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const fmt = ts => {
      const d = new Date(ts);
      return ts >= t0.getTime() ? `${pad2(d.getHours())}:${pad2(d.getMinutes())}` : `${d.getMonth() + 1}/${d.getDate()}`;
    };
    return `
      <div class="ag-drawer-head"><b>历史会话</b><button type="button" data-ag-new>＋ 新任务</button></div>
      <div class="ag-sess-list">
        ${list.length ? list.map(s => `
          <div class="ag-sess ${s.id === ST.currentId ? 'on' : ''}" data-ag-sess="${s.id}">
            <span><b>${esc(s.title || '未命名')}</b><small>${fmt(s.updatedAt)} · ${s.ui.filter(x => x.t === 'op').length ? s.ui.filter(x => x.t === 'op').length + ' 项修改' : '查询'}</small></span>
            <button type="button" data-ag-del-sess="${s.id}" aria-label="删除会话">✕</button>
          </div>`).join('') : '<div class="ag-empty" style="margin:20px 0">还没有会话</div>'}
      </div>
      ${list.length ? '<button type="button" class="ag-clear" data-ag-clear>清空全部</button>' : ''}`;
  }

  function maskKey(k) {
    const s = String(k || '').trim();
    if (!s) return '未填写 Key';
    if (s.length <= 10) return s.slice(0, 3) + '…';
    return s.slice(0, 6) + '…' + s.slice(-4);
  }
  function shortHost(ep) {
    return String(ep || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '') || '未填写地址';
  }

  function getOtaInfo() {
    if (window.AndroidTeach && typeof window.AndroidTeach.getOtaInfo === 'function') {
      try { return JSON.parse(window.AndroidTeach.getOtaInfo() || '{}'); } catch (e) {}
    }
    return { webCode: 31000, webVersion: '3.1.0', nativeCode: 34, nativeVersion: '3.1.0', isOtaActive: false, repo: 'Dainokami/teach' };
  }

  function otaRowHTML() {
    const info = getOtaInfo();
    const ota = ST.ota;
    let sub = `GitHub 自动热更新 · ${esc(info.repo || 'Dainokami/teach')}`;
    let btn = `<button type="button" class="ag-api-edit" data-ag-ota-check>检查更新</button>`;
    if (ota.state === 'checking') {
      sub = '正在连接 GitHub / CDN 检查新版本…';
      btn = `<button type="button" class="ag-api-edit" disabled>检查中…</button>`;
    } else if (ota.state === 'downloading') {
      sub = `正在静默下载 v${esc(ota.version)}（${ota.done}/${ota.total || '?'}）…`;
      btn = `<button type="button" class="ag-api-edit" disabled>下载中</button>`;
    } else if (ota.state === 'ready') {
      sub = `v${esc(ota.version)} 已下载校验完成${ota.notes ? ' · ' + esc(ota.notes) : ''}`;
      btn = `<button type="button" class="ag-ota-btn" data-ag-ota-reload>立即刷新</button>`;
    } else if (ota.state === 'native_required') {
      sub = `需要安装新版 APK v${esc(ota.version)}`;
      btn = `<button type="button" class="ag-ota-btn" data-ag-ota-apk>下载 APK</button>`;
    } else if (ota.state === 'latest') {
      sub = '当前已是最新版本';
    } else if (ota.state === 'error') {
      sub = `检查失败：${esc(ota.error || '请稍后再试')}`;
    }
    return `
      <div class="ag-set-sec" style="margin-top:14px;margin-bottom:0">
        <div class="ag-set-sec-head">
          <span>应用更新</span>
          <small>打开自动检测</small>
        </div>
        <div class="ag-ota-row">
          <div class="ag-api-main">
            <div class="ag-api-top">
              <b>当前版本 v${esc(info.webVersion || '3.2.0')}</b>
              ${info.isOtaActive ? '<em class="ag-tag">热更新</em>' : ''}
            </div>
            <small>${sub}</small>
          </div>
          ${btn}
        </div>
      </div>`;
  }

  function settingsHTML() {
    const apis = DB.getAgentApis ? DB.getAgentApis() : [getActiveApi()];
    const active = getActiveApi();
    const memories = DB.getAgentMemories ? DB.getAgentMemories() : [];
    const skills = DB.getAgentSkills ? DB.getAgentSkills(false) : [];

    if (ST.settingsView === 'memories') {
      return `
        <div class="ag-modal-grab"></div>
        <div class="ag-modal-head">
          <button type="button" class="ag-modal-back" data-ag-set-home>‹ 返回</button>
          <b>长期记忆 (${memories.length})</b>
          <button type="button" class="ag-modal-x" data-ag-settings-close aria-label="关闭">✕</button>
        </div>
        <p class="ag-set-tip">对话中提到作息忌讳、学生别名或沟通偏好时，Agent 会自动记住并弹出可撤销卡片；也可以在这里手动管理。</p>
        ${memories.length ? `<div class="ag-mem-list">
          ${memories.slice().reverse().map(m => `
            <div class="ag-mem-card">
              <div class="ag-mem-main">
                <div><em class="ag-tag cat-${esc(m.category)}">${esc(MEM_CAT_LABEL[m.category] || '习惯')}</em></div>
                <div class="ag-mem-text">${esc(m.text)}</div>
              </div>
              <div class="ag-mem-acts">
                <button type="button" class="ag-api-edit" data-ag-mem-edit="${esc(m.id)}">编辑</button>
                <button type="button" class="ag-mem-del" data-ag-mem-del="${esc(m.id)}" aria-label="删除记忆">✕</button>
              </div>
            </div>`).join('')}
        </div>` : '<div class="ag-empty" style="text-align:center;padding:24px 0 28px">还没有长期记忆，直接跟 Agent 说「记住…」或点击下方新增</div>'}
        <div class="ag-modal-actions">
          <button type="button" class="ag-btn-dark" data-ag-mem-add>＋ 新增记忆</button>
        </div>`;
    }

    if (ST.settingsView === 'memory_form') {
      const item = ST.editingMemoryId ? memories.find(x => x.id === ST.editingMemoryId) : null;
      const editing = Boolean(item);
      const curCat = item ? item.category : 'habit';
      return `
        <div class="ag-modal-grab"></div>
        <div class="ag-modal-head">
          <button type="button" class="ag-modal-back" data-ag-set-view="memories">‹ 返回</button>
          <b>${editing ? '编辑记忆' : '新增记忆'}</b>
          <button type="button" class="ag-modal-x" data-ag-settings-close aria-label="关闭">✕</button>
        </div>
        <form id="agMemForm" class="ag-api-form" autocomplete="off">
          <input type="hidden" name="id" value="${esc(item ? item.id : '')}">
          <input type="hidden" name="category" id="agMemCatInput" value="${esc(curCat)}">
          <div class="ag-field">
            <label>分类</label>
            <div class="ag-seg-cats">
              <button type="button" class="${curCat === 'habit' ? 'on' : ''}" data-ag-mem-cat="habit">作息/习惯</button>
              <button type="button" class="${curCat === 'alias' ? 'on' : ''}" data-ag-mem-cat="alias">别名/学生</button>
              <button type="button" class="${curCat === 'pref' ? 'on' : ''}" data-ag-mem-cat="pref">偏好/目标</button>
            </div>
          </div>
          <div class="ag-field">
            <label>记忆内容 *</label>
            <textarea name="text" rows="3" maxlength="180" placeholder="例如：上午 10 点前不排课 / 老张指张同学 / 给家长发微信简洁一点，不用感叹号" required>${esc(item ? item.text : '')}</textarea>
          </div>
          <button type="submit" class="ag-btn-dark">${editing ? '保存修改' : '保存记忆'}</button>
          ${editing ? `<button type="button" class="ag-btn-danger" data-ag-mem-del="${esc(item.id)}" data-ag-mem-back="1">删除此记忆</button>` : ''}
        </form>`;
    }

    if (ST.settingsView === 'skills') {
      const enabledCount = skills.filter(s => s.enabled).length;
      return `
        <div class="ag-modal-grab"></div>
        <div class="ag-modal-head">
          <button type="button" class="ag-modal-back" data-ag-set-home>‹ 返回</button>
          <b>技能管理 (${enabledCount}/${skills.length})</b>
          <button type="button" class="ag-modal-x" data-ag-settings-close aria-label="关闭">✕</button>
        </div>
        <p class="ag-set-tip">平时只传目录省 Token，对话命中触发条件时自动读取完整步骤执行。也可以直接对 Agent 说「以后我说 XX，你就按这几步做…」。</p>
        <div class="ag-sk-list">
          ${skills.map(sk => `
            <div class="ag-sk-card ${sk.enabled ? '' : 'off'}">
              <div class="ag-sk-top">
                <div class="ag-sk-title">
                  <b>${esc(sk.name)}</b>
                  <em class="ag-tag ${sk.builtin ? 'builtin' : 'custom'}">${sk.builtin ? (sk.customized ? '内置·已改' : '内置') : '自定义'}</em>
                </div>
                <button type="button" class="ag-switch ${sk.enabled ? 'on' : ''}" data-ag-sk-toggle="${esc(sk.id)}" aria-label="${sk.enabled ? '停用' : '启用'}"></button>
              </div>
              <div class="ag-sk-desc">${esc(sk.description)}</div>
              <div class="ag-sk-foot">
                <small>${sk.enabled ? '对话自动匹配触发' : '已停用'}</small>
                <button type="button" class="ag-api-edit" data-ag-sk-edit="${esc(sk.id)}">查看 / 编辑</button>
              </div>
            </div>`).join('')}
        </div>
        <div class="ag-modal-actions">
          <button type="button" class="ag-btn-dark" data-ag-sk-add>＋ 新建技能</button>
        </div>`;
    }

    if (ST.settingsView === 'skill_form') {
      const item = ST.editingSkillId ? skills.find(x => x.id === ST.editingSkillId) : null;
      const editing = Boolean(item);
      return `
        <div class="ag-modal-grab"></div>
        <div class="ag-modal-head">
          <button type="button" class="ag-modal-back" data-ag-set-view="skills">‹ 返回</button>
          <b>${editing ? '编辑技能' : '新建技能'}</b>
          <button type="button" class="ag-modal-x" data-ag-settings-close aria-label="关闭">✕</button>
        </div>
        <form id="agSkillForm" class="ag-api-form" autocomplete="off">
          <input type="hidden" name="id" value="${esc(item ? item.id : '')}">
          <div class="ag-field">
            <label>技能名称 *</label>
            <input name="name" maxlength="40" value="${esc(item ? item.name : '')}" placeholder="如：周末总结 / 新学员建档" required>
          </div>
          <div class="ag-field">
            <label>何时自动触发（触发条件）*</label>
            <input name="description" maxlength="200" value="${esc(item ? item.description : '')}" placeholder="如：用户说做周末总结或盘点本周收入时使用" required>
          </div>
          <div class="ag-field">
            <label>执行步骤与输出要求（SOP）*</label>
            <textarea name="steps" rows="6" maxlength="2000" placeholder="写明依次查什么数据、注意什么规则、按什么格式回复…" required>${esc(item ? item.steps : '')}</textarea>
          </div>
          <button type="submit" class="ag-btn-dark">${editing ? '保存修改' : '保存并启用'}</button>
          ${editing && item.builtin && item.customized ? `<button type="button" class="ag-btn-soft" data-ag-sk-reset="${esc(item.id)}">恢复内置默认</button>` : ''}
          ${editing && !item.builtin ? `<button type="button" class="ag-btn-danger" data-ag-sk-del="${esc(item.id)}">删除此技能</button>` : ''}
        </form>`;
    }

    if (ST.settingsView === 'form') {
      const item = ST.editingApiId ? apis.find(x => x.id === ST.editingApiId) : null;
      const editing = Boolean(item);
      return `
        <div class="ag-modal-grab"></div>
        <div class="ag-modal-head">
          <button type="button" class="ag-modal-back" data-ag-api-back>‹ 返回</button>
          <b>${editing ? '编辑 API 配置' : '新增 API 配置'}</b>
          <button type="button" class="ag-modal-x" data-ag-settings-close aria-label="关闭">✕</button>
        </div>
        <form id="agApiForm" class="ag-api-form" autocomplete="off">
          <input type="hidden" name="id" value="${esc(item ? item.id : '')}">
          <div class="ag-field">
            <label>配置名称 *</label>
            <input name="name" value="${esc(item ? item.name : '')}" placeholder="如 OpenAI / 硅基流动 / DeepSeek R1" required>
          </div>
          <div class="ag-field">
            <label>API 地址 (Base URL) *</label>
            <input name="endpoint" type="url" value="${esc(item ? item.endpoint : '')}" placeholder="如 https://api.deepseek.com 或 https://.../v1" required>
          </div>
          <div class="ag-field">
            <label>模型名称 (Model) *</label>
            <input name="model" value="${esc(item ? item.model : '')}" placeholder="如 deepseek-chat / gpt-4o-mini" required>
          </div>
          <div class="ag-field">
            <label>API Key *</label>
            <input name="apiKey" value="${esc(item ? item.apiKey : '')}" placeholder="sk-..." required>
          </div>
          <button type="submit" class="ag-btn-dark">${editing ? '保存修改' : '保存并启用'}</button>
          ${editing && !item.isDefault ? `<button type="button" class="ag-btn-danger" data-ag-api-del="${esc(item.id)}">删除此配置</button>` : ''}
        </form>`;
    }

    const enabledSkills = skills.filter(s => s.enabled).length;
    return `
      <div class="ag-modal-grab"></div>
      <div class="ag-modal-head">
        <span></span>
        <b>Agent 设置</b>
        <button type="button" class="ag-modal-x" data-ag-settings-close aria-label="关闭">✕</button>
      </div>
      <div class="ag-set-sec">
        <div class="ag-set-sec-head">
          <span>记忆与技能</span>
          <small>自动生效 · 随周备份本地保存</small>
        </div>
        <div class="ag-nav-list">
          <button type="button" class="ag-nav-row" data-ag-set-view="memories">
            <span class="ag-nav-ico" aria-hidden="true">🧠</span>
            <div class="ag-api-main">
              <div class="ag-api-top"><b>长期记忆</b><em class="ag-tag">${memories.length} 条</em></div>
              <small>作息忌讳、学生别名、语气偏好（对话主动积累）</small>
            </div>
            <span class="ag-nav-arr">›</span>
          </button>
          <button type="button" class="ag-nav-row" data-ag-set-view="skills">
            <span class="ag-nav-ico" aria-hidden="true">⚡</span>
            <div class="ag-api-main">
              <div class="ag-api-top"><b>技能（Skills）</b><em class="ag-tag">${enabledSkills}/${skills.length} 启用</em></div>
              <small>按场景自动匹配多步工作流，支持对话自建</small>
            </div>
            <span class="ag-nav-arr">›</span>
          </button>
        </div>
      </div>
      <div class="ag-set-sec">
        <div class="ag-set-sec-head">
          <span>AI API 配置</span>
          <small>支持 OpenAI 兼容接口</small>
        </div>
        <div class="ag-api-list">
          ${apis.map(c => {
            const on = c.id === active.id;
            return `
              <div class="ag-api-card ${on ? 'on' : ''}" data-ag-api-pick="${esc(c.id)}">
                <span class="ag-api-radio">${on ? '✓' : ''}</span>
                <div class="ag-api-main">
                  <div class="ag-api-top">
                    <b>${esc(c.name)}</b>
                    ${c.isDefault ? '<em class="ag-tag">默认</em>' : ''}
                  </div>
                  <small>${esc(c.model || '未填模型')} · ${esc(shortHost(c.endpoint))}</small>
                  <small class="ag-api-key">${esc(maskKey(c.apiKey))}</small>
                </div>
                <button type="button" class="ag-api-edit" data-ag-api-edit="${esc(c.id)}">编辑</button>
              </div>`;
          }).join('')}
        </div>
      </div>
      <div class="ag-modal-actions">
        <button type="button" class="ag-btn-dark" data-ag-api-add>＋ 新增 API 配置</button>
        <button type="button" class="ag-btn-soft" data-ag-api-test ${ST.testingApi ? 'disabled' : ''}>${ST.testingApi ? '测试中…' : '测试当前连接'}</button>
      </div>
      ${otaRowHTML()}`;
  }

  let settingsClearTimer = null;

  function renderSettings() {
    const layer = $('#agSettingsLayer', root);
    if (!layer) return;
    layer.classList.toggle('open', ST.settingsOpen);
    const panel = $('#agSettingsPanel', root);
    if (!panel) return;
    clearTimeout(settingsClearTimer);
    if (!ST.settingsOpen) {
      settingsClearTimer = setTimeout(() => {
        if (!ST.settingsOpen && panel) panel.innerHTML = '';
      }, 260);
      return;
    }
    panel.innerHTML = settingsHTML();
    const form = $('#agApiForm', panel);
    if (form) {
      form.addEventListener('submit', e => {
        e.preventDefault();
        const fd = new FormData(form);
        const id = String(fd.get('id') || '').trim();
        const name = String(fd.get('name') || '').trim();
        const endpoint = String(fd.get('endpoint') || '').trim();
        const model = String(fd.get('model') || '').trim();
        const apiKey = String(fd.get('apiKey') || '').trim();
        if (!name || !endpoint || !model || !apiKey) {
          APP.toast('请完整填写所有项');
          return;
        }
        const saved = DB.saveAgentApi({ id: id || null, name, endpoint, model, apiKey }, !id);
        ST.workingModel = '';
        ST.settingsView = 'list';
        ST.editingApiId = null;
        renderSettings();
        APP.playSound('stamp');
        APP.toast(id ? `已保存「${saved.name}」` : `已新增并启用「${saved.name}」`);
      });
    }
    const memForm = $('#agMemForm', panel);
    if (memForm) {
      memForm.addEventListener('submit', e => {
        e.preventDefault();
        const fd = new FormData(memForm);
        const id = String(fd.get('id') || '').trim();
        const category = String(fd.get('category') || 'habit').trim();
        const text = String(fd.get('text') || '').trim();
        if (!text) { APP.toast('请填写记忆内容'); return; }
        DB.saveAgentMemory({ id: id || null, category, text });
        ST.settingsView = 'memories';
        ST.editingMemoryId = null;
        renderSettings();
        APP.playSound('stamp');
        APP.toast(id ? '已更新记忆' : '已保存记忆');
      });
    }
    const skForm = $('#agSkillForm', panel);
    if (skForm) {
      skForm.addEventListener('submit', e => {
        e.preventDefault();
        const fd = new FormData(skForm);
        const id = String(fd.get('id') || '').trim();
        const name = String(fd.get('name') || '').trim();
        const description = String(fd.get('description') || '').trim();
        const steps = String(fd.get('steps') || '').trim();
        if (!name || !description || !steps) { APP.toast('请完整填写名称、触发条件与步骤'); return; }
        const res = DB.saveAgentSkill({ id: id || null, name, description, steps, enabled: true });
        ST.settingsView = 'skills';
        ST.editingSkillId = null;
        renderSettings();
        APP.playSound('stamp');
        APP.toast(id ? `已更新技能「${res.skill.name}」` : `已新增技能「${res.skill.name}」`);
      });
    }
  }

  function openSettings(view = 'list', editId = null) {
    ST.settingsOpen = true;
    ST.settingsView = view;
    ST.editingApiId = view === 'form' ? editId : null;
    ST.editingMemoryId = view === 'memory_form' ? editId : null;
    ST.editingSkillId = view === 'skill_form' ? editId : null;
    ST.drawer = false;
    renderDrawer();
    renderSettings();
  }

  function closeSettings() {
    ST.settingsOpen = false;
    ST.settingsView = 'list';
    ST.editingApiId = null;
    ST.editingMemoryId = null;
    ST.editingSkillId = null;
    renderSettings();
  }

  function renderShell() {
    root.innerHTML = `
      <header class="ag-head">
        <button type="button" class="ag-icon" data-ag-drawer aria-label="历史会话">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 7h16M4 12h10M4 17h16"/></svg>
        </button>
        <div class="mode-pill">
          <button type="button" class="on" data-ui-mode="agent">Agent</button>
          <button type="button" data-ui-mode="detail">详细</button>
        </div>
        <button type="button" class="ag-icon" data-ag-new aria-label="新任务">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
        </button>
        <button type="button" class="ag-icon ag-gear" data-ag-settings aria-label="Agent 设置" title="Agent 设置">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.1"/><path d="M19.4 14.2a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V20a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H4a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H10a1.6 1.6 0 0 0 1-1.5V4a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V10a1.6 1.6 0 0 0 1.5 1H20a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"/></svg>
        </button>
      </header>
      <main class="ag-body" id="agBody"></main>
      <footer class="ag-foot">
        <div class="ag-chips" id="agChips">${CHIPS.map((c, i) => `<button type="button" data-ag-chip="${i}">${c.label}</button>`).join('')}</div>
        <div class="ag-inputbox">
          <textarea id="agInput" rows="1" enterkeyhint="send" placeholder="说点什么，比如：明天下午3点给张同学排课"></textarea>
          <button type="button" class="ag-send" id="agSend" aria-label="发送">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>
          </button>
        </div>
      </footer>
      <div class="ag-scrim" data-ag-drawer-close></div>
      <aside class="ag-drawer" id="agDrawer"></aside>
      <div class="ag-modal-layer" id="agSettingsLayer">
        <div class="ag-modal-scrim" data-ag-settings-close></div>
        <div class="ag-modal" id="agSettingsPanel"></div>
      </div>`;
    const inp = $('#agInput', root);
    inp.addEventListener('input', () => { autoGrow(inp); syncSendBtn(); });
    inp.addEventListener('focus', () => {
      if (root.scrollTop) root.scrollTop = 0;
      if (screenEl && screenEl.scrollTop) screenEl.scrollTop = 0;
      const body = $('#agBody', root);
      if (body && curSession()) {
        setTimeout(() => { body.scrollTop = body.scrollHeight; }, 120);
      }
    });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        send(inp.value);
      }
    });
  }

  function autoGrow(el) {
    el.style.height = 'auto';
    el.style.height = Math.min(120, el.scrollHeight) + 'px';
  }
  function syncSendBtn() {
    const btn = $('#agSend', root), inp = $('#agInput', root);
    if (btn && inp) btn.classList.toggle('ready', Boolean(inp.value.trim()) && !ST.busy);
  }

  function renderChat() {
    const body = $('#agBody', root);
    if (!body) return;
    const sess = curSession();
    if (!sess) return renderHome();
    body.innerHTML = chatHTML(sess);
    const chips = $('#agChips', root);
    if (chips) chips.style.display = 'none';
    syncSendBtn();
    requestAnimationFrame(() => { body.scrollTop = body.scrollHeight; });
  }

  function renderHome() {
    const body = $('#agBody', root);
    if (!body) return;
    body.innerHTML = homeHTML();
    const chips = $('#agChips', root);
    if (chips) chips.style.display = '';
    body.scrollTop = 0;
    syncSendBtn();
  }

  function renderDrawer() {
    const d = $('#agDrawer', root);
    if (d) d.innerHTML = drawerHTML();
    root.classList.toggle('drawer-open', ST.drawer);
  }

  function renderAll() {
    if (curSession()) renderChat(); else renderHome();
    renderDrawer();
  }

  function goHome() {
    ST.currentId = null;
    ST.pendingNotes = [];
    ST.drawer = false;
    renderAll();
  }

  /* ---------------------------------------------------------------------- */
  /* 模式切换                                                               */
  /* ---------------------------------------------------------------------- */
  function setMode(mode) {
    ST.mode = mode === 'detail' ? 'detail' : 'agent';
    root.classList.toggle('hidden', ST.mode !== 'agent');
    if (screenEl) screenEl.classList.toggle('agent-mode', ST.mode === 'agent');
    if (typeof APP.syncSystemBar === 'function') APP.syncSystemBar(ST.mode === 'agent');
    if (ST.mode === 'agent') {
      if (!curSession()) renderHome();
    } else {
      ST.drawer = false;
      closeSettings();
      renderDrawer();
      APP.render();
    }
  }

  /* ---------------------------------------------------------------------- */
  /* 事件                                                                   */
  /* ---------------------------------------------------------------------- */
  document.addEventListener('click', e => {
    const modeBtn = e.target.closest('[data-ui-mode]');
    if (modeBtn) {
      if (modeBtn.dataset.uiMode !== ST.mode) setMode(modeBtn.dataset.uiMode);
    }
  });

  root.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('#agSend')) { send($('#agInput', root).value); return; }
    if (t.closest('[data-ag-drawer]')) { ST.drawer = true; renderDrawer(); return; }
    if (t.closest('[data-ag-drawer-close]')) { ST.drawer = false; renderDrawer(); return; }
    if (t.closest('[data-ag-new]')) { goHome(); setTimeout(() => $('#agInput', root)?.focus(), 60); return; }
    if (t.closest('[data-ag-settings]')) { openSettings('list', null); return; }
    if (t.closest('[data-ag-settings-close]')) { closeSettings(); return; }
    if (t.closest('[data-ag-set-home]') || t.closest('[data-ag-api-back]')) {
      ST.settingsView = 'list';
      ST.editingApiId = null;
      ST.editingMemoryId = null;
      ST.editingSkillId = null;
      renderSettings();
      return;
    }
    const setViewBtn = t.closest('[data-ag-set-view]');
    if (setViewBtn) {
      ST.settingsView = setViewBtn.dataset.agSetView || 'list';
      ST.editingApiId = null;
      ST.editingMemoryId = null;
      ST.editingSkillId = null;
      renderSettings();
      return;
    }
    if (t.closest('[data-ag-mem-add]')) { ST.settingsView = 'memory_form'; ST.editingMemoryId = null; renderSettings(); return; }
    const memEdit = t.closest('[data-ag-mem-edit]');
    if (memEdit) { ST.settingsView = 'memory_form'; ST.editingMemoryId = memEdit.dataset.agMemEdit; renderSettings(); return; }
    const memCat = t.closest('[data-ag-mem-cat]');
    if (memCat) {
      const cat = memCat.dataset.agMemCat;
      const inp = $('#agMemCatInput', root);
      if (inp) inp.value = cat;
      root.querySelectorAll('[data-ag-mem-cat]').forEach(b => b.classList.toggle('on', b.dataset.agMemCat === cat));
      return;
    }
    const memDel = t.closest('[data-ag-mem-del]');
    if (memDel) {
      if (DB.deleteAgentMemory && DB.deleteAgentMemory(memDel.dataset.agMemDel)) {
        if (memDel.dataset.agMemBack) { ST.settingsView = 'memories'; ST.editingMemoryId = null; }
        renderSettings();
        APP.playSound('page');
        APP.toast('已删除这条记忆');
      }
      return;
    }
    if (t.closest('[data-ag-sk-add]')) { ST.settingsView = 'skill_form'; ST.editingSkillId = null; renderSettings(); return; }
    const skEdit = t.closest('[data-ag-sk-edit]');
    if (skEdit) { ST.settingsView = 'skill_form'; ST.editingSkillId = skEdit.dataset.agSkEdit; renderSettings(); return; }
    const skToggle = t.closest('[data-ag-sk-toggle]');
    if (skToggle) {
      const sk = DB.toggleAgentSkill ? DB.toggleAgentSkill(skToggle.dataset.agSkToggle) : null;
      if (sk) {
        renderSettings();
        APP.playSound('page');
        APP.toast(sk.enabled ? `已启用「${sk.name}」` : `已停用「${sk.name}」`);
      }
      return;
    }
    const skReset = t.closest('[data-ag-sk-reset]');
    if (skReset) {
      const sk = DB.resetAgentSkill ? DB.resetAgentSkill(skReset.dataset.agSkReset) : null;
      if (sk) {
        renderSettings();
        APP.playSound('stamp');
        APP.toast(`已恢复「${sk.name}」为内置默认`);
      }
      return;
    }
    const skDel = t.closest('[data-ag-sk-del]');
    if (skDel) {
      const res = DB.deleteAgentSkill ? DB.deleteAgentSkill(skDel.dataset.agSkDel) : null;
      if (res) {
        ST.settingsView = 'skills';
        ST.editingSkillId = null;
        renderSettings();
        APP.playSound('page');
        APP.toast(`已删除技能「${res.skill.name}」`);
      }
      return;
    }
    if (t.closest('[data-ag-api-add]')) { ST.settingsView = 'form'; ST.editingApiId = null; renderSettings(); return; }

    const apiEdit = t.closest('[data-ag-api-edit]');
    if (apiEdit) {
      e.stopPropagation();
      ST.settingsView = 'form';
      ST.editingApiId = apiEdit.dataset.agApiEdit;
      renderSettings();
      return;
    }

    const apiDel = t.closest('[data-ag-api-del]');
    if (apiDel) {
      const id = apiDel.dataset.agApiDel;
      if (DB.deleteAgentApi && DB.deleteAgentApi(id)) {
        ST.workingModel = '';
        ST.settingsView = 'list';
        ST.editingApiId = null;
        renderSettings();
        APP.playSound('page');
        APP.toast('已删除该 API 配置');
      }
      return;
    }

    const apiPick = t.closest('[data-ag-api-pick]');
    if (apiPick) {
      const id = apiPick.dataset.agApiPick;
      const picked = DB.setActiveAgentApi ? DB.setActiveAgentApi(id) : null;
      if (picked) {
        ST.workingModel = '';
        renderSettings();
        APP.playSound('stamp');
        APP.toast(`已切换至「${picked.name}」`);
      }
      return;
    }

    if (t.closest('[data-ag-api-test]')) {
      if (ST.testingApi) return;
      ST.testingApi = true;
      renderSettings();
      testActiveApi()
        .then(r => {
          APP.playSound('done');
          APP.toast(`连接正常（${r.model}）`);
        })
        .catch(err => {
          APP.toast('连接失败：' + (err.message || err));
        })
        .finally(() => {
          ST.testingApi = false;
          renderSettings();
        });
      return;
    }

    if (t.closest('[data-ag-ota-check]')) {
      if (window.AndroidTeach && typeof window.AndroidTeach.checkOtaUpdate === 'function') {
        ST.ota = { state: 'checking', version: '', notes: '', done: 0, total: 0, apkUrl: '', error: '' };
        renderSettings();
        window.AndroidTeach.checkOtaUpdate(true);
      } else {
        APP.toast('自动热更新仅在安卓 App 内生效');
      }
      return;
    }

    if (t.closest('[data-ag-ota-reload]')) {
      if (window.AndroidTeach && typeof window.AndroidTeach.reloadApp === 'function') {
        window.AndroidTeach.reloadApp();
      } else {
        location.reload();
      }
      return;
    }

    if (t.closest('[data-ag-ota-apk]')) {
      const url = ST.ota.apkUrl || 'https://github.com/Dainokami/teach/releases/latest/download/teach-android.apk';
      if (window.AndroidTeach && typeof window.AndroidTeach.openExternalUrl === 'function') {
        window.AndroidTeach.openExternalUrl(url);
      } else {
        window.open(url, '_blank');
      }
      return;
    }

    const delSess = t.closest('[data-ag-del-sess]');
    if (delSess) {
      e.stopPropagation();
      const id = delSess.dataset.agDelSess;
      ST.sessions = ST.sessions.filter(s => s.id !== id);
      if (ST.currentId === id) ST.currentId = null;
      saveSessions();
      renderAll();
      return;
    }
    if (t.closest('[data-ag-clear]')) {
      ST.sessions = [];
      ST.currentId = null;
      saveSessions();
      renderAll();
      return;
    }
    const sessRow = t.closest('[data-ag-sess]');
    if (sessRow) {
      ST.currentId = sessRow.dataset.agSess;
      ST.lastActiveAt = Date.now();
      ST.pendingNotes = [];
      ST.drawer = false;
      renderAll();
      return;
    }

    const chip = t.closest('[data-ag-chip]');
    if (chip) {
      const c = CHIPS[Number(chip.dataset.agChip)];
      if (c.send) send(c.send);
      else {
        const inp = $('#agInput', root);
        inp.value = c.fill; autoGrow(inp); syncSendBtn(); inp.focus();
        try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (er) {}
      }
      return;
    }
    const sendBtn = t.closest('[data-ag-send]');
    if (sendBtn) { goHome(); send(sendBtn.dataset.agSend); return; }

    const lessonBtn = t.closest('[data-ag-lesson]');
    if (lessonBtn) { APP.sheetLessonActions(Number(lessonBtn.dataset.agLesson)); return; }

    const xdfDet = t.closest('[data-ag-xdf-detail]');
    if (xdfDet) {
      APP.sheetXdfReconcile(xdfDet.dataset.agXdfDetail || '', false);
      return;
    }

    const recon = t.closest('[data-ag-recon]');
    if (recon) {
      if (recon.dataset.agRecon === 'yanlu') APP.sheetYanluReconcile(DB.shiftMonthKey(today().slice(0, 7), -1));
      else APP.sheetXdfReconcile('', true);
      return;
    }

    const go = t.closest('[data-ag-goto]');
    if (go) {
      const g = go.dataset.agGoto;
      if (g === 'paid') { APP.S.rmonth = today().slice(0, 7); APP.openDrill('paid'); return; }
      setMode('detail');
      if (g === 'reports') APP.openReportMonth(today().slice(0, 7));
      else if (g === 'week') APP.openSchedule('week', today());
      else APP.openSchedule('month', today());
      return;
    }

    const undoBtn = t.closest('[data-ag-undo]');
    if (undoBtn) {
      const id = undoBtn.dataset.agUndo;
      const fn = undoFns.get(id);
      const sess = curSession();
      if (fn && sess) {
        fn();
        undoFns.delete(id);
        const idx = sess.ui.findIndex(x => x.id === id);
        const item = idx > -1 ? sess.ui[idx] : null;
        if (idx > -1) sess.ui.splice(idx, 1);
        if (item) ST.pendingNotes.push(`用户已撤销「${item.title}${item.lines && item.lines[0] ? '：' + item.lines[0] : ''}」，该修改已不存在`);
        saveSessions();
        APP.render();
        renderChat();
        APP.playSound('page');
        APP.toast('已撤销这次修改');
      }
      return;
    }

    const cp = t.closest('[data-ag-copy]');
    if (cp) {
      const sess = curSession();
      const it = sess && sess.ui[Number(cp.dataset.agCopy)];
      if (it) APP.copyText(it.text, it.title);
      return;
    }

    const cpMsg = t.closest('[data-ag-copy-msg]');
    if (cpMsg) {
      const sess = curSession();
      const it = sess && sess.ui[Number(cpMsg.dataset.agCopyMsg)];
      if (it && it.text != null) {
        APP.copyText(it.text);
        cpMsg.classList.add('copied');
        cpMsg.innerHTML = `${ICON_CHECK_SM}<span>已复制</span>`;
        clearTimeout(cpMsg._t);
        cpMsg._t = setTimeout(() => {
          cpMsg.classList.remove('copied');
          cpMsg.innerHTML = `${ICON_COPY_SM}<span>复制</span>`;
        }, 1600);
      }
      return;
    }

    if (t.closest('[data-ag-retry]')) {
      const sess = curSession();
      if (sess) {
        const i = sess.ui.map(x => x.t).lastIndexOf('err');
        if (i > -1) sess.ui.splice(i, 1);
        runLoop();
      }
      return;
    }

    const wdOk = t.closest('[data-ag-wd-ok]');
    if (wdOk) {
      const id = wdOk.dataset.agWdOk;
      const ctx = withdrawCtx.get(id);
      const sess = curSession();
      const it = sess && sess.ui.find(x => x.id === id);
      if (!ctx || !it) return;
      it.state = 'sending';
      renderChat();
      DB.yanlu.submitWithdrawal(ctx.amount, ctx.acctId)
        .then(res => {
          it.state = 'done'; it.msg = res.msg || '提现申请已提交';
          APP.playSound('coin');
          ST.pendingNotes.push(`用户已确认研鹿提现 ${money(ctx.amount)}，结果：成功`);
        })
        .catch(err => {
          it.state = 'error'; it.msg = err.message || String(err);
          ST.pendingNotes.push(`用户点了研鹿提现但失败：${it.msg}`);
        })
        .finally(() => { withdrawCtx.delete(id); saveSessions(); renderChat(); });
      return;
    }
    const wdNo = t.closest('[data-ag-wd-cancel]');
    if (wdNo) {
      const id = wdNo.dataset.agWdCancel;
      const sess = curSession();
      const it = sess && sess.ui.find(x => x.id === id);
      withdrawCtx.delete(id);
      if (it) { it.state = 'cancel'; ST.pendingNotes.push('用户取消了研鹿提现'); saveSessions(); renderChat(); }
    }
  });

  /* Agent 界面手势：左→右打开会话侧栏；右→左收起侧栏，或直接切到详细界面第一页（名册） */
  let SW = null;
  function hasTextSelection() {
    try {
      const sel = window.getSelection && window.getSelection();
      return Boolean(sel && !sel.isCollapsed && sel.toString().length > 0);
    } catch (e) { return false; }
  }
  root.addEventListener('touchstart', e => {
    if (ST.settingsOpen || (typeof APP.isSheetOpen === 'function' && APP.isSheetOpen()) || hasTextSelection()) { SW = null; return; }
    const tc = e.touches[0];
    if (!tc || e.touches.length > 1) { SW = null; return; }
    if (e.target.closest('.ag-chips, textarea, .ag-stmt pre')) { SW = null; return; }
    SW = { x: tc.clientX, y: tc.clientY, t: Date.now() };
  }, { passive: true });
  root.addEventListener('touchend', e => {
    if (!SW) return;
    if (hasTextSelection()) { SW = null; return; }
    const tc = e.changedTouches[0];
    const dx = tc.clientX - SW.x, dy = tc.clientY - SW.y;
    const fast = Date.now() - SW.t < 800;
    SW = null;
    if (Math.abs(dx) < 48 || Math.abs(dy) > Math.abs(dx) * 0.75 || !fast) return;
    if (dx > 0 && !ST.drawer) {
      ST.drawer = true;
      renderDrawer();
    } else if (dx < 0) {
      if (ST.drawer) {
        ST.drawer = false;
        renderDrawer();
      } else {
        APP.S.tab = 'students';
        APP.playSound('page');
        setMode('detail');
      }
    }
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ST.mode === 'agent' && curSession() && !ST.busy && Date.now() - ST.lastActiveAt > IDLE_MS) {
      goHome();
    }
  });

  /* 安卓返回键：设置弹窗 → 侧栏 → 弹窗 → 详细模式回 Agent → 对话回首页 → 退出 */
  const origBack = window.__onAndroidBack;
  window.__onAndroidBack = function () {
    if (ST.mode === 'agent' && ST.settingsOpen) {
      if (ST.settingsView === 'memory_form') {
        ST.settingsView = 'memories';
        ST.editingMemoryId = null;
        renderSettings();
      } else if (ST.settingsView === 'skill_form') {
        ST.settingsView = 'skills';
        ST.editingSkillId = null;
        renderSettings();
      } else if (ST.settingsView !== 'list') {
        ST.settingsView = 'list';
        ST.editingApiId = null;
        ST.editingMemoryId = null;
        ST.editingSkillId = null;
        renderSettings();
      } else {
        closeSettings();
      }
      return true;
    }
    if (ST.mode === 'agent' && ST.drawer) { ST.drawer = false; renderDrawer(); return true; }
    if (typeof origBack === 'function' && origBack()) return true;
    if (ST.mode === 'detail') { setMode('agent'); return true; }
    if (curSession()) { goHome(); return true; }
    return false;
  };

  window.TeachAgent = {
    setMode,
    send,
    goHome,
    openSettings,
    closeSettings,
    getActiveApi,
    onDataChanged() {
      if (ST.mode === 'agent' && !curSession()) renderHome();
    },
    _tools: { READ, WRITE, SPECIAL, execTool, TOOLS, buildSystemPrompt, resolveStudent, resolveAgency }
  };

  window.__onOtaEvent = function (ev) {
    if (!ev || !ev.state) return;
    ST.ota = Object.assign({}, ST.ota, ev);
    if (ST.settingsOpen) renderSettings();
    if (ST.mode === 'agent' && !curSession()) renderHome();
    if (ev.state === 'ready') {
      APP.playSound('done');
      APP.toast(`新版本 v${ev.version} 已就绪，点首页横幅或设置立即刷新`);
    } else if (ev.state === 'latest' && ST.settingsOpen) {
      APP.toast(`已是最新版本 v${ev.version}`);
    } else if (ev.state === 'error' && ST.settingsOpen) {
      APP.toast('检查更新失败：' + (ev.error || '网络异常'));
    }
  };

  renderShell();
  renderAll();
  setMode(ST.mode);

  if (window.AndroidTeach && typeof window.AndroidTeach.confirmOtaBoot === 'function') {
    try { window.AndroidTeach.confirmOtaBoot(); } catch (e) {}
  }
  setTimeout(() => {
    if (window.AndroidTeach && typeof window.AndroidTeach.checkOtaUpdate === 'function') {
      try { window.AndroidTeach.checkOtaUpdate(false); } catch (e) {}
    }
  }, 2600);
})();
