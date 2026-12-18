/* 副业课程管理 · 纯本地安卓版数据与存储引擎 */
window.REAL_SQL_SEED = {"agencies": [], "students": [], "lessons": [], "recharges": []};
window.DB = (function () {
  const STORAGE_PREFIX = 'teach_paper_local_v2_';
  const MODE_KEY = 'teach_paper_local_mode_v2';
  const SETTINGS_KEY = 'teach_paper_local_settings_v2';
  const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const WD_FULL = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const CN_WEEK = ['日', '一', '二', '三', '四', '五', '六'];
  const pad = n => String(n).padStart(2, '0');
  const round2 = v => Math.round((Number(v) || 0) * 100) / 100;
  const roundInt = v => Math.round(Number(v) || 0);

  const nowDt = new Date();
  const TODAY = `${nowDt.getFullYear()}-${pad(nowDt.getMonth() + 1)}-${pad(nowDt.getDate())}`;
  const CUR_MONTH = TODAY.slice(0, 7);

  function getMonday(dateStr) {
    const d = new Date(dateStr.slice(0, 10) + 'T00:00:00');
    const diff = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - diff);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function settlementLabel(type, weekday, day, offset) {
    const t = type || 'per_lesson';
    if (t === 'prepaid') return '预付课时';
    const off = offset === 'next' ? '下' : '本';
    if (t === 'per_lesson') return '次结';
    if (t === 'weekly') {
      const w = (weekday !== null && weekday !== undefined && weekday !== '') ? Number(weekday) : 5;
      return `${off}周周${CN_WEEK[w] || '五'}结`;
    }
    const d = Math.max(1, Math.min(31, Number(day || 15)));
    return `${off}月${d}号结`;
  }

  function computeReceivableDate(dateStr, ruleSource) {
    const src = ruleSource || {};
    const type = src.settlement_type || 'per_lesson';
    const offset = src.settlement_offset || 'current';
    const dt = new Date(dateStr.slice(0, 10) + 'T00:00:00');
    if (isNaN(dt.getTime())) return dateStr.slice(0, 10);

    if (type === 'per_lesson' || type === 'prepaid') return dateStr.slice(0, 10);

    if (type === 'weekly') {
      const target = (src.settlement_weekday !== null && src.settlement_weekday !== undefined && src.settlement_weekday !== '')
        ? Number(src.settlement_weekday) : 5;
      const startW = dt.getDay();
      let days = (target - startW + 7) % 7;
      if (offset === 'current' && days === 0) days = 7;
      const pay = new Date(dt);
      pay.setDate(pay.getDate() + days + (offset === 'next' ? 7 : 0));
      return `${pay.getFullYear()}-${pad(pay.getMonth() + 1)}-${pad(pay.getDate())}`;
    }

    const day = Math.max(1, Math.min(31, Number(src.settlement_day || 15)));
    let y = dt.getFullYear(), m = dt.getMonth();
    const lastDayCur = new Date(y, m + 1, 0).getDate();
    let cand = new Date(y, m, Math.min(day, lastDayCur));
    if (offset === 'next' || dt >= cand) {
      m += 1;
      if (m > 11) { m = 0; y += 1; }
      const lastDayNext = new Date(y, m + 1, 0).getDate();
      cand = new Date(y, m, Math.min(day, lastDayNext));
    }
    return `${cand.getFullYear()}-${pad(cand.getMonth() + 1)}-${pad(cand.getDate())}`;
  }

  /* 构建高密度满课演示数据（基于真实机构与学生姓名，填充 10-12 月高频排课） */
  function buildShowcaseSeed() {
    const agencies = [
      { id: 1, name: '示例机构A', contact_name: '', contact_phone: '', default_hourly_rate: 160, default_billing_amount: 160, default_billing_minutes: 60, settlement_type: 'monthly', settlement_weekday: null, settlement_day: 15, settlement_offset: 'next', commission_note: '', status: 'active', note: '' }
    ];
    const showcaseStudents = [
      { id: 101, name: '演示同学A', subject_name: '数据结构', status: 'active', source_type: 'agency', agency_id: 1, billing_amount: 160, billing_minutes: 60, settlement_type: 'monthly', settlement_day: 15, settlement_offset: 'next', phone: '', school: '', grade: '', major: '', note: '' },
      { id: 102, name: '演示同学B', subject_name: 'Python', status: 'active', source_type: 'self', agency_id: null, billing_amount: 200, billing_minutes: 60, settlement_type: 'per_lesson', settlement_day: null, settlement_offset: 'current', phone: '', school: '', grade: '', major: '', note: '' }
    ];
    return { agencies, students: showcaseStudents, lessons: [], recharges: [] };
  }

  let currentMode = localStorage.getItem(MODE_KEY) || 'real';
  if (!['real', 'showcase'].includes(currentMode)) currentMode = 'real';

  const defaultSettings = {
    teacherName: '王老师',
    defaultSettlement: '周结 · 周五',
    soundEnabled: true,
    reminderEnabled: true,
    lastBackupAt: '2026-11-26 17:28',
    lastAutoSaveAt: '',
    syncFolderName: '',
    yanluMobile: '',
    yanluAccountType: 1,
    yanluToken: '',
    yanluLastKeepAliveAt: 0,
    yanluLastCheckMonth: '',
    xdfUsername: '',
    xdfPassword: '',
    xdfLoggedIn: false,
    xdfLastKeepAliveAt: 0,
    xdfLastCheckCycle: '',
    deepseekApiKey: '',
    deepseekEndpoint: 'https://api.deepseek.com',
    deepseekModel: 'deepseek-v4-flash',
    agentApis: null,
    activeAgentApiId: 'default',
    agentMemories: [],
    agentSkills: null
  };

  const MAX_AGENT_MEMORIES = 60;
  const BUILTIN_AGENT_SKILLS = [
    {
      id: 'sk_find_slot',
      name: '找空档排课',
      description: '用户想找空闲时间、问什么时候能排课、或让推荐合适上课时段时使用',
      steps: [
        '1. 先核对「长期记忆」中的作息习惯与忌讳时段（例如几点前不排课、每周固定有事时段、课间休息要求）。',
        '2. 调 list_lessons 拉取目标日期范围（未指定则默认今天起未来 7 天）的全部排课；若提到具体学生，顺手调 get_student 了解其常规时长与机构。',
        '3. 逐日分析空闲段，避开已有课程重叠（间隔 < 0）和作息忌讳，尽量保留课间缓冲；若只能无缝衔接（间隔 0 分钟）须明确标出。',
        '4. 推荐 3 个最合理的具体时段（写明日期、星期、起止时间、以及前后课间隔情况），最后询问用户确认排哪一个即可直接写入课表。'
      ].join('\n')
    },
    {
      id: 'sk_month_close',
      name: '月末/月初结账',
      description: '用户要做月末结账、月初对账盘点、汇总未收欠款或联动核对研鹿/新东方时使用',
      steps: [
        '1. 确定结账月份：月初 1–10 号默认盘点上月，中下旬默认盘点本月，用户指定月份则按指定月份。',
        '2. 调用 get_month_report(month) 与 list_unpaid(month) 获取该月总应收、已收、待收与按机构/个人分组的欠款明细。',
        '3. 判断机构核对：若当前在每月 1–5 号或用户提到研鹿，调用 yanlu_withdraw 核对研鹿上月入账与可提现余额（仅弹窗由用户确认）；若当前在每月 18–23 号或用户提到新东方，调用 xdf_reconcile 跑同周期（上月21日–本月20日）核对。',
        '4. 按三段输出结账清单：① 收支总览 ② 待收与逾期清单（按机构/学生分项） ③ 研鹿/新东方核对结论及下一步建议（如生成对账单或写催款文案）。'
      ].join('\n')
    },
    {
      id: 'sk_followup_copy',
      name: '续费/催款微信文案',
      description: '用户要给家长、学生或机构老师写续费提醒、上课明细、催款或对账微信消息时使用',
      steps: [
        '1. 识别对象并调取真实数据：',
        '   - 预付课时学生：调 get_prepaid_status(name) 获取预付总课时、已上课时、剩余课时与上课记录（需要规范明细卡片时可顺手调 build_statement(type="prepaid")）。',
        '   - 未收/逾期学费：调 list_unpaid 查清对应学生或机构的未收节数、日期与总金额；若要发机构对账单，优先调 build_statement(type="agency")。',
        '2. 严格遵守「长期记忆」中用户的语气、称呼、标点习惯；若无特别约定，则采用礼貌简洁、客观清晰、不生硬的口吻。',
        '3. 直接输出一段开箱即可发微信的纯正文文案（不夹杂多余客套或前后缀解释），方便用户点消息下方的「复制」按钮一键发送。'
      ].join('\n')
    },
    {
      id: 'sk_weekly_review',
      name: '每周复盘',
      description: '用户要做本周/上周总结、每周复盘、或检查有没有漏勾「已上」课程时使用',
      steps: [
        '1. 根据当前日期算出本周（周一至周日）与下周（周一至周日）范围，分别调 list_lessons 拉取本周与下周课表，并调 get_month_report 查看本月整体进度。',
        '2. 汇总本周总节数、总课时与收入（区分已上与待上），若「长期记忆」中有月目标或周目标则顺带对比差距。',
        '3. 排查本周及过去几天已过结束时间但仍未勾选「已上」（done=false）的课程，逐条列出疑似漏勾的课，询问是否需要一键批量标记为已上。',
        '4. 扫描下周排课密度，重点提醒课多、无缝衔接（0 分钟间隔）或时间冲突的日子，最后给出一句简明小结。'
      ].join('\n')
    }
  ];

  const MEM_CATS = ['habit', 'alias', 'pref'];
  function normMemCat(c) {
    const s = String(c || '').trim().toLowerCase();
    if (s === 'alias' || s.includes('别') || s.includes('名') || s.includes('学生')) return 'alias';
    if (s === 'pref' || s.includes('偏') || s.includes('风') || s.includes('语气') || s.includes('目标') || s.includes('备注')) return 'pref';
    return MEM_CATS.includes(s) ? s : 'habit';
  }
  function ensureAgentMemories() {
    if (!Array.isArray(settings.agentMemories)) settings.agentMemories = [];
    const seen = new Set();
    settings.agentMemories = settings.agentMemories
      .filter(x => x && typeof x === 'object' && String(x.text || '').trim())
      .map((x, i) => ({
        id: String(x.id || ('mem_' + (x.createdAt || Date.now()) + '_' + i)),
        category: normMemCat(x.category),
        text: String(x.text).trim().slice(0, 180),
        createdAt: Number(x.createdAt) || Date.now(),
        updatedAt: Number(x.updatedAt) || Number(x.createdAt) || Date.now()
      }))
      .filter(x => {
        if (seen.has(x.id)) return false;
        seen.add(x.id);
        return true;
      })
      .slice(0, MAX_AGENT_MEMORIES);
    return settings.agentMemories;
  }
  function ensureAgentSkills() {
    const raw = Array.isArray(settings.agentSkills) ? settings.agentSkills : [];
    const byId = new Map();
    raw.forEach(x => {
      if (x && typeof x === 'object' && x.id) byId.set(String(x.id), x);
    });
    const out = [];
    BUILTIN_AGENT_SKILLS.forEach(def => {
      const saved = byId.get(def.id);
      if (saved) {
        const customized = Boolean(saved.customized);
        out.push({
          id: def.id,
          name: customized && String(saved.name || '').trim() ? String(saved.name).trim().slice(0, 40) : def.name,
          description: customized && String(saved.description || '').trim() ? String(saved.description).trim().slice(0, 200) : def.description,
          steps: customized && String(saved.steps || '').trim() ? String(saved.steps).trim().slice(0, 2000) : def.steps,
          enabled: saved.enabled !== false,
          builtin: true,
          customized,
          updatedAt: Number(saved.updatedAt) || 0
        });
        byId.delete(def.id);
      } else {
        out.push({
          id: def.id,
          name: def.name,
          description: def.description,
          steps: def.steps,
          enabled: true,
          builtin: true,
          customized: false,
          updatedAt: 0
        });
      }
    });
    byId.forEach(saved => {
      const name = String(saved.name || '').trim();
      const steps = String(saved.steps || '').trim();
      if (!name || !steps) return;
      out.push({
        id: String(saved.id),
        name: name.slice(0, 40),
        description: String(saved.description || '').trim().slice(0, 200) || `执行「${name}」时使用`,
        steps: steps.slice(0, 2000),
        enabled: saved.enabled !== false,
        builtin: false,
        customized: false,
        updatedAt: Number(saved.updatedAt) || Date.now()
      });
    });
    settings.agentSkills = out;
    return settings.agentSkills;
  }

  let settings = Object.assign({}, defaultSettings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'));
  function ensureAgentApis() {
    if (!Array.isArray(settings.agentApis)) settings.agentApis = [];
    let def = settings.agentApis.find(x => x && x.id === 'default');
    if (!def) {
      def = {
        id: 'default',
        name: '默认 DeepSeek',
        endpoint: String(settings.deepseekEndpoint || 'https://api.deepseek.com').trim(),
        model: String(settings.deepseekModel || 'deepseek-v4-flash').trim(),
        apiKey: String(settings.deepseekApiKey || '').trim(),
        isDefault: true
      };
      settings.agentApis.unshift(def);
    } else {
      def.isDefault = true;
      if (!def.name) def.name = '默认 DeepSeek';
      if (!def.endpoint) def.endpoint = String(settings.deepseekEndpoint || 'https://api.deepseek.com').trim();
      if (!def.model) def.model = String(settings.deepseekModel || 'deepseek-v4-flash').trim();
      if (def.apiKey === undefined || def.apiKey === null) def.apiKey = String(settings.deepseekApiKey || '').trim();
    }
    if (!settings.agentApis.some(x => x && x.id === settings.activeAgentApiId)) {
      settings.activeAgentApiId = 'default';
    }
    return settings.agentApis;
  }
  ensureAgentApis();
  ensureAgentMemories();
  ensureAgentSkills();
  if (!localStorage.getItem(SETTINGS_KEY)) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
  }
  if (window.AndroidTeach && typeof window.AndroidTeach.getPref === 'function') {
    try {
      const nativeTok = window.AndroidTeach.getPref('yanlu_token', '');
      if (!settings.yanluToken && nativeTok) {
        settings.yanluToken = nativeTok;
      } else if (settings.yanluToken && !nativeTok && typeof window.AndroidTeach.setPref === 'function') {
        window.AndroidTeach.setPref('yanlu_token', settings.yanluToken);
      }
    } catch (e) {}
  }
  function saveSettings(skipAutoSave = false) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    if (window.AndroidTeach && typeof window.AndroidTeach.setPref === 'function') {
      try {
        window.AndroidTeach.setPref('yanlu_token', settings.yanluToken || '');
      } catch (e) {}
    }
    if (!skipAutoSave && typeof api !== 'undefined' && api.autoSaveToFolder) {
      api.autoSaveToFolder();
    }
  }

  let rawState = null;

  function loadRawState(mode) {
    const raw = localStorage.getItem(STORAGE_PREFIX + mode);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.students) && Array.isArray(parsed.lessons)) {
          if (!Array.isArray(parsed.recharges)) parsed.recharges = [];
          return parsed;
        }
      } catch (e) {}
    }
    const seed = mode === 'showcase' ? buildShowcaseSeed() : JSON.parse(JSON.stringify(window.REAL_SQL_SEED));
    if (!Array.isArray(seed.recharges)) seed.recharges = [];
    localStorage.setItem(STORAGE_PREFIX + mode, JSON.stringify(seed));
    return seed;
  }

  function saveRawState(skipAutoSave = false) {
    if (!rawState) return;
    localStorage.setItem(STORAGE_PREFIX + currentMode, JSON.stringify(rawState));
    if (!skipAutoSave && typeof api !== 'undefined' && api.autoSaveToFolder) {
      api.autoSaveToFolder();
    }
  }

  const CUR_WEEK_MONDAY = getMonday(TODAY);
  const CUR_WEEK_FILE = `teach-week-${CUR_WEEK_MONDAY}.json`;

  const api = {
    mode: currentMode,
    settings,
    saveSettings,
    getAgentApis() {
      return ensureAgentApis();
    },
    getActiveAgentApi() {
      const list = ensureAgentApis();
      return list.find(x => x.id === settings.activeAgentApiId) || list[0];
    },
    setActiveAgentApi(id) {
      const list = ensureAgentApis();
      const hit = list.find(x => x.id === id);
      if (!hit) return null;
      settings.activeAgentApiId = hit.id;
      saveSettings();
      return hit;
    },
    saveAgentApi(payload, activate = false) {
      const list = ensureAgentApis();
      const name = String(payload.name || '').trim() || '自定义 API';
      const endpoint = String(payload.endpoint || '').trim().replace(/\/+$/, '');
      const model = String(payload.model || '').trim();
      const apiKey = String(payload.apiKey || '').trim();
      let entry = payload.id ? list.find(x => x.id === payload.id) : null;
      if (entry) {
        entry.name = name;
        entry.endpoint = endpoint;
        entry.model = model;
        entry.apiKey = apiKey;
      } else {
        entry = {
          id: 'api_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
          name,
          endpoint,
          model,
          apiKey,
          isDefault: false
        };
        list.push(entry);
      }
      if (entry.id === 'default') {
        settings.deepseekEndpoint = endpoint;
        settings.deepseekModel = model;
        settings.deepseekApiKey = apiKey;
      }
      if (activate) settings.activeAgentApiId = entry.id;
      saveSettings();
      return entry;
    },
    deleteAgentApi(id) {
      const list = ensureAgentApis();
      const idx = list.findIndex(x => x.id === id);
      if (idx === -1 || list[idx].isDefault || id === 'default') return false;
      list.splice(idx, 1);
      if (settings.activeAgentApiId === id) settings.activeAgentApiId = 'default';
      saveSettings();
      return true;
    },
    getAgentMemories() {
      return ensureAgentMemories();
    },
    saveAgentMemory(payload) {
      const list = ensureAgentMemories();
      const text = String((payload && payload.text) || '').trim().slice(0, 180);
      if (!text) return null;
      const category = normMemCat(payload && payload.category);
      const nowTs = Date.now();
      const normKey = s => String(s || '').replace(/[\s，。、；：！？,.!?;:'"“”‘’()（）\-—]/g, '').toLowerCase();
      let entry = payload && payload.id ? list.find(x => x.id === String(payload.id)) : null;
      if (!entry) {
        const nk = normKey(text);
        entry = list.find(x => normKey(x.text) === nk) || null;
      }
      if (entry) {
        entry.category = category;
        entry.text = text;
        entry.updatedAt = nowTs;
        saveSettings();
        return { entry, isUpdate: true };
      }
      entry = {
        id: 'mem_' + nowTs + '_' + Math.random().toString(36).slice(2, 5),
        category,
        text,
        createdAt: nowTs,
        updatedAt: nowTs
      };
      list.push(entry);
      if (list.length > MAX_AGENT_MEMORIES) list.splice(0, list.length - MAX_AGENT_MEMORIES);
      saveSettings();
      return { entry, isUpdate: false };
    },
    deleteAgentMemory(idOrText) {
      const list = ensureAgentMemories();
      const key = String(idOrText || '').trim();
      if (!key) return null;
      let idx = list.findIndex(x => x.id === key);
      if (idx === -1) idx = list.findIndex(x => x.text === key);
      if (idx === -1) idx = list.findIndex(x => x.text.includes(key));
      if (idx === -1) return null;
      const removed = list.splice(idx, 1)[0];
      saveSettings();
      return removed;
    },
    getAgentSkills(onlyEnabled = false) {
      const list = ensureAgentSkills();
      return onlyEnabled ? list.filter(x => x.enabled) : list;
    },
    getAgentSkill(idOrName) {
      const list = ensureAgentSkills();
      const q = String(idOrName || '').trim();
      if (!q) return null;
      const ql = q.toLowerCase();
      return list.find(x => x.id === q)
        || list.find(x => x.name === q || x.name.toLowerCase() === ql)
        || list.find(x => x.name.toLowerCase().includes(ql) || ql.includes(x.name.toLowerCase()))
        || null;
    },
    saveAgentSkill(payload) {
      const list = ensureAgentSkills();
      const name = String((payload && payload.name) || '').trim().slice(0, 40);
      const steps = String((payload && payload.steps) || '').trim().slice(0, 2000);
      if (!name || !steps) return null;
      const description = String((payload && payload.description) || '').trim().slice(0, 200) || `用户需要「${name}」时使用`;
      const nowTs = Date.now();
      let skill = payload && payload.id ? list.find(x => x.id === String(payload.id)) : null;
      if (!skill) {
        skill = list.find(x => x.name === name) || null;
      }
      if (skill) {
        skill.name = name;
        skill.description = description;
        skill.steps = steps;
        if (payload && typeof payload.enabled === 'boolean') skill.enabled = payload.enabled;
        if (skill.builtin) skill.customized = true;
        skill.updatedAt = nowTs;
        saveSettings();
        return { skill, isUpdate: true };
      }
      skill = {
        id: 'sk_' + nowTs + '_' + Math.random().toString(36).slice(2, 5),
        name,
        description,
        steps,
        enabled: payload && typeof payload.enabled === 'boolean' ? payload.enabled : true,
        builtin: false,
        customized: false,
        updatedAt: nowTs
      };
      list.push(skill);
      saveSettings();
      return { skill, isUpdate: false };
    },
    toggleAgentSkill(id, enabled) {
      const list = ensureAgentSkills();
      const skill = list.find(x => x.id === String(id));
      if (!skill) return null;
      skill.enabled = typeof enabled === 'boolean' ? enabled : !skill.enabled;
      skill.updatedAt = Date.now();
      saveSettings();
      return skill;
    },
    resetAgentSkill(id) {
      const def = BUILTIN_AGENT_SKILLS.find(x => x.id === String(id));
      if (!def) return null;
      const list = ensureAgentSkills();
      const skill = list.find(x => x.id === def.id);
      if (!skill) return null;
      skill.name = def.name;
      skill.description = def.description;
      skill.steps = def.steps;
      skill.enabled = true;
      skill.customized = false;
      skill.updatedAt = 0;
      saveSettings();
      return skill;
    },
    deleteAgentSkill(idOrName) {
      const list = ensureAgentSkills();
      const hit = api.getAgentSkill(idOrName);
      if (!hit) return null;
      if (hit.builtin) {
        hit.enabled = false;
        hit.updatedAt = Date.now();
        saveSettings();
        return { skill: hit, disabledBuiltin: true };
      }
      const idx = list.findIndex(x => x.id === hit.id);
      if (idx === -1) return null;
      list.splice(idx, 1);
      saveSettings();
      return { skill: hit, disabledBuiltin: false };
    },
    today: {
      label: `${nowDt.getFullYear()}年${nowDt.getMonth() + 1}月${nowDt.getDate()}日 ${WD_FULL[nowDt.getDay()]}`,
      short: `${nowDt.getMonth() + 1}月${nowDt.getDate()}日`,
      date: TODAY
    },
    sync: {
      hasFolder: false,
      folderName: settings.syncFolderName || '',
      weekMonday: CUR_WEEK_MONDAY,
      weekFile: CUR_WEEK_FILE,
      lastSavedAt: settings.lastAutoSaveAt || '',
      loadedFile: '',
      source: '',
      files: []
    },
    agencies: [],
    students: [],
    months: {},
    monthKeys: [],
    month: null,
    reports: {},
    report: null,
    week: null,
    backup: { last: settings.lastBackupAt, size: '68 KB', file: CUR_WEEK_FILE },
    settlementLabel,
    computeReceivableDate,
    getMonday
  };

  function isPrepaidLessonForStudent(dateStr, stu, earliestRechargeMap) {
    if (!stu || stu.settlement_type !== 'prepaid') return false;
    const since = String(stu.prepaid_since || '').slice(0, 10);
    if (!since) return true;
    const earliestRc = earliestRechargeMap ? earliestRechargeMap.get(Number(stu.id)) : '';
    const cutoff = (earliestRc && earliestRc < since) ? earliestRc : since;
    return dateStr >= cutoff;
  }

  function calcLessonAmount(l, studentMap, agencyMap, earliestRechargeMap) {
    const stu = l.student_id ? studentMap.get(Number(l.student_id)) : null;
    const dateStr = String(l.starts_at || '').slice(0, 10);
    if (isPrepaidLessonForStudent(dateStr, stu, earliestRechargeMap)) {
      return 0;
    }
    if (l.fixed_amount !== null && l.fixed_amount !== undefined && l.fixed_amount !== '') {
      return roundInt(l.fixed_amount);
    }
    const ag = l.agency_id ? agencyMap.get(Number(l.agency_id)) : (stu && stu.agency_id ? agencyMap.get(Number(stu.agency_id)) : null);
    const billAmt = stu ? (stu.billing_amount || stu.hourly_rate || 150) : (ag ? (ag.default_billing_amount || ag.default_hourly_rate || 150) : (l.hourly_rate || 150));
    const billMin = stu ? (stu.billing_minutes || 60) : (ag ? (ag.default_billing_minutes || 60) : 60);
    return roundInt((Number(l.duration_minutes || 60) / Math.max(1, billMin)) * billAmt);
  }

  function rebuild() {
    api.mode = currentMode;
    if (!Array.isArray(rawState.recharges)) rawState.recharges = [];
    const agencyMap = new Map();
    rawState.agencies.forEach(a => {
      agencyMap.set(Number(a.id), a);
    });
    const studentMap = new Map();
    rawState.students.forEach(s => {
      studentMap.set(Number(s.id), s);
    });
    const earliestRechargeMap = new Map();
    rawState.recharges.forEach(rc => {
      const sid = Number(rc.student_id);
      const ds = String(rc.date || '').slice(0, 10);
      if (sid && ds) {
        const cur = earliestRechargeMap.get(sid);
        if (!cur || ds < cur) earliestRechargeMap.set(sid, ds);
      }
    });

    function shiftYM(ym, delta) {
      const [yy, mm] = ym.split('-').map(Number);
      const dt = new Date(yy, mm - 1 + delta, 1);
      return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`;
    }
    const monthSet = new Set(currentMode === 'real'
      ? ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', CUR_MONTH, shiftYM(CUR_MONTH, 1), shiftYM(CUR_MONTH, 2)]
      : ['2026-10', '2026-11', '2026-12', CUR_MONTH, shiftYM(CUR_MONTH, 1), shiftYM(CUR_MONTH, 2)]);
    rawState.lessons.forEach(l => {
      if (l.starts_at && l.starts_at.length >= 7) monthSet.add(l.starts_at.slice(0, 7));
      if (l.receivable_date && l.receivable_date.length >= 7) monthSet.add(l.receivable_date.slice(0, 7));
    });
    rawState.recharges.forEach(rc => {
      if (rc.date && rc.date.length >= 7) monthSet.add(rc.date.slice(0, 7));
    });
    const monthKeys = [...monthSet].filter(k => /^\d{4}-\d{2}$/.test(k)).sort();

    const months = {};
    monthKeys.forEach(key => {
      const [y, m] = key.split('-').map(Number);
      const mi = m - 1;
      const totalDays = new Date(y, mi + 1, 0).getDate();
      const days = [];
      for (let d = 1; d <= totalDays; d++) {
        const date = `${y}-${pad(m)}-${pad(d)}`;
        const wd = new Date(y, mi, d).getDay();
        days.push({
          d, date, wd,
          label: `${m}月${d}日 ${WD[wd]}`,
          lessons: [],
          recharges: [],
          paySettlements: [],
          hours: 0,
          rechargeAmount: 0,
          receivable: 0,
          received: 0,
          unreceived: 0,
          paydayTotal: 0,
          paydayPaid: 0,
          paid: true,
          due: date <= TODAY,
          isToday: date === TODAY
        });
      }
      months[key] = {
        key,
        label: `${y} 年 ${m} 月`,
        short: `${m} 月`,
        year: y,
        monthIndex: mi,
        days,
        totals() {
          return {
            lessons: days.reduce((a, x) => a + x.lessons.length, 0),
            hours: +days.reduce((a, x) => a + x.hours, 0).toFixed(1),
            receivable: days.reduce((a, x) => a + x.receivable, 0),
            received: days.reduce((a, x) => a + x.received, 0),
            unreceived: days.reduce((a, x) => a + x.unreceived, 0),
            paydayTotal: days.reduce((a, x) => a + x.paydayTotal, 0)
          };
        }
      };
    });

    const prepaidLessonsByStuId = new Map();

    rawState.lessons.forEach(l => {
      if (l.status === 'student_cancelled' || l.status === 'teacher_cancelled') return;
      const date = (l.starts_at || '').slice(0, 10);
      const t = (l.starts_at || '').slice(11, 16) || '15:00';
      const mKey = date.slice(0, 7);
      const mObj = months[mKey];
      if (!mObj) return;
      const dayIdx = Number(date.slice(8, 10)) - 1;
      const dayObj = mObj.days[dayIdx];
      if (!dayObj) return;

      const stu = l.student_id ? studentMap.get(Number(l.student_id)) : null;
      const ag = l.agency_id ? agencyMap.get(Number(l.agency_id)) : (stu && stu.agency_id ? agencyMap.get(Number(stu.agency_id)) : null);
      const stuName = stu ? stu.name : (l.temp_student_name || '临时学生');
      const subj = l.subject_name || (stu && stu.subject_name) || '课程辅导';
      const agName = ag ? ag.name : (stu && stu.source_type === 'referral' ? '熟人介绍' : '自己开发');
      const isPrepaid = isPrepaidLessonForStudent(date, stu, earliestRechargeMap);
      const durMin = Number(l.duration_minutes || 60);
      const hours = round2(durMin / 60);
      const amount = calcLessonAmount(l, studentMap, agencyMap, earliestRechargeMap);
      const recDate = isPrepaid ? date : (l.receivable_date || computeReceivableDate(date, ag || stu));
      const isDone = l.status === 'completed' || (currentMode === 'real' && date < TODAY && l.status === 'scheduled');
      const isPaid = isPrepaid ? true : (l.paid_status === 'paid');

      const lessonView = {
        id: Number(l.id),
        raw: l,
        student_id: l.student_id,
        agency_id: l.agency_id || (stu ? stu.agency_id : null),
        date,
        t,
        dur: durMin,
        hours,
        name: stuName,
        subject: subj,
        mode: l.teaching_mode === 'offline' ? '线下' : '线上',
        amount,
        isPrepaid,
        fixed_amount: l.fixed_amount,
        agency: agName,
        receivable_date: recDate,
        done: isDone,
        paid: isPaid,
        note: l.note || ''
      };
      dayObj.lessons.push(lessonView);

      if (isPrepaid && stu) {
        const sid = Number(stu.id);
        if (!prepaidLessonsByStuId.has(sid)) prepaidLessonsByStuId.set(sid, []);
        prepaidLessonsByStuId.get(sid).push(lessonView);
      }

      if (!isPrepaid) {
        const payMKey = recDate.slice(0, 7);
        const payDayIdx = Number(recDate.slice(8, 10)) - 1;
        if (months[payMKey] && months[payMKey].days[payDayIdx]) {
          months[payMKey].days[payDayIdx].paySettlements.push(lessonView);
        }
      }
    });

    rawState.recharges.forEach(rc => {
      const date = String(rc.date || TODAY).slice(0, 10);
      const mObj = months[date.slice(0, 7)];
      if (!mObj) return;
      const dayObj = mObj.days[Number(date.slice(8, 10)) - 1];
      if (!dayObj) return;
      const stu = rc.student_id ? studentMap.get(Number(rc.student_id)) : null;
      const ag = stu && stu.agency_id ? agencyMap.get(Number(stu.agency_id)) : null;
      const stuName = stu ? stu.name : (rc.student_name || '预付学生');
      const agName = ag ? ag.name : (stu && stu.source_type === 'referral' ? '熟人介绍' : '自己开发');
      dayObj.recharges.push({
        id: Number(rc.id),
        student_id: Number(rc.student_id),
        name: stuName,
        subject: (stu && stu.subject_name) || '预付课时',
        agency: agName,
        date,
        amount: roundInt(rc.amount || 0),
        hours: round2(rc.hours || 0)
      });
    });

    monthKeys.forEach(k => {
      const m = months[k];
      m.days.forEach(day => {
        day.lessons.sort((a, b) => a.t.localeCompare(b.t));
        day.hours = +(day.lessons.reduce((a, l) => a + l.dur, 0) / 60).toFixed(2);
        const rcAmt = day.recharges.reduce((a, r) => a + r.amount, 0);
        day.rechargeAmount = rcAmt;
        const totalAmt = day.lessons.reduce((a, l) => a + l.amount, 0) + rcAmt;
        const paidAmt = day.lessons.filter(l => l.paid).reduce((a, l) => a + l.amount, 0) + rcAmt;
        const earnedAmt = day.lessons.filter(l => day.due || l.done || l.paid).reduce((a, l) => a + l.amount, 0) + rcAmt;
        day.lessonValue = totalAmt;
        day.receivable = earnedAmt;
        day.received = paidAmt;
        day.unreceived = Math.max(0, earnedAmt - paidAmt);
        day.paid = earnedAmt > 0 && day.unreceived === 0;

        day.paydayTotal = day.paySettlements.reduce((a, l) => a + l.amount, 0);
        day.paydayPaid = day.paySettlements.filter(l => l.paid).reduce((a, l) => a + l.amount, 0);
      });
    });

    const curMonthObj = months[CUR_MONTH] || months['2026-11'] || months[monthKeys[monthKeys.length - 1]];
    const stuMonthValue = new Map();
    const stuMonthMinutes = new Map();
    const stuTotalLessons = new Map();
    const stuNextHit = new Map();
    const stuLastHit = new Map();

    monthKeys.forEach(k => {
      months[k].days.forEach(day => {
        day.recharges.forEach(rc => {
          if (k === CUR_MONTH) {
            stuMonthValue.set(rc.name, (stuMonthValue.get(rc.name) || 0) + rc.amount);
          }
        });
        day.lessons.forEach(l => {
          stuTotalLessons.set(l.name, (stuTotalLessons.get(l.name) || 0) + 1);
          if (k === CUR_MONTH) {
            stuMonthValue.set(l.name, (stuMonthValue.get(l.name) || 0) + l.amount);
            stuMonthMinutes.set(l.name, (stuMonthMinutes.get(l.name) || 0) + l.dur);
          }
          if (day.date >= TODAY) {
            const cur = stuNextHit.get(l.name);
            if (!cur || `${day.date} ${l.t}` < `${cur.date} ${cur.t}`) {
              stuNextHit.set(l.name, { date: day.date, t: l.t, subject: l.subject, dur: l.dur });
            }
          } else {
            const cur = stuLastHit.get(l.name);
            if (!cur || `${day.date} ${l.t}` > `${cur.date} ${cur.t}`) {
              stuLastHit.set(l.name, { date: day.date, t: l.t, subject: l.subject, dur: l.dur });
            }
          }
        });
      });
    });

    const tomorrowStr = addDays(TODAY, 1);
    const dayAfterStr = addDays(TODAY, 2);
    function formatNextLabel(name) {
      const hit = stuNextHit.get(name);
      if (hit) {
        if (hit.date === TODAY) return `今天 ${hit.t}`;
        if (hit.date === tomorrowStr) return `明天 ${hit.t}`;
        if (hit.date === dayAfterStr) return `后天 ${hit.t}`;
        return `${Number(hit.date.slice(5, 7))}月${Number(hit.date.slice(8))}日 ${hit.t}`;
      }
      const last = stuLastHit.get(name);
      if (last) {
        return `上次 ${Number(last.date.slice(5, 7))}/${Number(last.date.slice(8))}`;
      }
      return '';
    }

    const statusOrder = { active: 0, inactive: 1 };
    api.students = rawState.students.map(s => {
      s.status = s.status === 'active' ? 'active' : 'inactive';
      const sid = Number(s.id);
      const isPrepaid = s.settlement_type === 'prepaid';
      const ag = s.agency_id ? agencyMap.get(Number(s.agency_id)) : null;
      const rate = isPrepaid ? 0 : Number(s.billing_amount || s.hourly_rate || (ag ? ag.default_billing_amount : 150) || 150);
      const minutes = Number(s.billing_minutes || (ag ? ag.default_billing_minutes : 60) || 60);
      const ruleSrc = isPrepaid ? s : (ag || s);
      const settle = settlementLabel(ruleSrc.settlement_type, ruleSrc.settlement_weekday, ruleSrc.settlement_day, ruleSrc.settlement_offset);
      const sourceLabel = ag ? ag.name : ({ self: '自己开发', agency: '机构', referral: '熟人介绍', other: '其他' }[s.source_type] || '自己开发');

      const stuRecharges = rawState.recharges
        .filter(r => Number(r.student_id) === sid)
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || Number(b.id) - Number(a.id));
      const rcHours = stuRecharges.reduce((sum, r) => sum + Number(r.hours || 0), 0);
      const adjHours = Number(s.prepaid_adjust_hours || 0);
      const prepaidTotalHours = round2(rcHours + adjHours);
      const prepaidTotalAmount = roundInt(stuRecharges.reduce((sum, r) => sum + Number(r.amount || 0), 0));
      const pLessons = (prepaidLessonsByStuId.get(sid) || [])
        .slice()
        .sort((a, b) => `${a.date} ${a.t}`.localeCompare(`${b.date} ${b.t}`) || a.id - b.id);
      const prepaidTaughtHours = round2(pLessons.filter(l => l.done || l.date <= TODAY).reduce((sum, l) => sum + l.hours, 0));
      const prepaidPendingHours = round2(pLessons.filter(l => !l.done && l.date > TODAY).reduce((sum, l) => sum + l.hours, 0));
      const prepaidUsedHours = round2(prepaidTaughtHours + prepaidPendingHours);
      const prepaidRemainingHours = round2(prepaidTotalHours - prepaidUsedHours);

      return {
        ...s,
        id: sid,
        isPrepaid,
        status: s.status,
        subject: s.subject_name || '未填课程',
        agency: sourceLabel,
        agencyName: ag ? ag.name : '',
        rate,
        minutes,
        settle,
        source: sourceLabel,
        month: stuMonthValue.get(s.name) || 0,
        monthHours: +((stuMonthMinutes.get(s.name) || 0) / 60).toFixed(1),
        totalLessons: stuTotalLessons.get(s.name) || 0,
        next: formatNextLabel(s.name),
        hasUpcoming: stuNextHit.has(s.name),
        recharges: stuRecharges,
        prepaidLessons: pLessons,
        prepaidTotalHours,
        prepaidTotalAmount,
        prepaidTaughtHours,
        prepaidPendingHours,
        prepaidUsedHours,
        prepaidRemainingHours
      };
    }).sort((a, b) => {
      const sa = statusOrder[a.status] ?? 9;
      const sb = statusOrder[b.status] ?? 9;
      if (sa !== sb) return sa - sb;
      if (a.isPrepaid !== b.isPrepaid) return a.isPrepaid ? -1 : 1;
      if (b.month !== a.month) return b.month - a.month;
      return a.id - b.id;
    });

    api.agencies = rawState.agencies.map(a => {
      const aid = Number(a.id);
      const stuList = api.students.filter(s => Number(s.agency_id) === aid);
      const activeCount = stuList.filter(s => s.status === 'active').length;
      const inactiveCount = stuList.filter(s => s.status !== 'active').length;
      let monthRev = 0;
      if (curMonthObj) {
        curMonthObj.days.forEach(d => d.lessons.forEach(l => {
          if (Number(l.agency_id) === aid || l.agency === a.name) monthRev += l.amount;
        }));
      }
      return {
        ...a,
        id: aid,
        rate: Number(a.default_billing_amount || a.default_hourly_rate || 150),
        minutes: Number(a.default_billing_minutes || 60),
        settle: settlementLabel(a.settlement_type, a.settlement_weekday, a.settlement_day, a.settlement_offset),
        active_students: activeCount,
        inactive_students: inactiveCount,
        lead_students: inactiveCount,
        total_students: stuList.length,
        month_receivable: monthRev
      };
    });

    api.months = months;
    api.monthKeys = monthKeys;
    api.month = months[CUR_MONTH] || months['2026-11'] || months[monthKeys[monthKeys.length - 1]];
    api.week = api.buildWeek(getMonday(TODAY));

    const reports = {};
    monthKeys.forEach(k => { reports[k] = buildReport(k); });
    api.reports = reports;
    api.report = reports[CUR_MONTH] || reports['2026-11'] || reports[monthKeys[monthKeys.length - 1]];

    const jsonSize = Math.max(12, Math.round(JSON.stringify(rawState).length / 1024));
    api.backup = {
      last: settings.lastAutoSaveAt || settings.lastBackupAt || TODAY,
      size: `${jsonSize} KB`,
      file: CUR_WEEK_FILE
    };
  }

  api.buildWeek = function (mondayDateStr) {
    const mon = new Date(mondayDateStr + 'T00:00:00');
    const WEEK_DEF = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
    const days = [];
    const lessons = {};
    WEEK_DEF.forEach((key, i) => {
      const cur = new Date(mon);
      cur.setDate(mon.getDate() + i);
      const ds = `${cur.getFullYear()}-${pad(cur.getMonth() + 1)}-${pad(cur.getDate())}`;
      const mObj = api.months[ds.slice(0, 7)];
      const dayObj = mObj ? mObj.days.find(x => x.date === ds) : null;
      days.push({
        key,
        name: '一二三四五六日'[i],
        date: `${cur.getMonth() + 1}/${pad(cur.getDate())}`,
        dateFull: ds,
        label: dayObj ? dayObj.label : `${cur.getMonth() + 1}月${cur.getDate()}日 ${WD[cur.getDay()]}`,
        today: ds === TODAY,
        index: cur.getDate() - 1,
        dayObj
      });
      lessons[key] = dayObj ? dayObj.lessons : [];
    });
    const endCur = new Date(mon);
    endCur.setDate(mon.getDate() + 6);
    const endDs = `${endCur.getFullYear()}-${pad(endCur.getMonth() + 1)}-${pad(endCur.getDate())}`;
    return {
      start: mondayDateStr,
      end: endDs,
      rangeLabel: `${Number(mondayDateStr.slice(5, 7))}/${pad(Number(mondayDateStr.slice(8)))} – ${Number(endDs.slice(5, 7))}/${pad(Number(endDs.slice(8)))}`,
      days,
      lessons
    };
  };

  function addDays(dateStr, n) {
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  api.addDays = addDays;

  function buildReport(key) {
    const m = api.months[key];
    const idx = api.monthKeys.indexOf(key);
    const prev = idx > 0 ? api.months[api.monthKeys[idx - 1]] : null;
    const t = m.totals();
    const prevT = prev ? prev.totals() : null;
    const hasPrepaidInMonth = m.days.some(d => d.lessons.some(l => l.isPrepaid) || d.recharges.length > 0);
    const future = m.days[0].date > TODAY && t.receivable === 0 && !hasPrepaidInMonth;
    const todayIdx = m.days.findIndex(d => d.date === TODAY);
    const endIdx = future ? 13 : (todayIdx > -1 ? todayIdx : m.days.length - 1);
    const startIdx = Math.max(0, endIdx - 13);

    const trend = m.days.slice(startIdx, endIdx + 1).map(d => ({ d: d.d, date: d.date, amount: d.receivable }));
    const trendTotal = trend.reduce((a, x) => a + x.amount, 0);
    const trendAvg = Math.round(trendTotal / (trend.length || 1));

    const pct = (cur, base) => base ? Math.round((cur - base) / base * 1000) / 10 : null;

    const weekRanges = [[1, 7], [8, 14], [15, 21], [22, m.days.length]];
    const weeks = weekRanges.map(([a, b], i) => ({
      label: `第 ${i + 1} 周`, from: a, to: b,
      amount: m.days.slice(a - 1, b).reduce((s, d) => s + d.receivable, 0)
    }));
    const weekMax = Math.max(...weeks.map(w => w.amount), 1);

    function agencyMapOf(month) {
      const map = new Map();
      month.days.forEach(d => {
        d.recharges.forEach(rc => {
          if (rc.amount > 0) {
            map.set(rc.agency, (map.get(rc.agency) || 0) + rc.amount);
          }
        });
        d.lessons.forEach(l => {
          if ((d.due || l.done || l.paid) && l.amount > 0) {
            map.set(l.agency, (map.get(l.agency) || 0) + l.amount);
          }
        });
      });
      return map;
    }

    const am = agencyMapOf(m);
    const rankRaw = [...am.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
    const rankMax = rankRaw[0]?.amount || 1;
    const rankTotal = rankRaw.reduce((a, x) => a + x.amount, 0);
    const rank = rankRaw.map(x => ({
      ...x,
      pct: Math.round(x.amount / rankMax * 100),
      share: Math.round(x.amount / (rankTotal || 1) * 100)
    }));

    const byStudent = new Map();
    const monthPrepaidStuSet = new Set();
    m.days.forEach(d => {
      d.recharges.forEach(rc => {
        byStudent.set(rc.name, (byStudent.get(rc.name) || 0) + rc.amount);
        monthPrepaidStuSet.add(rc.name);
      });
      d.lessons.forEach(l => {
        if (l.isPrepaid) {
          monthPrepaidStuSet.add(l.name);
          if (!byStudent.has(l.name)) byStudent.set(l.name, 0);
        } else if (d.due || l.done || l.paid) {
          byStudent.set(l.name, (byStudent.get(l.name) || 0) + l.amount);
        }
      });
    });
    if (key === CUR_MONTH) {
      api.students.forEach(s => {
        if (s.isPrepaid && s.status === 'active' && !byStudent.has(s.name)) {
          byStudent.set(s.name, 0);
          monthPrepaidStuSet.add(s.name);
        }
      });
    }
    const topStudents = [...byStudent.entries()]
      .map(([name, amount]) => {
        const stuObj = api.students.find(s => s.name === name);
        return {
          name,
          amount,
          isPrepaid: Boolean(stuObj && stuObj.isPrepaid),
          remainingHours: stuObj ? stuObj.prepaidRemainingHours : 0,
          subject: stuObj?.subject || '课程'
        };
      })
      .filter(x => x.amount > 0 || x.isPrepaid || monthPrepaidStuSet.has(x.name))
      .sort((a, b) => {
        if (b.amount !== a.amount) return b.amount - a.amount;
        if (a.isPrepaid !== b.isPrepaid) return a.isPrepaid ? -1 : 1;
        return 0;
      })
      .map((x, i, arr) => ({
        ...x,
        pct: Math.round(x.amount / (arr[0]?.amount || 1) * 100)
      }));

    const cutoff = addDays(TODAY, -3);
    const overdueItems = [];
    m.days.forEach(day => {
      day.lessons.forEach(l => {
        if ((day.due || l.done) && !l.paid && day.date <= cutoff) {
          overdueItems.push({
            id: l.id,
            date: day.date,
            label: day.label,
            student: l.name,
            subject: l.subject,
            agency: l.agency,
            receivable_date: l.receivable_date,
            amount: l.amount,
            days: Math.max(1, Math.round((new Date(TODAY + 'T00:00:00') - new Date(day.date + 'T00:00:00')) / 86400000))
          });
        }
      });
    });
    overdueItems.sort((a, b) => a.date.localeCompare(b.date));
    const overdueTotal = overdueItems.reduce((a, x) => a + x.amount, 0);
    const pending = Math.max(0, t.unreceived - overdueTotal);

    const base = t.receivable || 1;
    const p1 = Math.round(t.received / base * 100);
    const p2 = Math.round(pending / base * 100);
    const p3 = Math.max(0, 100 - p1 - p2);
    const composition = [
      { key: 'paid', name: '已收', amount: t.received, tone: 'c1', pct: p1 },
      { key: 'pending', name: '待收', amount: pending, tone: 'c3', pct: p2 },
      { key: 'overdue', name: '待催收', amount: overdueTotal, tone: 'c4', pct: p3 }
    ];

    const prevAgency = prev ? agencyMapOf(prev) : new Map();
    const allAgNames = new Set([...rankRaw.map(x => x.name), ...prevAgency.keys()]);
    const compareAgencies = [...allAgNames].map(name => {
      const curVal = am.get(name) || 0;
      const prevVal = prevAgency.get(name) || 0;
      return { name, cur: curVal, prev: prevVal, diff: curVal - prevVal };
    }).filter(x => x.cur > 0 || x.prev > 0);

    const completedCount = m.days.reduce((a, d) => a + d.lessons.filter(l => d.due || l.done || l.paid).length, 0);
    const completedHours = +m.days.reduce((a, d) => a + d.lessons.filter(l => d.due || l.done || l.paid).reduce((s, l) => s + l.dur, 0) / 60, 0).toFixed(1);
    const prevHours = prev ? +prev.days.reduce((a, d) => a + d.lessons.filter(l => d.due || l.done || l.paid).reduce((s, l) => s + l.dur, 0) / 60, 0).toFixed(1) : null;

    return {
      key, label: m.label, short: m.short, future,
      totals: t,
      hero: {
        receivable: t.receivable,
        received: t.received,
        unreceived: t.unreceived,
        progress: t.receivable ? Math.round(t.received / t.receivable * 100) : 0,
        delta: pct(t.receivable, prevT?.receivable || 0),
        prevReceivable: prevT?.receivable ?? null
      },
      kpi: [
        { key: 'paid', k: '已收落袋', v: t.received, unit: '元', tone: 'ok', delta: pct(t.received, prevT?.received || 0) },
        { key: 'unpaid', k: '待收尾款', v: t.unreceived, unit: '元', tone: 'warn', delta: pct(t.unreceived, prevT?.unreceived || 0) },
        { key: 'hours', k: '已上课时', v: completedHours, unit: 'h', tone: 'plain', delta: pct(completedHours, prevHours || 0) },
        { key: 'avg', k: '单课均价', v: completedCount ? Math.round(t.receivable / completedCount) : 0, unit: '元', tone: 'brand', delta: null }
      ],
      completedCount, completedHours,
      trend, trendAvg, trendTotal,
      trendFrom: trend[0]?.d || 1, trendTo: trend[trend.length - 1]?.d || 1,
      weeks: weeks.map(w => ({ ...w, pct: Math.round(w.amount / weekMax * 100) })),
      rank, rankTotal,
      composition,
      topStudents,
      overdue: { total: overdueTotal, items: overdueItems, cutoff },
      compare: {
        cur: t.receivable,
        prev: prevT?.receivable ?? null,
        diff: prevT ? t.receivable - prevT.receivable : null,
        pct: pct(t.receivable, prevT?.receivable || 0),
        agencies: compareAgencies,
        prevLabel: prev ? prev.label : ''
      }
    };
  }

  api.switchMode = function (mode) {
    if (!['real', 'showcase'].includes(mode)) return;
    currentMode = mode;
    localStorage.setItem(MODE_KEY, mode);
    rawState = loadRawState(mode);
    rebuild();
  };

  api.resetCurrentMode = function () {
    localStorage.removeItem(STORAGE_PREFIX + currentMode);
    rawState = loadRawState(currentMode);
    rebuild();
  };

  api.saveStudent = function (payload) {
    const id = payload.id ? Number(payload.id) : (Math.max(0, ...rawState.students.map(s => Number(s.id))) + 1);
    const existing = rawState.students.find(s => Number(s.id) === id);
    const agId = payload.agency_id ? Number(payload.agency_id) : null;
    const stType = payload.settlement_type || 'per_lesson';
    const isPrepaid = stType === 'prepaid';
    const rate = isPrepaid ? 0 : Number(payload.billing_amount ?? payload.rate ?? (existing ? existing.billing_amount : 150) ?? 150);
    const minutes = isPrepaid ? 60 : Math.max(1, Number(payload.billing_minutes ?? payload.minutes ?? (existing ? existing.billing_minutes : 60) ?? 60));

    let prepaidSince = existing ? (existing.prepaid_since || '') : '';
    if (isPrepaid && existing && existing.settlement_type !== 'prepaid' && !prepaidSince) {
      prepaidSince = TODAY;
    }

    const record = {
      id,
      name: String(payload.name || '').trim(),
      school: String(payload.school || '').trim(),
      grade: String(payload.grade || '').trim(),
      major: String(payload.major || '').trim(),
      phone: String(payload.phone || '').trim(),
      source_type: agId ? 'agency' : (payload.source_type || 'self'),
      agency_id: agId,
      subject_name: String(payload.subject_name ?? payload.subject ?? '').trim(),
      status: payload.status === 'active' ? 'active' : (payload.status ? 'inactive' : 'active'),
      hourly_rate: isPrepaid ? 0 : round2(rate * 60 / minutes),
      billing_amount: rate,
      billing_minutes: minutes,
      settlement_type: stType,
      settlement_weekday: (!isPrepaid && payload.settlement_weekday !== '' && payload.settlement_weekday !== undefined && payload.settlement_weekday !== null) ? Number(payload.settlement_weekday) : null,
      settlement_day: (!isPrepaid && payload.settlement_day !== '' && payload.settlement_day !== undefined && payload.settlement_day !== null) ? Number(payload.settlement_day) : null,
      settlement_offset: payload.settlement_offset || 'current',
      prepaid_since: prepaidSince,
      prepaid_adjust_hours: existing ? Number(existing.prepaid_adjust_hours || 0) : 0,
      expected_start_date: payload.expected_start_date || '',
      next_followup_at: payload.next_followup_at || '',
      followup_state: payload.followup_state || '',
      note: String(payload.note || '').trim()
    };
    const idx = rawState.students.findIndex(s => Number(s.id) === id);
    if (idx > -1) rawState.students[idx] = Object.assign({}, rawState.students[idx], record);
    else rawState.students.unshift(record);
    saveRawState();
    rebuild();

    if (isPrepaid && payload.target_remaining_hours !== undefined && payload.target_remaining_hours !== null && String(payload.target_remaining_hours).trim() !== '') {
      api.setStudentRemainingHours(id, Number(payload.target_remaining_hours));
    }
    return record;
  };

  api.addPrepaidRecharge = function (studentId, amount, hours, dateStr = TODAY) {
    if (!Array.isArray(rawState.recharges)) rawState.recharges = [];
    const sid = Number(studentId);
    const stu = rawState.students.find(s => Number(s.id) === sid);
    if (!stu) return null;
    const nextId = Math.max(0, ...rawState.recharges.map(r => Number(r.id || 0))) + 1;
    const entry = {
      id: nextId,
      student_id: sid,
      student_name: stu.name,
      date: String(dateStr || TODAY).slice(0, 10),
      amount: roundInt(Number(amount || 0)),
      hours: round2(Number(hours || 0))
    };
    rawState.recharges.push(entry);
    saveRawState();
    rebuild();
    return entry;
  };

  api.deletePrepaidRecharge = function (rechargeId) {
    if (!Array.isArray(rawState.recharges)) return null;
    const rid = Number(rechargeId);
    const idx = rawState.recharges.findIndex(r => Number(r.id) === rid);
    if (idx === -1) return null;
    const removed = rawState.recharges.splice(idx, 1)[0];
    saveRawState();
    rebuild();
    return function undo() {
      rawState.recharges.push(removed);
      saveRawState();
      rebuild();
    };
  };

  api.setStudentRemainingHours = function (studentId, targetRemainingHours) {
    const sid = Number(studentId);
    const rawStu = rawState.students.find(s => Number(s.id) === sid);
    const viewStu = api.students.find(s => Number(s.id) === sid);
    if (!rawStu || !viewStu) return null;
    const target = round2(Number(targetRemainingHours || 0));
    const delta = round2(target - Number(viewStu.prepaidRemainingHours || 0));
    if (Math.abs(delta) < 0.001) return viewStu;
    rawStu.prepaid_adjust_hours = round2(Number(rawStu.prepaid_adjust_hours || 0) + delta);
    saveRawState();
    rebuild();
    return api.students.find(s => Number(s.id) === sid);
  };

  /* ---------- Agent 操作的快照式撤销：只回滚本次操作改动过的记录 ---------- */
  const UNDO_COLS = ['agencies', 'students', 'lessons', 'recharges'];
  function diffById(beforeArr, afterArr) {
    const out = [];
    const bMap = new Map((beforeArr || []).map(x => [String(x.id), x]));
    const aMap = new Map((afterArr || []).map(x => [String(x.id), x]));
    aMap.forEach((v, id) => {
      if (!bMap.has(id)) out.push({ id, type: 'added' });
      else if (JSON.stringify(bMap.get(id)) !== JSON.stringify(v)) out.push({ id, type: 'modified', prev: bMap.get(id) });
    });
    bMap.forEach((v, id) => {
      if (!aMap.has(id)) out.push({ id, type: 'removed', prev: v });
    });
    return out;
  }
  function applyDiffById(arr, changes) {
    changes.forEach(ch => {
      const idx = arr.findIndex(x => String(x.id) === ch.id);
      if (ch.type === 'added') {
        if (idx > -1) arr.splice(idx, 1);
      } else if (ch.type === 'modified') {
        const copy = JSON.parse(JSON.stringify(ch.prev));
        if (idx > -1) arr[idx] = copy; else arr.push(copy);
      } else if (idx === -1) {
        arr.push(JSON.parse(JSON.stringify(ch.prev)));
      }
    });
  }
  api.snapshotRaw = function () {
    const snap = {};
    UNDO_COLS.forEach(c => { snap[c] = JSON.parse(JSON.stringify(rawState[c] || [])); });
    snap.__memories = JSON.parse(JSON.stringify(ensureAgentMemories()));
    snap.__skills = JSON.parse(JSON.stringify(ensureAgentSkills()));
    return snap;
  };

  api.buildUndo = function (before) {
    if (!before) return null;
    const rawChanges = [];
    UNDO_COLS.forEach(c => {
      diffById(before[c], rawState[c]).forEach(ch => rawChanges.push(Object.assign({ c }, ch)));
    });
    const memChanges = before.__memories ? diffById(before.__memories, ensureAgentMemories()) : [];
    const skillChanges = before.__skills ? diffById(before.__skills, ensureAgentSkills()) : [];
    if (!rawChanges.length && !memChanges.length && !skillChanges.length) return null;
    return function undo() {
      if (rawChanges.length) {
        rawChanges.forEach(ch => {
          if (!Array.isArray(rawState[ch.c])) rawState[ch.c] = [];
          applyDiffById(rawState[ch.c], [ch]);
        });
        saveRawState();
        rebuild();
      }
      if (memChanges.length || skillChanges.length) {
        if (memChanges.length) {
          applyDiffById(ensureAgentMemories(), memChanges);
          ensureAgentMemories();
        }
        if (skillChanges.length) {
          applyDiffById(ensureAgentSkills(), skillChanges);
          ensureAgentSkills();
        }
        saveSettings();
      }
    };
  };

  api.updateStudentStatus = function (id, newStatus) {
    const normStatus = newStatus === 'active' ? 'active' : 'inactive';
    const numId = Number(id);
    const stu = rawState.students.find(s => Number(s.id) === numId);
    if (!stu) return null;
    const oldStatus = stu.status === 'active' ? 'active' : 'inactive';
    if (oldStatus === normStatus) return null;
    stu.status = normStatus;
    saveRawState();
    rebuild();
    return function undo() {
      stu.status = oldStatus;
      saveRawState();
      rebuild();
    };
  };

  api.updateStudentAgency = function (id, agencyName) {
    const numId = Number(id);
    const stu = rawState.students.find(s => Number(s.id) === numId);
    if (!stu) return null;
    const prevSnapshot = Object.assign({}, stu);
    if (agencyName === '自己开发') {
      stu.agency_id = null;
      stu.source_type = 'self';
    } else {
      const ag = rawState.agencies.find(a => a.name === agencyName);
      if (!ag) return null;
      stu.agency_id = Number(ag.id);
      stu.source_type = 'agency';
      stu.billing_amount = Number(ag.default_billing_amount || ag.default_hourly_rate || stu.billing_amount || 150);
      stu.billing_minutes = Number(ag.default_billing_minutes || stu.billing_minutes || 60);
      stu.hourly_rate = round2(stu.billing_amount * 60 / Math.max(1, stu.billing_minutes));
      stu.settlement_type = ag.settlement_type || stu.settlement_type;
      stu.settlement_weekday = ag.settlement_weekday;
      stu.settlement_day = ag.settlement_day;
      stu.settlement_offset = ag.settlement_offset || stu.settlement_offset;
    }
    saveRawState();
    rebuild();
    return function undo() {
      Object.assign(stu, prevSnapshot);
      saveRawState();
      rebuild();
    };
  };

  api.deleteStudent = function (id) {
    const numId = Number(id);
    const stuIdx = rawState.students.findIndex(s => Number(s.id) === numId);
    if (stuIdx === -1) return null;
    const removedStudent = rawState.students.splice(stuIdx, 1)[0];
    const removedLessons = rawState.lessons.filter(l => Number(l.student_id) === numId);
    const removedRecharges = (rawState.recharges || []).filter(r => Number(r.student_id) === numId);
    rawState.lessons = rawState.lessons.filter(l => Number(l.student_id) !== numId);
    rawState.recharges = (rawState.recharges || []).filter(r => Number(r.student_id) !== numId);
    saveRawState();
    rebuild();
    return function undo() {
      rawState.students.push(removedStudent);
      rawState.lessons.push(...removedLessons);
      rawState.recharges.push(...removedRecharges);
      saveRawState();
      rebuild();
    };
  };

  api.saveAgency = function (payload, applyToStudents = false) {
    const id = payload.id ? Number(payload.id) : (Math.max(0, ...rawState.agencies.map(a => Number(a.id))) + 1);
    const rate = Number(payload.default_billing_amount ?? payload.rate ?? 150);
    const minutes = Math.max(1, Number(payload.default_billing_minutes ?? payload.minutes ?? 60));
    const record = {
      id,
      name: String(payload.name || '').trim(),
      contact_name: String(payload.contact_name || '').trim(),
      contact_phone: String(payload.contact_phone || '').trim(),
      default_hourly_rate: round2(rate * 60 / minutes),
      default_billing_amount: rate,
      default_billing_minutes: minutes,
      settlement_type: payload.settlement_type || 'monthly',
      settlement_weekday: payload.settlement_weekday !== '' && payload.settlement_weekday !== undefined && payload.settlement_weekday !== null ? Number(payload.settlement_weekday) : null,
      settlement_day: payload.settlement_day !== '' && payload.settlement_day !== undefined && payload.settlement_day !== null ? Number(payload.settlement_day) : 15,
      settlement_offset: payload.settlement_offset || 'next',
      commission_note: String(payload.commission_note || '').trim(),
      status: payload.status || 'active',
      note: String(payload.note || '').trim()
    };
    const idx = rawState.agencies.findIndex(a => Number(a.id) === id);
    if (idx > -1) rawState.agencies[idx] = Object.assign({}, rawState.agencies[idx], record);
    else rawState.agencies.push(record);

    let syncedCount = 0;
    if (applyToStudents) {
      rawState.students.forEach(s => {
        if (Number(s.agency_id) === id) {
          s.billing_amount = rate;
          s.billing_minutes = minutes;
          s.hourly_rate = round2(rate * 60 / minutes);
          s.settlement_type = record.settlement_type;
          s.settlement_weekday = record.settlement_weekday;
          s.settlement_day = record.settlement_day;
          s.settlement_offset = record.settlement_offset;
          syncedCount++;
        }
      });
    }
    saveRawState();
    rebuild();
    return { record, syncedCount };
  };

  api.saveLesson = function (payload) {
    const id = payload.id ? Number(payload.id) : (Math.max(0, ...rawState.lessons.map(l => Number(l.id))) + 1);
    const date = String(payload.date || TODAY).slice(0, 10);
    const t = String(payload.t || '15:00').slice(0, 5);
    const dur = Math.max(15, Number(payload.dur || payload.duration_minutes || 90));
    const fixedAmt = (payload.fixed_amount !== '' && payload.fixed_amount !== null && payload.fixed_amount !== undefined)
      ? Number(payload.fixed_amount) : null;

    let stu = null;
    if (payload.student_id) {
      stu = rawState.students.find(s => Number(s.id) === Number(payload.student_id));
    } else if (payload.name) {
      stu = rawState.students.find(s => s.status === 'active' && s.name.trim() === String(payload.name).trim());
    }
    const agId = payload.agency_id ? Number(payload.agency_id) : (stu && stu.agency_id ? Number(stu.agency_id) : null);
    const ag = agId ? rawState.agencies.find(a => Number(a.id) === agId) : null;
    const recDate = payload.receivable_date || computeReceivableDate(date, ag || stu || { settlement_type: 'per_lesson' });

    const existing = rawState.lessons.find(l => Number(l.id) === id);
    const record = {
      id,
      student_id: stu ? Number(stu.id) : null,
      temp_student_name: stu ? '' : String(payload.name || '临时学生').trim(),
      agency_id: agId,
      subject_name: String(payload.subject || (stu ? stu.subject_name : '') || '课程辅导').trim(),
      starts_at: `${date} ${t}`,
      duration_minutes: dur,
      hourly_rate: stu ? Number(stu.hourly_rate || stu.billing_amount || 150) : 150,
      fixed_amount: fixedAmt,
      receivable_date: recDate,
      status: payload.done !== undefined ? (payload.done ? 'completed' : 'scheduled') : (existing ? existing.status : 'scheduled'),
      paid_status: payload.paid !== undefined ? (payload.paid ? 'paid' : 'unpaid') : (existing ? existing.paid_status : 'unpaid'),
      paid_at: payload.paid ? TODAY : (existing ? existing.paid_at : ''),
      teaching_mode: (payload.mode === '线下' || payload.teaching_mode === 'offline') ? 'offline' : 'online',
      note: String(payload.note ?? (existing ? existing.note : '') ?? '').trim()
    };

    const idx = rawState.lessons.findIndex(l => Number(l.id) === id);
    if (idx > -1) rawState.lessons[idx] = record;
    else rawState.lessons.push(record);
    saveRawState();
    rebuild();
    return record;
  };

  api.deleteLesson = function (id) {
    const numId = Number(id);
    const idx = rawState.lessons.findIndex(l => Number(l.id) === numId);
    if (idx === -1) return null;
    const removed = rawState.lessons.splice(idx, 1)[0];
    saveRawState();
    rebuild();
    return function undo() {
      rawState.lessons.push(removed);
      saveRawState();
      rebuild();
    };
  };

  api.moveLessonDate = function (id, toDateStr) {
    const numId = Number(id);
    const raw = rawState.lessons.find(l => Number(l.id) === numId);
    if (!raw) return null;
    const oldStartsAt = raw.starts_at;
    const oldRecDate = raw.receivable_date;
    const timePart = (raw.starts_at || '').slice(11, 16) || '15:00';
    const stu = raw.student_id ? rawState.students.find(s => Number(s.id) === Number(raw.student_id)) : null;
    const ag = raw.agency_id ? rawState.agencies.find(a => Number(a.id) === Number(raw.agency_id)) : (stu && stu.agency_id ? rawState.agencies.find(a => Number(a.id) === Number(stu.agency_id)) : null);
    raw.starts_at = `${toDateStr} ${timePart}`;
    raw.receivable_date = computeReceivableDate(toDateStr, ag || stu);
    saveRawState();
    rebuild();
    return function undo() {
      raw.starts_at = oldStartsAt;
      raw.receivable_date = oldRecDate;
      saveRawState();
      rebuild();
    };
  };

  api.toggleLessonDone = function (id) {
    const raw = rawState.lessons.find(l => Number(l.id) === Number(id));
    if (!raw) return null;
    const wasDone = raw.status === 'completed';
    raw.status = wasDone ? 'scheduled' : 'completed';
    saveRawState();
    rebuild();
    return raw.status === 'completed';
  };

  api.toggleLessonPaid = function (id) {
    const raw = rawState.lessons.find(l => Number(l.id) === Number(id));
    if (!raw) return null;
    const wasPaid = raw.paid_status === 'paid';
    raw.paid_status = wasPaid ? 'unpaid' : 'paid';
    raw.paid_at = raw.paid_status === 'paid' ? TODAY : '';
    saveRawState();
    rebuild();
    return raw.paid_status === 'paid';
  };

  api.toggleDayPaid = function (dateStr, targetPaid) {
    let count = 0;
    rawState.lessons.forEach(l => {
      const lDate = (l.starts_at || '').slice(0, 10);
      const rDate = l.receivable_date || lDate;
      if (rDate === dateStr || lDate === dateStr) {
        l.paid_status = targetPaid ? 'paid' : 'unpaid';
        l.paid_at = targetPaid ? dateStr : '';
        count++;
      }
    });
    saveRawState();
    rebuild();
    return count;
  };

  api.parseQuickSchedule = function (text, baseDateStr) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    let dateStr = baseDateStr || TODAY;
    const baseDt = new Date(TODAY + 'T00:00:00');

    if (raw.includes('大后天')) {
      dateStr = addDays(TODAY, 3);
    } else if (raw.includes('后天')) {
      dateStr = addDays(TODAY, 2);
    } else if (raw.includes('明天') || raw.includes('明日')) {
      dateStr = addDays(TODAY, 1);
    } else if (raw.includes('今天') || raw.includes('今日')) {
      dateStr = TODAY;
    } else {
      const mdMatch = raw.match(/(\d{1,2})\s*[月\/.-]\s*(\d{1,2})\s*[日号]?/);
      if (mdMatch) {
        dateStr = `2026-${pad(Number(mdMatch[1]))}-${pad(Number(mdMatch[2]))}`;
      } else {
        const wkMatch = raw.match(/(下周|本周|这周|周|星期)([一二三四五六日天])/);
        if (wkMatch) {
          const isNext = wkMatch[1] === '下周';
          const mapW = { '日': 0, '天': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6 };
          const targetW = mapW[wkMatch[2]];
          const curW = baseDt.getDay();
          let diff = (targetW - curW + 7) % 7;
          if (isNext) diff += 7;
          dateStr = addDays(TODAY, diff);
        }
      }
    }

    let hour = 15, minute = 0;
    const isPM = /下午|晚上|傍晚|夜里/.test(raw);
    const isAM = /上午|早上|早晨/.test(raw);
    const cnNum = { '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10, '十一': 11, '十二': 12 };
    const colonTime = raw.match(/(\d{1,2})\s*[:：点时]\s*(\d{1,2})?(半|一刻|三刻)?/);
    const cnTime = raw.match(/([一二两三四五六七八九十]{1,2})\s*[点时]\s*(半|一刻|三刻|(\d{1,2})分?)?/);
    if (colonTime) {
      hour = Number(colonTime[1]);
      if (colonTime[3] === '半') minute = 30;
      else if (colonTime[3] === '一刻') minute = 15;
      else if (colonTime[3] === '三刻') minute = 45;
      else if (colonTime[2]) minute = Number(colonTime[2]);
      if (isPM && hour < 12) hour += 12;
      if (isAM && hour === 12) hour = 0;
    } else if (cnTime && cnNum[cnTime[1]]) {
      hour = cnNum[cnTime[1]];
      if (cnTime[2] === '半') minute = 30;
      else if (cnTime[2] === '一刻') minute = 15;
      else if (cnTime[2] === '三刻') minute = 45;
      else if (cnTime[3]) minute = Number(cnTime[3]);
      if (isPM && hour < 12) hour += 12;
    }
    const t = `${pad(Math.min(23, Math.max(0, hour)))}:${pad(Math.min(59, Math.max(0, minute)))}`;

    let dur = 90;
    const minMatch = raw.match(/(\d{2,3})\s*(分钟|min)/i);
    const hrMatch = raw.match(/(\d+(?:\.\d+)?)\s*(个?小时|h)/i);
    if (minMatch) dur = Number(minMatch[1]);
    else if (hrMatch) dur = Math.round(Number(hrMatch[1]) * 60);
    else if (raw.includes('一个半小时') || raw.includes('1个半小时')) dur = 90;
    else if (raw.includes('两小时') || raw.includes('两个小时')) dur = 120;
    else if (raw.includes('一小时') || raw.includes('1小时')) dur = 60;

    const activeStudents = api.students.filter(s => s.status === 'active');
    let matchedStudent = null;
    for (const s of activeStudents) {
      if (s.name && raw.toLowerCase().includes(s.name.toLowerCase())) {
        matchedStudent = s;
        break;
      }
    }
    if (!matchedStudent) {
      // 同音匹配已交由拼音引擎处理
      for (const s of activeStudents) {
        if (s.name.length >= 2 && raw.includes(s.name.slice(-2))) {
          matchedStudent = s;
          break;
        }
      }
    }

    const SUBJECTS = ['计算机组成原理', '数据结构与算法', '数据结构', '计算机网络', '操作系统', '人工智能', '离散数学', '数字逻辑', 'C语言', 'C++', 'Python', 'Java', '数据库', 'Web前端', '算法', 'Linux', '毕设辅导', '作业辅导', '408', 'CSP', 'Unity'];
    let subject = '';
    for (const sub of SUBJECTS) {
      if (raw.toLowerCase().includes(sub.toLowerCase())) {
        subject = sub;
        break;
      }
    }
    if (!subject && raw.includes('计组')) subject = '计算机组成原理';
    if (!subject && raw.includes('计网')) subject = '计算机网络';
    if (!subject && matchedStudent) subject = matchedStudent.subject;

    let fixedAmount = null;
    const priceMatch = raw.match(/(\d+(?:\.\d+)?)\s*(元|块钱|块)/);
    if (priceMatch && !matchedStudent) {
      fixedAmount = Number(priceMatch[1]);
    }

    let tempName = '';
    if (!matchedStudent) {
      const giveMatch = raw.match(/(?:给|帮|教|辅导)([\u4e00-\u9fa5A-Za-z0-9]{1,6}?)(?:上|讲|辅导|做|排)/);
      if (giveMatch) tempName = giveMatch[1];
    }

    return {
      student_id: matchedStudent ? matchedStudent.id : null,
      name: matchedStudent ? matchedStudent.name : (tempName || (api.students[0] ? api.students[0].name : '临时学生')),
      subject: subject || '课程辅导',
      date: dateStr,
      t,
      dur,
      mode: raw.includes('线下') ? '线下' : '线上',
      fixed_amount: fixedAmount,
      matched: !!matchedStudent
    };
  };

  api.buildExportPayload = function () {
    return {
      app: 'teach-android-local',
      version: '2.5.0',
      exported_at: new Date().toISOString(),
      mode: currentMode,
      settings,
      data: rawState
    };
  };

  api.buildCSV = function () {
    const rows = [['课程ID', '日期', '时间', '学生姓名', '课程科目', '机构/来源', '时长(分钟)', '课酬金额(元)', '结算收款日', '完课状态', '收款状态', '授课方式', '备注']];
    api.monthKeys.forEach(k => {
      api.months[k].days.forEach(d => {
        d.lessons.forEach(l => {
          rows.push([
            l.id, l.date, l.t, l.name, l.subject, l.agency, l.dur, l.amount,
            l.receivable_date, l.done ? '已上' : '待上', l.paid ? '已收' : '未收', l.mode, l.note || ''
          ]);
        });
      });
    });
    return '\uFEFF' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  };

  api.importPayload = function (payload, strategy = 'merge') {
    const incoming = payload && payload.data ? payload.data : payload;
    if (!incoming || (!Array.isArray(incoming.students) && !Array.isArray(incoming.lessons))) {
      throw new Error('备份文件格式不正确，缺少 students 或 lessons 字段');
    }
    if (strategy === 'replace') {
      rawState = {
        agencies: Array.isArray(incoming.agencies) ? incoming.agencies : rawState.agencies,
        students: Array.isArray(incoming.students) ? incoming.students : [],
        lessons: Array.isArray(incoming.lessons) ? incoming.lessons : [],
        recharges: Array.isArray(incoming.recharges) ? incoming.recharges : []
      };
    } else {
      if (!Array.isArray(rawState.recharges)) rawState.recharges = [];
      if (Array.isArray(incoming.agencies)) {
        incoming.agencies.forEach(a => {
          const i = rawState.agencies.findIndex(x => Number(x.id) === Number(a.id) || x.name === a.name);
          if (i > -1) rawState.agencies[i] = Object.assign({}, rawState.agencies[i], a);
          else rawState.agencies.push(a);
        });
      }
      if (Array.isArray(incoming.students)) {
        incoming.students.forEach(s => {
          const i = rawState.students.findIndex(x => Number(x.id) === Number(s.id) || x.name === s.name);
          if (i > -1) rawState.students[i] = Object.assign({}, rawState.students[i], s);
          else rawState.students.push(s);
        });
      }
      if (Array.isArray(incoming.lessons)) {
        incoming.lessons.forEach(l => {
          const i = rawState.lessons.findIndex(x => Number(x.id) === Number(l.id) || (x.starts_at === l.starts_at && Number(x.student_id) === Number(l.student_id)));
          if (i > -1) rawState.lessons[i] = Object.assign({}, rawState.lessons[i], l);
          else rawState.lessons.push(l);
        });
      }
      if (Array.isArray(incoming.recharges)) {
        incoming.recharges.forEach(rc => {
          const i = rawState.recharges.findIndex(x => Number(x.id) === Number(rc.id));
          if (i > -1) rawState.recharges[i] = Object.assign({}, rawState.recharges[i], rc);
          else rawState.recharges.push(rc);
        });
      }
    }
    if (payload && payload.settings && typeof payload.settings === 'object') {
      if (Array.isArray(payload.settings.agentMemories)) {
        if (strategy === 'replace') {
          settings.agentMemories = payload.settings.agentMemories;
        } else {
          const cur = ensureAgentMemories();
          payload.settings.agentMemories.forEach(m => {
            if (!m || !m.text) return;
            const i = cur.findIndex(x => x.id === m.id || x.text === m.text);
            if (i > -1) cur[i] = Object.assign({}, cur[i], m);
            else cur.push(m);
          });
        }
        ensureAgentMemories();
      }
      if (Array.isArray(payload.settings.agentSkills)) {
        if (strategy === 'replace') {
          settings.agentSkills = payload.settings.agentSkills;
        } else {
          const cur = ensureAgentSkills();
          payload.settings.agentSkills.forEach(sk => {
            if (!sk || !sk.id) return;
            const i = cur.findIndex(x => x.id === sk.id);
            if (i > -1) cur[i] = Object.assign({}, cur[i], sk);
            else cur.push(sk);
          });
        }
        ensureAgentSkills();
      }
    }
    settings.lastBackupAt = new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 16);
    saveSettings(true);
    saveRawState();
    rebuild();
    return {
      agencies: rawState.agencies.length,
      students: rawState.students.length,
      lessons: rawState.lessons.length
    };
  };

  api.autoSaveToFolder = function () {
    if (!rawState) return false;
    const nowStr = new Date().toLocaleString('zh-CN', { hour12: false }).slice(0, 19);
    settings.lastAutoSaveAt = nowStr;
    settings.lastBackupAt = nowStr.slice(0, 16);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    api.sync.lastSavedAt = nowStr;
    if (api.backup) api.backup.last = nowStr;

    const payload = api.buildExportPayload();
    payload.week_monday = CUR_WEEK_MONDAY;
    payload.week_file = CUR_WEEK_FILE;
    const jsonText = JSON.stringify(payload, null, 2);

    if (window.AndroidTeach && typeof window.AndroidTeach.autoSaveWeekJson === 'function') {
      if (api.sync.hasFolder) {
        window.AndroidTeach.autoSaveWeekJson(api.sync.weekFile, jsonText);
        return true;
      }
      return false;
    }

    if (api.sync.hasFolder) {
      try {
        localStorage.setItem('teach_week_file_' + api.sync.weekFile, jsonText);
        if (!api.sync.files.includes(api.sync.weekFile)) {
          api.sync.files.unshift(api.sync.weekFile);
        }
      } catch (e) {}
      return true;
    }
    return false;
  };

  api.initFolderSync = function () {
    if (window.AndroidTeach && typeof window.AndroidTeach.checkAndLoadWeek === 'function') {
      try {
        const rawRes = window.AndroidTeach.checkAndLoadWeek(api.sync.weekFile);
        const res = JSON.parse(rawRes || '{}');
        if (!res.ok || !res.hasFolder) {
          api.sync.hasFolder = false;
          return api.sync;
        }
        api.sync.hasFolder = true;
        api.sync.folderName = res.folderName || '已授权目录';
        api.sync.files = Array.isArray(res.files) ? res.files : [];
        api.sync.source = res.source || '';
        api.sync.loadedFile = res.loadedFile || '';
        settings.syncFolderName = api.sync.folderName;
        saveSettings(true);

        if ((res.source === 'this_week' || res.source === 'prev_week') && res.data) {
          const parsed = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
          const incoming = parsed && parsed.data ? parsed.data : parsed;
          if (incoming && Array.isArray(incoming.students) && Array.isArray(incoming.lessons)) {
            rawState = {
              agencies: Array.isArray(incoming.agencies) ? incoming.agencies : rawState.agencies,
              students: incoming.students,
              lessons: incoming.lessons,
              recharges: Array.isArray(incoming.recharges) ? incoming.recharges : (rawState.recharges || [])
            };
            if (parsed.settings && typeof parsed.settings === 'object') {
              const keepYanluTok = settings.yanluToken || (window.AndroidTeach && window.AndroidTeach.getPref ? window.AndroidTeach.getPref('yanlu_token', '') : '');
              const keepXdfLogged = settings.xdfLoggedIn;
              settings = Object.assign({}, defaultSettings, settings, parsed.settings, { syncFolderName: api.sync.folderName });
              if (!settings.yanluToken && keepYanluTok) settings.yanluToken = keepYanluTok;
              if (keepXdfLogged) settings.xdfLoggedIn = true;
              ensureAgentApis();
              ensureAgentMemories();
              ensureAgentSkills();
  if (!localStorage.getItem(SETTINGS_KEY)) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
  }
              api.settings = settings;
              saveSettings(true);
            }
            saveRawState(true);
            rebuild();
          }
          if (res.source === 'prev_week') {
            api.autoSaveToFolder();
          }
        } else if (res.source === 'empty_folder') {
          api.autoSaveToFolder();
        }
      } catch (e) {
        console.warn('initFolderSync error:', e);
      }
      return api.sync;
    }

    if (settings.syncFolderName) {
      api.sync.hasFolder = true;
      api.sync.folderName = settings.syncFolderName;
      const savedWeek = localStorage.getItem('teach_week_file_' + api.sync.weekFile);
      if (savedWeek) {
        try {
          const parsed = JSON.parse(savedWeek);
          const incoming = parsed && parsed.data ? parsed.data : parsed;
          if (incoming && Array.isArray(incoming.students) && Array.isArray(incoming.lessons)) {
            if (!Array.isArray(incoming.recharges)) incoming.recharges = [];
            rawState = incoming;
            saveRawState(true);
            rebuild();
          }
          api.sync.source = 'this_week';
          api.sync.loadedFile = api.sync.weekFile;
        } catch (e) {}
      }
      api.sync.files = [api.sync.weekFile];
    }
    return api.sync;
  };

  api.loadWeekFileFromFolder = function (filename) {
    if (window.AndroidTeach && typeof window.AndroidTeach.loadSpecificWeekFile === 'function') {
      const rawRes = window.AndroidTeach.loadSpecificWeekFile(filename);
      const res = JSON.parse(rawRes || '{}');
      if (!res.ok || !res.data) {
        throw new Error(res.error || '读取周存档失败');
      }
      const parsed = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
      return api.importPayload(parsed, 'replace');
    }
    const localRaw = localStorage.getItem('teach_week_file_' + filename);
    if (localRaw) {
      return api.importPayload(JSON.parse(localRaw), 'replace');
    }
    throw new Error('未找到该周存档文件');
  };

  api.bindPreviewFolder = function (folderLabel) {
    api.sync.hasFolder = true;
    api.sync.folderName = folderLabel || '内部存储 / Documents/TeachData';
    api.sync.source = 'this_week';
    api.sync.loadedFile = api.sync.weekFile;
    settings.syncFolderName = api.sync.folderName;
    saveSettings(true);
    api.autoSaveToFolder();
    return api.sync;
  };

  /* ==========================================================================
     原生网络桥接、DeepSeek 智能核对、研鹿教育(2号核账+提现) 与 新东方(20号核账) 引擎
     ========================================================================== */
  const YANLU_BASE = 'https://api.houbaoyan.cn';
  const pendingHttpMap = new Map();
  let httpReqSeq = 0;

  window.__onNativeHttpResult = function (res) {
    if (!res || !res.reqId) return;
    const item = pendingHttpMap.get(res.reqId);
    if (!item) return;
    pendingHttpMap.delete(res.reqId);
    clearTimeout(item.timer);
    let parsed = null;
    if (res.body && typeof res.body === 'string') {
      const t = res.body.trim();
      if (t.startsWith('{') || t.startsWith('[')) {
        try { parsed = JSON.parse(t); } catch (e) {}
      }
    }
    item.resolve({
      ok: Boolean(res.ok),
      status: Number(res.status || 0),
      data: parsed,
      rawText: res.body || '',
      error: res.error || ''
    });
  };

  window.__onYanluTokenSynced = function (ev) {
    if (ev && ev.token && ev.token !== settings.yanluToken) {
      settings.yanluToken = ev.token;
      settings.yanluLastKeepAliveAt = Date.now();
      saveSettings();
      if (typeof api.onPortalEvent === 'function') {
        api.onPortalEvent({ type: 'yanlu_token', token: ev.token });
      }
    }
  };

  api.httpJson = async function (url, opts = {}) {
    const method = (opts.method || 'GET').toUpperCase();
    const headers = Object.assign({}, opts.headers || {});
    const bodyStr = opts.body !== undefined && opts.body !== null
      ? (typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body))
      : '';
    if (bodyStr && !headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = 'application/json';
    }

    if (window.AndroidTeach && typeof window.AndroidTeach.httpRequestAsync === 'function') {
      const reqId = `http_${++httpReqSeq}_${Date.now()}`;
      return new Promise(resolve => {
        const timer = setTimeout(() => {
          if (pendingHttpMap.has(reqId)) {
            pendingHttpMap.delete(reqId);
            resolve({ ok: false, status: 0, data: null, rawText: '', error: '请求超时' });
          }
        }, Number(opts.timeoutMs) || 42000);
        pendingHttpMap.set(reqId, { resolve, timer });
        window.AndroidTeach.httpRequestAsync(reqId, url, method, JSON.stringify(headers), bodyStr);
      });
    }

    try {
      const resp = await fetch(url, {
        method,
        headers,
        body: (method === 'GET' || method === 'HEAD') ? undefined : bodyStr
      });
      const rawText = await resp.text();
      let parsed = null;
      const t = rawText.trim();
      if (t.startsWith('{') || t.startsWith('[')) {
        try { parsed = JSON.parse(t); } catch (e) {}
      }
      return { ok: resp.ok, status: resp.status, data: parsed, rawText, error: '' };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        data: null,
        rawText: '',
        error: (err && err.message) ? err.message : '网络请求失败（浏览器预览受跨域限制，请在安卓App内运行）'
      };
    }
  };

  api.askDeepSeekJson = async function (systemPrompt, userPrompt) {
    const apiKey = String(settings.deepseekApiKey || '').trim();
    if (!apiKey) throw new Error('尚未配置 DeepSeek API Key');
    const base = String(settings.deepseekEndpoint || 'https://api.deepseek.com').trim().replace(/\/+$/, '');
    const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const primaryModel = String(settings.deepseekModel || 'deepseek-v4-flash').trim();
    const candidates = primaryModel === 'deepseek-chat' ? ['deepseek-chat'] : [primaryModel, 'deepseek-chat'];

    let lastErr = 'DeepSeek 调用失败';
    for (const model of candidates) {
      const res = await api.httpJson(url, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiKey}` },
        body: {
          model,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        }
      });
      if (res.ok && res.data && res.data.choices && res.data.choices[0]?.message?.content) {
        let txt = String(res.data.choices[0].message.content).trim();
        txt = txt.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        return { ok: true, model, result: JSON.parse(txt) };
      }
      lastErr = res.data?.error?.message || res.error || `HTTP ${res.status}`;
      if (res.status !== 400 && res.status !== 404 && res.status !== 422) {
        break;
      }
    }
    throw new Error(lastErr);
  };

  function shiftMonthKey(ym, delta) {
    const [y, m] = String(ym || CUR_MONTH).split('-').map(Number);
    const d = new Date(y, (m || 1) - 1 + delta, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }
  api.shiftMonthKey = shiftMonthKey;

  const HOMOPHONE_NORM = s => String(s || '')
    .replace(/辰/g, '晨')
    .replace(/旭/g, '谞')
    .replace(/欣/g, '鑫')
    .replace(/佳/g, '嘉')
    .replace(/彤/g, '桐');

  function isYanluTokenInvalid(status) {
    const code = Number(status);
    return code === 1102 || code === 1201 || code === 1203;
  }

  api.yanlu = {
    hasToken() {
      return Boolean(settings.yanluToken && settings.yanluToken.trim());
    },

    clearToken() {
      settings.yanluToken = '';
      saveSettings();
    },

    async sendSms(mobile, accountType = 1) {
      const cleanMobile = String(mobile || settings.yanluMobile || '').trim();
      const type = Number(accountType || settings.yanluAccountType || 1);
      if (!/^1\d{10}$/.test(cleanMobile)) throw new Error('请输入正确的11位手机号');
      const res = await api.httpJson(`${YANLU_BASE}/api/cls/login/sendLoginSMS`, {
        method: 'POST',
        body: { mobile: cleanMobile, type }
      });
      if (!res.data) throw new Error(res.error || '连接研鹿服务器失败');
      if (Number(res.data.status) !== 1) {
        throw new Error(res.data.msg || res.data.message || '发送验证码失败');
      }
      settings.yanluMobile = cleanMobile;
      settings.yanluAccountType = type;
      saveSettings(true);
      return { ok: true, codeId: res.data.data?.codeId || '' };
    },

    async loginBySms(mobile, codeId, code, accountType = 1) {
      const cleanMobile = String(mobile || settings.yanluMobile || '').trim();
      const cleanCode = String(code || '').trim();
      const type = Number(accountType || settings.yanluAccountType || 1);
      if (!codeId) throw new Error('请先获取短信验证码');
      if (!cleanCode) throw new Error('请输入短信验证码');
      const res = await api.httpJson(`${YANLU_BASE}/api/cls/login/loginBySMS`, {
        method: 'POST',
        body: { mobile: cleanMobile, codeId, code: cleanCode, type }
      });
      if (!res.data) throw new Error(res.error || '登录请求失败');
      if (Number(res.data.status) !== 1 || !res.data.data?.token) {
        throw new Error(res.data.msg || res.data.message || '验证码校验失败');
      }
      const token = String(res.data.data.token).trim();
      settings.yanluMobile = cleanMobile;
      settings.yanluAccountType = type;
      settings.yanluToken = token;
      settings.yanluLastKeepAliveAt = Date.now();
      saveSettings();
      return { ok: true, token };
    },

    async keepAlive(force = false) {
      if (!this.hasToken()) return { ok: false, loggedIn: false };
      if (!force && Date.now() - Number(settings.yanluLastKeepAliveAt || 0) < 3 * 3600 * 1000) {
        return { ok: true, loggedIn: true, throttled: true };
      }
      const res = await api.httpJson(`${YANLU_BASE}/api/cls/balanceAmount/myWallet`, {
        method: 'GET',
        headers: { token: settings.yanluToken }
      });
      if (res.data && Number(res.data.status) === 1) {
        settings.yanluLastKeepAliveAt = Date.now();
        saveSettings(true);
        return { ok: true, loggedIn: true, wallet: res.data.data };
      }
      if (res.data && isYanluTokenInvalid(res.data.status)) {
        this.clearToken();
        return { ok: false, loggedIn: false, expired: true };
      }
      return { ok: false, loggedIn: true };
    },

    getLocalMonthLessons(targetMonth) {
      const mObj = api.months[targetMonth];
      const list = [];
      if (mObj) {
        mObj.days.forEach(d => {
          d.lessons.forEach(l => {
            if (Number(l.agency_id) === 5 || String(l.agency || '').includes('研鹿')) {
              list.push({
                id: l.id,
                date: d.date,
                time: l.t,
                student: l.name,
                subject: l.subject,
                dur: l.dur,
                hours: +(l.dur / 60).toFixed(2),
                amount: l.amount,
                paid: l.paid,
                note: l.note || ''
              });
            }
          });
        });
      }
      return list;
    },

    matchStudentName(rec, localLessons) {
      const note = String(rec.note || '').trim();
      const masked = String(rec.consumerFullName || '').trim();
      const yanluStudents = api.students
        .filter(s => Number(s.agency_id) === 5 || String(s.agency || '').includes('研鹿'))
        .map(s => s.name);
      const localLessonNames = [...new Set(localLessons.map(l => l.student))];
      const allKnown = [...new Set([...localLessonNames, ...yanluStudents, ...api.students.map(s => s.name)])]
        .filter(Boolean)
        .sort((a, b) => b.length - a.length);

      // 1. 备注或姓名中包含完整学生名
      for (const name of allKnown) {
        if (name.length >= 2 && (note.includes(name) || masked.includes(name))) {
          return name;
        }
      }

      // 2. 同音字容错匹配（如备注写「张辰」对应名册「张晨」）
      const normNote = HOMOPHONE_NORM(note);
      for (const name of [...new Set([...localLessonNames, ...yanluStudents])]) {
        if (name.length >= 2 && normNote.includes(HOMOPHONE_NORM(name))) {
          return name;
        }
      }

      // 3. 脱敏姓氏匹配（如「徐同学」-> 当月研鹿或名册中唯一姓徐的学生「徐某」）
      const surname = masked.replace(/同学|老师|\*+/g, '').trim().slice(0, 1);
      if (surname) {
        const monthHits = localLessonNames.filter(n => n.startsWith(surname));
        if (monthHits.length === 1) return monthHits[0];
        const rosterHits = yanluStudents.filter(n => n.startsWith(surname));
        if (rosterHits.length === 1) return rosterHits[0];
      }

      // 4. 从备注开头提取 2~3 字中文姓名（如「王同学 数据结构 期末一套题」）
      const notePrefix = note.match(/^([\u4e00-\u9fa5]{2,3})(?:[\s\-—_0-9A-Za-z]|辅导|同学|答疑|课)/);
      if (notePrefix) return notePrefix[1];

      return masked || '未识别记录';
    },

    async reconcileMonth(targetMonth) {
      if (!this.hasToken()) {
        const err = new Error('请先通过手机验证码登录研鹿（登录一次后长期免登）');
        err.needLogin = true;
        throw err;
      }
      const hdrs = { token: settings.yanluToken };

      const [incRes, walRes, accRes] = await Promise.all([
        api.httpJson(`${YANLU_BASE}/api/cls/balanceAmount/myIncomeRecords?currentPage=1&pageSize=100`, { headers: hdrs }),
        api.httpJson(`${YANLU_BASE}/api/cls/balanceAmount/myWallet`, { headers: hdrs }),
        api.httpJson(`${YANLU_BASE}/api/cls/balanceAmount/paymentAccounts`, { headers: hdrs })
      ]);

      for (const r of [incRes, walRes, accRes]) {
        if (r.data && isYanluTokenInvalid(r.data.status)) {
          this.clearToken();
          const err = new Error('研鹿登录态已过期，请短信重新验证');
          err.needLogin = true;
          throw err;
        }
      }
      if (!incRes.data || Number(incRes.data.status) !== 1) {
        throw new Error(incRes.data?.msg || incRes.error || '获取研鹿入账记录失败');
      }

      let allRecords = Array.isArray(incRes.data.data?.list) ? [...incRes.data.data.list] : [];
      const totalRemote = Number(incRes.data.data?.records || allRecords.length);

      // 若记录超过100条且尚未覆盖到目标月份，自动翻页补齐
      let page = 1;
      while (allRecords.length < totalRemote && page < 5) {
        const lastTeach = String(allRecords[allRecords.length - 1]?.teachTime || '');
        if (lastTeach && lastTeach.length >= 7 && lastTeach.slice(0, 7) < targetMonth) break;
        page++;
        const nextRes = await api.httpJson(`${YANLU_BASE}/api/cls/balanceAmount/myIncomeRecords?currentPage=${page}&pageSize=100`, { headers: hdrs });
        const nextList = nextRes.data?.data?.list;
        if (!Array.isArray(nextList) || !nextList.length) break;
        allRecords.push(...nextList);
      }

      settings.yanluLastKeepAliveAt = Date.now();
      saveSettings(true);

      const mNum = Number(targetMonth.slice(5, 7));
      const monthRemote = allRecords.filter(r => {
        const tt = String(r.teachTime || '').trim();
        if (tt.length >= 7) return tt.slice(0, 7) === targetMonth;
        const note = String(r.note || '');
        const ct = String(r.createTime || r.auditTime || '');
        if (note.includes(`${mNum}月`) && (!ct || ct.slice(0, 4) === targetMonth.slice(0, 4))) return true;
        return false;
      });

      const localLessons = this.getLocalMonthLessons(targetMonth);
      const stuMap = new Map();
      const ensureStu = name => {
        if (!stuMap.has(name)) {
          stuMap.set(name, {
            student: name,
            remoteCount: 0,
            remoteHours: 0,
            remoteAmount: 0,
            localCount: 0,
            localHours: 0,
            localAmount: 0,
            remoteItems: [],
            localItems: []
          });
        }
        return stuMap.get(name);
      };

      monthRemote.forEach(r => {
        const matchedName = this.matchStudentName(r, localLessons);
        const entry = ensureStu(matchedName);
        const amt = round2(Number(r.amount || 0));
        const hrs = parseFloat(r.classHourShow);
        entry.remoteCount += 1;
        entry.remoteHours = round2(entry.remoteHours + (isNaN(hrs) ? 0 : hrs));
        entry.remoteAmount = round2(entry.remoteAmount + amt);
        entry.remoteItems.push({
          teachTime: r.teachTime || '',
          consumerFullName: r.consumerFullName || '',
          recordType: r.recordType || '课时',
          classHourShow: r.classHourShow || '-',
          amount: amt,
          state: r.state || '已入账',
          note: r.note || ''
        });
      });

      localLessons.forEach(l => {
        const entry = ensureStu(l.student);
        entry.localCount += 1;
        entry.localHours = round2(entry.localHours + l.hours);
        entry.localAmount = round2(entry.localAmount + l.amount);
        entry.localItems.push(l);
      });

      const rows = [...stuMap.values()].map(r => {
        const diffAmount = round2(r.remoteAmount - r.localAmount);
        const isShort = diffAmount <= -1;
        const isExtra = diffAmount >= 1;
        const shortfall = isShort ? round2(r.localAmount - r.remoteAmount) : 0;
        const extra = isExtra ? diffAmount : 0;
        return {
          ...r,
          diffAmount,
          isShort,
          isExtra,
          isExact: !isShort && !isExtra,
          shortfall,
          extra,
          ok: !isShort
        };
      }).sort((a, b) => {
        if (a.isShort !== b.isShort) return a.isShort ? -1 : 1;
        if (a.isShort && b.isShort) return b.shortfall - a.shortfall;
        if (a.isExtra !== b.isExtra) return a.isExtra ? -1 : 1;
        if (a.isExtra && b.isExtra) return b.extra - a.extra;
        return b.remoteAmount - a.remoteAmount;
      });

      const remoteTotalAmount = round2(rows.reduce((s, x) => s + x.remoteAmount, 0));
      const localTotalAmount = round2(rows.reduce((s, x) => s + x.localAmount, 0));
      const remoteTotalHours = round2(rows.reduce((s, x) => s + x.remoteHours, 0));
      const localTotalHours = round2(rows.reduce((s, x) => s + x.localHours, 0));
      // 多给的钱（老师本地漏记或额外答疑奖励）绝不抵扣其他人少给的欠款！只单独累加每个少给学生的欠款额
      const shortfallAmount = round2(rows.reduce((s, x) => s + x.shortfall, 0));
      const shortfallCount = rows.filter(x => x.isShort).length;
      const extraAmount = round2(rows.reduce((s, x) => s + x.extra, 0));
      const extraCount = rows.filter(x => x.isExtra).length;
      const hasShortfall = shortfallAmount >= 1;
      const diffAmount = hasShortfall ? -shortfallAmount : extraAmount;

      const wallet = walRes.data?.data || { amount: '0.00', accountState: '未知', currentMonthState: '' };
      const accountsRaw = accRes.data?.data;
      const paymentAccounts = Array.isArray(accountsRaw) ? accountsRaw : (Array.isArray(accountsRaw?.list) ? accountsRaw.list : []);

      return {
        targetMonth,
        remoteCount: monthRemote.length,
        localCount: localLessons.length,
        remoteTotalAmount,
        localTotalAmount,
        remoteTotalHours,
        localTotalHours,
        diffAmount,
        shortfallAmount,
        shortfallCount,
        extraAmount,
        extraCount,
        hasShortfall,
        allMatched: rows.length > 0 && !hasShortfall,
        rows,
        remoteRecords: monthRemote,
        localLessons,
        wallet,
        paymentAccounts
      };
    },

    async aiReconcile(recon) {
      const sys = [
        '你是严谨的课酬核账助手，负责核对「研鹿教育」平台已入账记录与老师本地排课账本是否一致。',
        '注意1：研鹿平台的 consumerFullName 会脱敏为「徐同学/张同学」，但 note 备注里通常写有真实姓名、日期、答疑或出题信息，且可能存在同音字（如张辰=张晨）。研鹿1课时通常为45分钟。',
        '注意2（核心规则）：如果某位学生平台实给金额大于本地记录（多给钱，通常是老师本地漏记排课或平台额外发了答疑/出题费），status 标为 "extra"，视为正向多给，绝不能用多给的钱去抵消其他学生少给的欠款！例如A应给500实给400（少100），B应给300实给400（多100），最后结论必须统计「少收 ¥100」，不能相抵算成0！',
        '请输出严格 JSON：{"verdict":"matched|shortfall","summary":"一句话总结（若有少给必须明确写出共少收多少元，多给不抵扣）","items":[{"student":"学生名","remoteAmount":300,"localAmount":300,"status":"ok|extra|short","reason":"简短对应说明"}]}'
      ].join('\n');
      const usr = JSON.stringify({
        month: recon.targetMonth,
        yanluIncomeRecords: recon.remoteRecords.map(r => ({
          teachTime: r.teachTime,
          maskedName: r.consumerFullName,
          type: r.recordType,
          classHours: r.classHourShow,
          amount: r.amount,
          note: r.note
        })),
        localYanluLessons: recon.localLessons.map(l => ({
          date: l.date,
          time: l.time,
          student: l.student,
          subject: l.subject,
          minutes: l.dur,
          amount: l.amount,
          note: l.note
        }))
      });
      return api.askDeepSeekJson(sys, usr);
    },

    async submitWithdrawal(amount, paymentAccountId) {
      if (!this.hasToken()) throw new Error('登录已失效，请重新登录');
      const numAmt = Number(amount || 0);
      if (!(numAmt > 0)) throw new Error('当前可提现金额为 0');
      if (!paymentAccountId) throw new Error('未找到可用的收款账户，请在研鹿官网绑定收款卡/支付宝');
      const res = await api.httpJson(`${YANLU_BASE}/api/cls/balanceAmount/submitCostViaMe`, {
        method: 'POST',
        headers: { token: settings.yanluToken },
        body: {
          amount: numAmt.toFixed(2),
          paymentAccountId
        }
      });
      if (!res.data) throw new Error(res.error || '发起提现网络请求失败');
      if (Number(res.data.status) !== 1) {
        throw new Error(res.data.msg || res.data.message || '提现提交失败');
      }
      return {
        ok: true,
        msg: res.data.msg || '提现申请已成功发起',
        data: res.data.data
      };
    }
  };

  let pendingXdfTask = null;
  window.__onXdfCrawlResult = function (res) {
    if (res && res.loggedIn) {
      settings.xdfLoggedIn = true;
      settings.xdfLastKeepAliveAt = Date.now();
      saveSettings(true);
    } else if (res && res.mode === 'keepalive' && res.loggedIn === false) {
      settings.xdfLoggedIn = false;
      saveSettings(true);
    }
    if (pendingXdfTask) {
      const cb = pendingXdfTask;
      pendingXdfTask = null;
      clearTimeout(cb.timer);
      cb.resolve(res || { ok: false, error: '未返回数据' });
    }
  };

  window.__onPortalStatus = function (ev) {
    if (ev && typeof api.onPortalStatus === 'function') {
      api.onPortalStatus(ev);
    }
  };

  api.xdf = {
    defaultCycleMonth(dateStr = TODAY) {
      const dayNum = Number(String(dateStr).slice(8, 10) || 1);
      const ym = String(dateStr).slice(0, 7);
      return dayNum >= 18 ? ym : shiftMonthKey(ym, -1);
    },

    getCycleRange(cycleMonth) {
      const endYM = cycleMonth || this.defaultCycleMonth();
      const prevYM = shiftMonthKey(endYM, -1);
      const startDate = `${prevYM}-21`;
      const endDate = `${endYM}-20`;
      const lastDayPrev = new Date(Number(prevYM.slice(0, 4)), Number(prevYM.slice(5, 7)), 0).getDate();
      const lastDayEnd = new Date(Number(endYM.slice(0, 4)), Number(endYM.slice(5, 7)), 0).getDate();
      return {
        cycleMonth: endYM,
        prevMonth: prevYM,
        startDate,
        endDate,
        prevMonthStart: `${prevYM}-01`,
        prevMonthEnd: `${prevYM}-${pad(lastDayPrev)}`,
        curMonthStart: `${endYM}-01`,
        curMonthEnd: `${endYM}-${pad(lastDayEnd)}`,
        label: `${Number(prevYM.slice(5))}.21 – ${Number(endYM.slice(5))}.20`
      };
    },

    getLocalWindow(range, localMode = 'cycle') {
      if (localMode === 'cycle') {
        return { start: range.startDate, end: range.endDate, label: `同周期 ${range.label}` };
      }
      if (localMode === 'cur_month') {
        return { start: range.curMonthStart, end: range.curMonthEnd, label: `本地 ${Number(range.cycleMonth.slice(5))}月汇总` };
      }
      return { start: range.prevMonthStart, end: range.prevMonthEnd, label: `本地 ${Number(range.prevMonth.slice(5))}月汇总` };
    },

    getLocalSummary(startDate, endDate) {
      const stuMap = new Map();
      api.monthKeys.forEach(k => {
        const mObj = api.months[k];
        if (!mObj) return;
        mObj.days.forEach(d => {
          if (d.date < startDate || d.date > endDate) return;
          d.lessons.forEach(l => {
            if (Number(l.agency_id) === 8 || String(l.agency || '').includes('新东方')) {
              let entry = stuMap.get(l.name);
              if (!entry) {
                entry = { student: l.name, localCount: 0, localMinutes: 0, localHours: 0, localAmount: 0, items: [] };
                stuMap.set(l.name, entry);
              }
              entry.localCount += 1;
              entry.localMinutes += l.dur;
              entry.localHours = round2(entry.localMinutes / 60);
              entry.localAmount = round2(entry.localAmount + l.amount);
              entry.items.push({ date: d.date, time: l.t, dur: l.dur, hours: round2(l.dur / 60), amount: l.amount, subject: l.subject });
            }
          });
        });
      });
      return [...stuMap.values()];
    },

    reconcilePayload(crawlRes, range, localMode = 'cycle') {
      const localWin = this.getLocalWindow(range, localMode);
      const localList = this.getLocalSummary(localWin.start, localWin.end);
      const xdfRosterNames = api.students
        .filter(s => Number(s.agency_id) === 8 || String(s.agency || '').includes('新东方'))
        .map(s => s.name);
      const knownNames = [...new Set([...localList.map(x => x.student), ...xdfRosterNames, ...api.students.map(s => s.name)])]
        .filter(Boolean)
        .sort((a, b) => b.length - a.length);

      const findNameInText = txt => {
        const s = String(txt || '');
        if (!s) return '';
        for (const n of knownNames) {
          if (n.length >= 2 && s.includes(n)) return n;
        }
        const normS = HOMOPHONE_NORM(s);
        for (const n of xdfRosterNames) {
          if (n.length >= 2 && normS.includes(HOMOPHONE_NORM(n))) return n;
        }
        return '';
      };

      const remoteItems = [];
      if (Array.isArray(crawlRes?.lessons) && crawlRes.lessons.length) {
        crawlRes.lessons.forEach(item => {
          if (item.date && (item.date < range.startDate || item.date > range.endDate)) return;
          const stu = item.student || findNameInText(item.course) || findNameInText(JSON.stringify(item.raw || {})) || '未识别排课';
          remoteItems.push({
            date: item.date || '',
            time: item.time || '',
            student: stu,
            hours: Number(item.hours || 1)
          });
        });
      } else if (Array.isArray(crawlRes?.domDays) && crawlRes.domDays.length) {
        crawlRes.domDays.forEach(dd => {
          if (dd.date < range.startDate || dd.date > range.endDate) return;
          if (Array.isArray(dd.items) && dd.items.length) {
            dd.items.forEach(line => {
              const stu = findNameInText(line) || '未识别排课';
              remoteItems.push({ date: dd.date, time: '', student: stu, hours: 1 });
            });
          } else if (dd.expectedCount > 0) {
            const stu = findNameInText(dd.snippet) || '未识别排课';
            remoteItems.push({ date: dd.date, time: '', student: stu, hours: Number(dd.expectedCount) });
          }
        });
      }

      const mergedMap = new Map();
      const ensure = name => {
        if (!mergedMap.has(name)) {
          mergedMap.set(name, {
            student: name,
            remoteHours: 0,
            remoteItemsCount: 0,
            dayHoursMap: new Map(),
            localHours: 0,
            localCount: 0,
            localAmount: 0
          });
        }
        return mergedMap.get(name);
      };

      remoteItems.forEach(ri => {
        const e = ensure(ri.student);
        e.remoteHours = round2(e.remoteHours + ri.hours);
        e.remoteItemsCount += 1;
        const dKey = ri.date ? ri.date.slice(5) : '未知';
        e.dayHoursMap.set(dKey, round2((e.dayHoursMap.get(dKey) || 0) + ri.hours));
      });

      localList.forEach(loc => {
        const e = ensure(loc.student);
        e.localHours = loc.localHours;
        e.localCount = loc.localCount;
        e.localAmount = loc.localAmount;
      });

      const rows = [...mergedMap.values()].map(r => {
        const diffHours = round2(r.remoteHours - r.localHours);
        const isShort = diffHours <= -0.05;
        const isExtra = diffHours >= 0.05;
        const shortfall = isShort ? round2(r.localHours - r.remoteHours) : 0;
        const extra = isExtra ? diffHours : 0;
        const dayParts = [...r.dayHoursMap.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([d, h]) => `${d}(${h}h)`);
        return {
          student: r.student,
          remoteHours: r.remoteHours,
          remoteBreakdown: dayParts.join('、'),
          localHours: r.localHours,
          localCount: r.localCount,
          localAmount: r.localAmount,
          diffHours,
          isShort,
          isExtra,
          isExact: !isShort && !isExtra,
          shortfall,
          extra,
          ok: !isShort
        };
      }).sort((a, b) => {
        if (a.isShort !== b.isShort) return a.isShort ? -1 : 1;
        if (a.isShort && b.isShort) return b.shortfall - a.shortfall;
        if (a.isExtra !== b.isExtra) return a.isExtra ? -1 : 1;
        if (a.isExtra && b.isExtra) return b.extra - a.extra;
        return b.remoteHours - a.remoteHours;
      });

      const remoteTotalHours = round2(rows.reduce((s, x) => s + x.remoteHours, 0));
      const localTotalHours = round2(rows.reduce((s, x) => s + x.localHours, 0));
      // 多排课时（本地未记录）不抵扣其他学生少排的课时！只单独统计少排总小时数
      const shortfallHours = round2(rows.reduce((s, x) => s + x.shortfall, 0));
      const shortfallCount = rows.filter(x => x.isShort).length;
      const extraHours = round2(rows.reduce((s, x) => s + x.extra, 0));
      const extraCount = rows.filter(x => x.isExtra).length;
      const hasShortfall = shortfallHours >= 0.05;
      const diffHours = hasShortfall ? -shortfallHours : extraHours;

      return {
        range,
        localMode,
        localLabel: localWin.label,
        remoteTotalHours,
        localTotalHours,
        diffHours,
        shortfallHours,
        shortfallCount,
        extraHours,
        extraCount,
        hasShortfall,
        allMatched: rows.length > 0 && !hasShortfall,
        rows,
        crawlRaw: crawlRes,
        localList
      };
    },

    async crawlAndReconcile(cycleMonth, showWindowNow = false, localMode = 'cycle') {
      const range = this.getCycleRange(cycleMonth);
      if (!window.AndroidTeach || typeof window.AndroidTeach.startXdfCrawl !== 'function') {
        return {
          previewOnly: true,
          ...this.reconcilePayload({ lessons: [], domDays: [] }, range, localMode)
        };
      }
      const crawlRes = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          if (pendingXdfTask) {
            pendingXdfTask = null;
            reject(new Error('新东方课表抓取超时（若弹出登录窗请先完成滑块验证）'));
          }
        }, 90000);
        pendingXdfTask = { resolve, reject, timer };
        window.AndroidTeach.startXdfCrawl(
          range.startDate,
          range.endDate,
          settings.xdfUsername || '',
          settings.xdfPassword || '',
          Boolean(showWindowNow)
        );
      });
      if (!crawlRes || crawlRes.ok === false) {
        throw new Error(crawlRes?.error || '抓取新东方排课失败');
      }
      return this.reconcilePayload(crawlRes, range, localMode);
    },

    async aiReconcile(recon) {
      const sys = [
        '你是新东方课酬核对助手。新东方排课系统仅支持1小时1项（如某天给张同学排4项即4小时），结算统计周期为上月21日至本月20日。',
        '请根据抓取到的新东方接口/页面数据，统计每位学生在该周期内的总排课小时数，并与老师本地统计的总课时对比。',
        '核心规则：若某位学生新东方排课小时数大于本地记录（多排/多给，通常是老师本地漏记），status 标为 "extra"，绝不能用A多排的小时数去抵消B少排的小时数！最后结论必须单独统计少排的总小时数。',
        '严格输出 JSON：{"verdict":"matched|shortfall","summary":"一句话核对结论（若有少排需明确写出少排几小时，多排不抵扣）","items":[{"student":"学生名","remoteHours":6,"localHours":6,"status":"ok|extra|short","detail":"如 11-11(4h)+11-12(2h)=6h，与本地一致"}]}'
      ].join('\n');
      const rawSnap = {
        cycle: recon.range,
        extractedLessons: (recon.crawlRaw?.lessons || []).slice(0, 80),
        domDays: (recon.crawlRaw?.domDays || []).map(d => ({
          date: d.date,
          count: d.expectedCount,
          items: (d.items || []).slice(0, 12),
          snippet: String(d.snippet || '').slice(0, 500)
        })),
        apiSample: JSON.stringify(recon.crawlRaw?.dailyApiResponses || recon.crawlRaw?.calData || {}).slice(0, 8000),
        localXdfSummary: recon.localList
      };
      return api.askDeepSeekJson(sys, JSON.stringify(rawSnap));
    },

    keepAlive(force = false) {
      if (!window.AndroidTeach || typeof window.AndroidTeach.keepAliveXdf !== 'function') return;
      if (!settings.xdfLoggedIn) return;
      if (!force && Date.now() - Number(settings.xdfLastKeepAliveAt || 0) < 4 * 3600 * 1000) return;
      window.AndroidTeach.keepAliveXdf(
        settings.xdfUsername || '',
        settings.xdfPassword || ''
      );
    }
  };

  rawState = loadRawState(currentMode);
  rebuild();
  api.initFolderSync();
  return api;
})();
