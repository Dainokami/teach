/* ==========================================================================
   机构平台注入脚本 (新东方 ttime.koolearn.com / login.koolearn.com & 研鹿 teach.houbaoyan.cn)
   基于新东方生产环境真实源码契约：
   1. login.koolearn.com (dxlogin): 右上角切换按钮(.bg-phone)监听 onMouseDown，点完再点 .toggle-login-type 切账密
   2. ttime.koolearn.com: 直接通过 SSO Cookie 请求 /api/teacher/records/calendar/timezone
      - 未登录返回 { status: 403, data: "https://login.koolearn.com/sso/toLogin.do..." }
      - 已登录返回 { status: 0, data: [{ dayInTimeZone: "YYYY.MM.DD", recordList: [{ students: [{ realName }], ... }] }] }
   ========================================================================== */
(function () {
  'use strict';
  try {
    const bridge = window.TeachPortalBridge || null;
    const task = window.__PORTAL_TASK || {};
    const phase = window.__PORTAL_PHASE || 'finish';
    const host = (location.hostname || '').toLowerCase();

    /* ----------------------------------------------------------------------
       1. 研鹿教育 (teach.houbaoyan.cn) — Token 双向同步与免登保持
       ---------------------------------------------------------------------- */
    if (host.endsWith('houbaoyan.cn')) {
      if (task && task.yanluToken) {
        try {
          const curTok = localStorage.getItem('token') || '';
          if (!curTok || curTok !== task.yanluToken) {
            localStorage.setItem('token', task.yanluToken);
          }
          if (phase === 'finish' && (location.hash === '#/login' || location.hash === '' || location.hash === '#/')) {
            location.hash = '#/entryRecord';
          }
        } catch (e) {}
      }

      if (!window.__yanluTokenWatcher) {
        window.__yanluTokenWatcher = setInterval(function () {
          try {
            const tok = localStorage.getItem('token') || sessionStorage.getItem('token') || '';
            if (tok && tok !== window.__lastSyncedYanluToken) {
              window.__lastSyncedYanluToken = tok;
              if (bridge && typeof bridge.onYanluTokenCaptured === 'function') {
                bridge.onYanluTokenCaptured(tok);
              }
            }
          } catch (e) {}
        }, 800);
      }
      return;
    }

    if (!host.endsWith('koolearn.com')) return;
    if (phase !== 'finish') return;

    const sleep = function (ms) {
      return new Promise(function (resolve) { setTimeout(resolve, ms); });
    };

    // 完整模拟真实指针与鼠标按下/抬起/点击序列（兼容 React 18 的 onMouseDown 与 onClick）
    const dispatchRealClick = function (el) {
      if (!el) return;
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(function (evtName) {
        try {
          el.dispatchEvent(new MouseEvent(evtName, {
            bubbles: true,
            cancelable: true,
            view: window,
            button: 0,
            buttons: 1
          }));
        } catch (e) {}
      });
      if (typeof el.click === 'function') {
        try { el.click(); } catch (e) {}
      }
    };

    const setReactInputValue = function (el, val) {
      if (!el) return;
      const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
      if (desc && desc.set) {
        desc.set.call(el, val);
      } else {
        el.value = val;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('blur', { bubbles: true }));
    };

    /* ----------------------------------------------------------------------
       2. 新东方统一登录页 (login.koolearn.com)
       ---------------------------------------------------------------------- */
    if (host.includes('login.koolearn.com')) {
      if (task && task.mode === 'keepalive') {
        if (bridge && typeof bridge.onXdfCrawlResult === 'function') {
          bridge.onXdfCrawlResult(JSON.stringify({
            ok: true,
            mode: 'keepalive',
            loggedIn: false,
            keepDialogOpen: false
          }));
        }
        return;
      }

      if (bridge && typeof bridge.onPortalStatus === 'function') {
        bridge.onPortalStatus('NEED_LOGIN', '正在自动切至账号密码登录…');
      }

      // 移动端自适应排版（不使用 transform，保证极验滑块坐标 100% 准确）
      try {
        if (!document.getElementById('__teach_xdf_mobile_css')) {
          let vp = document.querySelector('meta[name="viewport"]');
          if (!vp) {
            vp = document.createElement('meta');
            vp.name = 'viewport';
            document.head.appendChild(vp);
          }
          vp.content = 'width=420, initial-scale=1, maximum-scale=2, user-scalable=yes';

          const st = document.createElement('style');
          st.id = '__teach_xdf_mobile_css';
          st.textContent = [
            'html, body { min-width: 0 !important; width: 100% !important; overflow-x: hidden !important; background: #f8f7f3 !important; }',
            '.p-header, .p-footer, #ft, copyright-pc { display: none !important; }',
            '.p-content-wrap, .p-content, .p-content-inner { width: 100% !important; min-width: 0 !important; height: auto !important; background: transparent !important; }',
            '#jp-login { position: static !important; top: auto !important; right: auto !important; transform: none !important; margin: 8px auto !important; height: auto !important; display: flex !important; justify-content: center !important; }'
          ].join('\n');
          document.head.appendChild(st);
        }
      } catch (e) {}

      if (window.__xdfLoginHandledUrl === location.href) return;
      window.__xdfLoginHandledUrl = location.href;

      const uname = (task && task.username) || '';
      const upwd = (task && task.password) || '';

      (async function autoSwitchAndFill() {
        for (let i = 0; i < 25; i++) {
          await sleep(300);

          let userEl = document.querySelector('input.username, input[placeholder*="手机号/用户名"], input[placeholder*="注册邮箱"]');
          let passEl = document.querySelector('input.password, input[type="password"]');

          if (!userEl || !passEl) {
            // 先看是否已经在验证码登录态（存在 .toggle-login-type「账号密码登录」按钮）
            let pwdToggle = document.querySelector('.dxlogin-root .toggle-login-type') ||
              Array.from(document.querySelectorAll('.dxlogin-root div, .dxlogin-root a, .dxlogin-root span')).find(function (n) {
                return (n.textContent || '').trim() === '账号密码登录' && n.children.length === 0;
              });

            if (!pwdToggle) {
              // 当前处于「微信扫码快捷登录」态：点击右上角 64x64 切换角标（其 React 组件仅绑定 onMouseDown！）
              const qrCornerBtn = document.querySelector('.dxlogin-root .bg-phone') ||
                document.querySelector('.dxlogin-root [class*="top-0"][class*="right-0"]');
              if (qrCornerBtn) {
                dispatchRealClick(qrCornerBtn);
                await sleep(320);
              }
              pwdToggle = document.querySelector('.dxlogin-root .toggle-login-type') ||
                Array.from(document.querySelectorAll('.dxlogin-root div, .dxlogin-root a, .dxlogin-root span')).find(function (n) {
                  return (n.textContent || '').trim() === '账号密码登录' && n.children.length === 0;
                });
            }

            if (pwdToggle) {
              dispatchRealClick(pwdToggle);
              await sleep(300);
            }

            userEl = document.querySelector('input.username, input[placeholder*="手机号/用户名"], input[placeholder*="注册邮箱"]');
            passEl = document.querySelector('input.password, input[type="password"]');
          }

          if (userEl && passEl) {
            if (userEl.value !== uname) setReactInputValue(userEl, uname);
            if (passEl.value !== upwd) setReactInputValue(passEl, upwd);

            const cb = document.querySelector('.dxlogin-root input.ant-checkbox-input[type="checkbox"], input[type="checkbox"]');
            if (cb && !cb.checked) {
              dispatchRealClick(cb);
            }

            if (bridge && typeof bridge.onPortalStatus === 'function') {
              bridge.onPortalStatus('NEED_LOGIN', '账号密码已自动填好，请点击「登录」（如有滑块请拖动验证）');
            }
            break;
          }
        }
      })();
      return;
    }

    /* ----------------------------------------------------------------------
       3. 新东方排课页 (ttime.koolearn.com) — SSO 校验、保活与日历接口并发核账
       ---------------------------------------------------------------------- */
    if (!host.includes('ttime.koolearn.com')) return;

    const addDaysStr = function (dateStr, delta) {
      const d = new Date(dateStr + 'T00:00:00');
      d.setDate(d.getDate() + delta);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return y + '-' + m + '-' + day;
    };

    const splitDateChunks = function (startDate, endDate, maxDays) {
      const chunks = [];
      let cur = startDate;
      while (cur <= endDate && chunks.length < 10) {
        const nextEnd = addDaysStr(cur, maxDays - 1);
        const chunkEnd = nextEnd < endDate ? nextEnd : endDate;
        chunks.push({ start: cur, end: chunkEnd });
        cur = addDaysStr(chunkEnd, 1);
      }
      return chunks;
    };

    const fetchCalendarWithTz = async function (sDate, eDate) {
      const url = 'https://t-vip.koolearn.com/api/teacher/records/calendar/timezone?startTimeStr=' +
        encodeURIComponent(sDate + ' 00:00') +
        '&endTimeStr=' + encodeURIComponent(eDate + ' 23:59') +
        '&recordTypeNew=&timeZone=Asia%2FShanghai';
      const resp = await fetch(url, {
        method: 'GET',
        mode: 'cors',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          'Content-Type': 'application/json'
        }
      });
      if (resp.status === 401 || resp.status === 403) {
        return { status: 403, data: '' };
      }
      return await resp.json();
    };

    // 若用户通过「课表页」进入浏览模式并已完成登录，同步登录成功事件给主界面
    if (!task || task.agency !== 'xdf' || (task.mode !== 'crawl' && task.mode !== 'keepalive')) {
      (async function checkBrowseAuth() {
        try {
          await sleep(600);
          const today = new Date().toISOString().slice(0, 10);
          const probe = await fetchCalendarWithTz(today, today);
          if (probe && probe.status === 0 && bridge && typeof bridge.onPortalStatus === 'function') {
            bridge.onPortalStatus('XDF_LOGGED_IN', '新东方登录态已生效');
          }
        } catch (e) {}
      })();
      return;
    }

    const runKey = [task.mode, task.startDate || '', task.endDate || ''].join(':');
    if (window.__xdfActiveRunKey === runKey) return;
    window.__xdfActiveRunKey = runKey;

    (async function executeXdfTask() {
      // 给刚从 login.koolearn.com 跳回时的 SSO Cookie 留出短暂落盘时间
      await sleep(500);

      // 模式一：后台静默续期保活
      if (task.mode === 'keepalive') {
        try {
          const today = new Date().toISOString().slice(0, 10);
          const probe = await fetchCalendarWithTz(today, today);
          const ok = Boolean(probe && probe.status === 0);
          if (bridge && typeof bridge.onXdfCrawlResult === 'function') {
            bridge.onXdfCrawlResult(JSON.stringify({
              ok: true,
              mode: 'keepalive',
              loggedIn: ok,
              keepDialogOpen: false
            }));
          }
        } catch (e) {
          if (bridge && typeof bridge.onXdfCrawlResult === 'function') {
            bridge.onXdfCrawlResult(JSON.stringify({
              ok: false,
              mode: 'keepalive',
              loggedIn: false,
              keepDialogOpen: false
            }));
          }
        }
        return;
      }

      // 模式二：自动拉取上月21日 ~ 本月20日全部排课并核账
      const startDate = task.startDate || '2026-10-21';
      const endDate = task.endDate || '2026-11-20';

      try {
        if (bridge && typeof bridge.onPortalStatus === 'function') {
          bridge.onPortalStatus('CRAWLING', '正在校验新东方登录态并拉取 ' + startDate + ' ~ ' + endDate + ' 课表…');
        }

        const chunks = splitDateChunks(startDate, endDate, 18);

        // 先探测第一段以验证是否已登录（status === 0 为成功，status === 403 为未登录）
        let firstJson = await fetchCalendarWithTz(chunks[0].start, chunks[0].end);
        if (!firstJson || firstJson.status === 403) {
          // 重试一次防止刚跳回时 SSO 票据尚在交换
          await sleep(1000);
          firstJson = await fetchCalendarWithTz(chunks[0].start, chunks[0].end);
        }

        if (!firstJson || firstJson.status === 403) {
          window.__xdfActiveRunKey = '';
          if (bridge && typeof bridge.onPortalStatus === 'function') {
            bridge.onPortalStatus('NEED_LOGIN', '需要登录新东方，正在自动跳转并预填账号密码…');
          }
          const ssoBase = (firstJson && typeof firstJson.data === 'string' && firstJson.data.includes('login.koolearn.com'))
            ? firstJson.data
            : 'https://login.koolearn.com/sso/toLogin.do';
          const sep = ssoBase.indexOf('?') > -1 ? '&' : '?';
          const targetLoginUrl = ssoBase.includes('next_page=')
            ? ssoBase
            : (ssoBase + sep + 'next_page=' + encodeURIComponent('https://ttime.koolearn.com/classes'));
          if (!location.hostname.includes('login.koolearn.com')) {
            location.href = targetLoginUrl;
          }
          return;
        }

        if (firstJson.status !== 0) {
          throw new Error(firstJson.msg || firstJson.message || ('新东方接口返回异常 status=' + firstJson.status));
        }

        if (bridge && typeof bridge.onPortalStatus === 'function') {
          bridge.onPortalStatus('CRAWLING', '登录有效，正在汇总周期排课明细…');
        }

        const restResults = chunks.length > 1
          ? await Promise.all(chunks.slice(1).map(function (c) { return fetchCalendarWithTz(c.start, c.end); }))
          : [];

        const allChunkResponses = [firstJson].concat(restResults);
        const lessons = [];
        const activeDates = [];
        const seenIds = new Set();

        allChunkResponses.forEach(function (respJson) {
          if (!respJson || respJson.status !== 0 || !Array.isArray(respJson.data)) return;
          respJson.data.forEach(function (dayEntry) {
            if (!dayEntry || !dayEntry.dayInTimeZone) return;
            // dayInTimeZone 格式为 "2026.11.11" -> 统一转为 "2026-11-11"
            const normDate = String(dayEntry.dayInTimeZone).trim().replace(/[./]/g, '-');
            if (normDate < startDate || normDate > endDate) return;
            const recordList = Array.isArray(dayEntry.recordList) ? dayEntry.recordList : [];
            if (!recordList.length) return;

            if (activeDates.indexOf(normDate) === -1) activeDates.push(normDate);

            recordList.forEach(function (rec, idx) {
              if (!rec) return;

              // 提取学生真实姓名：rec.students = [{ userId, realName, userName, account }]
              let stuName = '';
              if (Array.isArray(rec.students) && rec.students.length > 0) {
                stuName = rec.students.map(function (s) {
                  if (!s) return '';
                  return String(s.realName || s.userName || s.name || s.account || '').trim();
                }).filter(Boolean).join('、');
              }
              if (!stuName) {
                stuName = String(rec.studentName || rec.stuName || rec.realName || '').trim();
              }

              const tzObj = rec.timeZoneInterval || {};
              const startStr = tzObj.startTimeWithZoneStr || '';
              const endStr = tzObj.endTimeWithZoneStr || '';
              const timeLabel = startStr ? (endStr ? (startStr + '-' + endStr) : startStr) : '';

              // 新东方每项排课标准为 1 小时；若起止毫秒时间戳完整则精确换算小时数
              let hours = 1;
              if (typeof rec.startTime === 'number' && typeof rec.endTime === 'number' && rec.endTime > rec.startTime) {
                const diffH = Math.round(((rec.endTime - rec.startTime) / 3600000) * 100) / 100;
                if (diffH >= 0.5 && diffH <= 4) hours = diffH;
              }

              const courseTitle = String(
                rec.courseSubject || rec.courseName || rec.sharkLiveTitle ||
                (Array.isArray(rec.productList) && rec.productList[0] && rec.productList[0].name) || ''
              ).trim();

              const uniqueKey = String(rec.recordId || rec.id || rec.lessonId || [normDate, timeLabel, stuName, idx].join('|'));
              if (seenIds.has(uniqueKey)) return;
              seenIds.add(uniqueKey);

              lessons.push({
                id: uniqueKey,
                date: normDate,
                time: timeLabel,
                student: stuName,
                course: courseTitle,
                hours: hours,
                recordStatus: rec.recordStatus,
                raw: {
                  recordId: rec.recordId || rec.id,
                  dayInTimeZone: dayEntry.dayInTimeZone,
                  time: timeLabel,
                  students: rec.students,
                  courseSubject: courseTitle,
                  recordStatus: rec.recordStatus
                }
              });
            });
          });
        });

        activeDates.sort();

        if (bridge && typeof bridge.onXdfCrawlResult === 'function') {
          bridge.onXdfCrawlResult(JSON.stringify({
            ok: true,
            mode: 'crawl',
            loggedIn: true,
            startDate: startDate,
            endDate: endDate,
            activeDates: activeDates,
            lessons: lessons,
            domDays: [],
            calData: { totalDaysWithClasses: activeDates.length, totalLessons: lessons.length },
            dailyApiResponses: [],
            keepDialogOpen: false
          }));
        }
      } catch (err) {
        window.__xdfActiveRunKey = '';
        if (bridge && typeof bridge.onXdfCrawlResult === 'function') {
          bridge.onXdfCrawlResult(JSON.stringify({
            ok: false,
            mode: 'crawl',
            loggedIn: false,
            startDate: startDate,
            endDate: endDate,
            error: err && err.message ? err.message : String(err),
            keepDialogOpen: false
          }));
        }
      }
    })();
  } catch (outerErr) {
    if (window.TeachPortalBridge && typeof window.TeachPortalBridge.onXdfCrawlResult === 'function') {
      window.TeachPortalBridge.onXdfCrawlResult(JSON.stringify({
        ok: false,
        error: outerErr && outerErr.message ? outerErr.message : String(outerErr),
        keepDialogOpen: false
      }));
    }
  }
})();
