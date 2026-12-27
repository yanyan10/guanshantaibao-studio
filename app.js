(function () {
  const BASE_CATALOG = [
    ...(window.IP_CATALOG || []).map((item) => ({
      bizLine: "external_ip",
      ipSource: "七猫",
      isCustom: false,
      poster: `./posters/${item.id}.jpg`,
      ...item
    })),
    ...(window.OWNED_IP_CATALOG || []),
    ...(window.AD_TEST_CATALOG || [])
  ];
  const TEAM = window.TEAM_MEMBERS || [];
  const STAGES = window.WORKFLOW_STAGES || [];
  const BIZ_LINES = window.BUSINESS_LINES || [];
  const DEFAULT_DISPATCH = window.DEFAULT_DISPATCH || {};
  const STORAGE_KEY = "gstb_dispatch_v2";
  const CUSTOM_KEY = "gstb_custom_projects_v1";
  const DELIVERY_KEY = "gstb_deliveries_v1";
  const AUTH_KEY = "gstb_auth_user_v1";
  const SYNC_API = "/api/dispatch";
  const DIRECT_KV_URL = "https://kvdb.io/2yMY3yVAJGnNY7tzXLMStq/guanshantaibao_dispatch_v1";
  let useDirectKv = false;

  const AUTH_ACCOUNTS = [
    { id: "guanshan", name: "观山太保", short: "观", role: "producer", roleLabel: "制片人", pass: "gstb2026", gradient: "linear-gradient(135deg,#1a73e8,#8b5cf6)" },
    { id: "mudaoli", name: "穆道利", short: "穆", role: "member", roleLabel: "成员", pass: "mdl123", gradient: "linear-gradient(135deg,#d97706,#92400e)" },
    { id: "xunyangyang", name: "荀阳阳", short: "荀", role: "member", roleLabel: "成员", pass: "xyy123", gradient: "linear-gradient(135deg,#0284c7,#1e3a8a)" },
    { id: "panjixiang", name: "潘继翔", short: "潘", role: "member", roleLabel: "成员", pass: "pjx123", gradient: "linear-gradient(135deg,#059669,#064e3b)" },
    { id: "xujiahao", name: "徐嘉豪", short: "徐", role: "member", roleLabel: "成员", pass: "xjh123", gradient: "linear-gradient(135deg,#7c3aed,#4c1d95)" },
    { id: "guoxuerui", name: "郭学睿", short: "郭", role: "member", roleLabel: "成员", pass: "gxr123", gradient: "linear-gradient(135deg,#e11d48,#881337)" }
  ];

  const DEFAULT_DELIVERIES = [
    {
      id: "D122601",
      producer: "观山太保",
      title: "《凤鸣招亲》",
      bizType: "自有版权",
      submitDate: "12月26日",
      platforms: "抖音 / 视频号 / 拼多多 / 百家号 (全平台通用)",
      episodes: "80集",
      format: "通用 / 数字真人 (16:9横屏)",
      duration: "92分39秒",
      freeEps: "前8集免费",
      copyrightNote: "自有版权！！",
      member: "荀阳阳",
      budget: 1500,
      actualCost: 1370.31,
      deliveryUrl: "https://pan.baidu.com/s/18klhnBSWpWca3Q_QUoCBoQ?pwd=knrc",
      extractCode: "knrc",
      createdAt: 1798270620000,
      submittedBy: "荀阳阳"
    }
  ];
  let PREVIEWS = null;
  let cloudConfigured = false;
  let lastSyncedAt = 0;
  let syncSaveTimer = null;

  function loadLocal(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; }
    catch { return fallback; }
  }

  const state = {
    module: "catalog",
    bizLine: "all",
    ipSource: "all",
    track: "all",
    tag: "all",
    query: "",
    sort: "default",
    view: "grid",
    onlyStarred: false,
    stars: new Set(loadLocal("ip_vault_stars", [])),
    dispatch: { ...DEFAULT_DISPATCH, ...loadLocal(STORAGE_KEY, {}) },
    customProjects: loadLocal(CUSTOM_KEY, []),
    deliveries: loadLocal(DELIVERY_KEY, DEFAULT_DELIVERIES),
    currentUser: loadLocal(AUTH_KEY, null),
    deliveryMember: "all",
    deliveryBiz: "all",
    dlvFormBiz: "自有版权",
    dlvFormMember: "",
    activeId: null,
    drawerTab: "overview",
    readerFontSize: 16,
    weeklyMember: "all",
    weeklyBucket: "all"
  };

  function getAllProjects() {
    return [...BASE_CATALOG, ...state.customProjects];
  }

  function getBizLabel(item) {
    if (item.bizLine === "external_ip") return `${item.ipSource || "外部"}IP`;
    const b = BIZ_LINES.find((x) => x.id === item.bizLine);
    return b ? b.short : "项目";
  }

  const $ = (id) => document.getElementById(id);
  const gridView = $("gridView");
  const tableView = $("tableView");
  const tableBody = $("tableBody");
  const emptyState = $("emptyState");
  const searchInput = $("searchInput");
  const tagPills = $("tagPills");
  const bizPills = $("bizPills");
  const starFilterBtn = $("starFilterBtn");
  const starCount = $("starCount");
  const navTotalCount = $("navTotalCount");
  const navAssignedCount = $("navAssignedCount");
  const pageHeading = $("pageHeading");
  const pageMeta = $("pageMeta");
  const kanbanBoard = $("kanbanBoard");
  const teamGrid = $("teamGrid");
  const drawerOverlay = $("drawerOverlay");
  const detailDrawer = $("detailDrawer");
  const panelOverview = $("panelOverview");
  const panelReader = $("panelReader");
  const readerMeta = $("readerMeta");
  const readerContent = $("readerContent");
  const drawerFooter = $("drawerFooter");
  const toastEl = $("toast");
  const syncStatusBtn = $("syncStatusBtn");
  const syncStatusText = $("syncStatusText");
  const addModalOverlay = $("addModalOverlay");
  const addProjectForm = $("addProjectForm");
  const sortTrigger = $("sortTrigger");
  const sortMenu = $("sortMenu");
  const sortLabel = $("sortLabel");

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  function updateSyncBadge(mode, text) {
    if (!syncStatusBtn) return;
    syncStatusBtn.classList.remove("online", "pending", "saving");
    if (mode) syncStatusBtn.classList.add(mode);
    syncStatusText.textContent = text;
  }

  async function pullFromCloud(silent = true) {
    try {
      let data = null;
      if (!useDirectKv) {
        try {
          const res = await fetch(`${SYNC_API}?t=${Date.now()}`, { cache: "no-store" });
          const ct = res.headers.get("content-type") || "";
          if (res.ok && ct.includes("application/json")) {
            const parsed = await res.json();
            if (parsed && parsed.configured) data = parsed;
          }
        } catch {}
        if (!data) useDirectKv = true;
      }
      if (useDirectKv) {
        const res = await fetch(`${DIRECT_KV_URL}?t=${Date.now()}`, { cache: "no-store" });
        if (res.status === 404) {
          data = { configured: true, dispatch: {}, customProjects: [], deliveries: null, updatedAt: 0 };
        } else if (res.ok) {
          const parsed = await res.json();
          data = { configured: true, ...parsed };
        } else {
          throw new Error("KV HTTP " + res.status);
        }
      }
      if (!data || !data.configured) {
        cloudConfigured = false;
        updateSyncBadge("pending", "本地模式");
        return;
      }
      cloudConfigured = true;
      updateSyncBadge("online", "云端实时同步中");
      if (data.updatedAt && data.updatedAt > lastSyncedAt) {
        lastSyncedAt = data.updatedAt;
        state.dispatch = { ...DEFAULT_DISPATCH, ...(data.dispatch || {}) };
        state.customProjects = Array.isArray(data.customProjects) ? data.customProjects : [];
        if (Array.isArray(data.deliveries) && data.deliveries.length > 0) {
          state.deliveries = data.deliveries;
        } else if (Array.isArray(data.deliveries) && data.deliveries.length === 0 && state.deliveries.length === 0) {
          state.deliveries = DEFAULT_DELIVERIES;
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.dispatch));
        localStorage.setItem(CUSTOM_KEY, JSON.stringify(state.customProjects));
        localStorage.setItem(DELIVERY_KEY, JSON.stringify(state.deliveries));
        renderAll();
        if (!silent) showToast("已同步全员最新数据");
      } else if (!silent) {
        showToast("当前已是最新数据");
      }
    } catch {
      updateSyncBadge("pending", "本地模式");
    }
  }

  async function pushToCloud() {
    if (!cloudConfigured) return;
    updateSyncBadge("saving", "正在同步...");
    const payload = {
      dispatch: state.dispatch,
      customProjects: state.customProjects,
      deliveries: state.deliveries,
      updatedAt: Date.now(),
      updatedBy: state.currentUser ? state.currentUser.name : "team"
    };
    try {
      if (useDirectKv) {
        const res = await fetch(DIRECT_KV_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          lastSyncedAt = payload.updatedAt;
          updateSyncBadge("online", "已同步至云端");
          setTimeout(() => { if (cloudConfigured) updateSyncBadge("online", "云端实时同步中"); }, 1600);
        } else {
          updateSyncBadge("pending", "同步失败");
        }
        return;
      }
      const res = await fetch(`${SYNC_API}?t=${Date.now()}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.ok) {
        lastSyncedAt = data.updatedAt || Date.now();
        updateSyncBadge("online", "已同步至云端");
        setTimeout(() => { if (cloudConfigured) updateSyncBadge("online", "云端实时同步中"); }, 1600);
      } else {
        updateSyncBadge("pending", "同步失败");
      }
    } catch {
      updateSyncBadge("pending", "离线保存");
    }
  }

  function schedulePush() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.dispatch));
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(state.customProjects));
    localStorage.setItem(DELIVERY_KEY, JSON.stringify(state.deliveries));
    clearTimeout(syncSaveTimer);
    syncSaveTimer = setTimeout(() => pushToCloud(), 150);
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`已复制${label}`);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      showToast(`已复制${label}`);
    }
  }

  function getDispatch(id) {
    return state.dispatch[id] || { assignee: "", stage: "unassigned", deliveryUrl: "" };
  }

  function setDispatch(id, patch) {
    const cur = getDispatch(id);
    const next = { ...cur, ...patch };
    if (patch.assignee && cur.stage === "unassigned" && !patch.stage) next.stage = "scripting";
    if (patch.assignee === "" && !patch.stage) next.stage = "unassigned";
    state.dispatch[id] = next;
    renderAll();
    schedulePush();
  }

  function getStageObj(stageId) {
    return STAGES.find((s) => s.id === stageId) || STAGES[0];
  }
  function stageShort(stageId) {
    const s = getStageObj(stageId);
    return s.shortLabel || s.label;
  }

  function saveStars() {
    localStorage.setItem("ip_vault_stars", JSON.stringify([...state.stars]));
    starCount.textContent = state.stars.size;
  }

  function toggleStar(id, e) {
    if (e) e.stopPropagation();
    if (state.stars.has(id)) { state.stars.delete(id); showToast("已取消意向标记"); }
    else { state.stars.add(id); showToast("已标记意向"); }
    saveStars();
    renderAll();
  }

  function switchModule(mod) {
    state.module = mod;
    document.querySelectorAll(".side-item").forEach((b) => b.classList.toggle("active", b.dataset.module === mod));
    $("moduleCatalog").classList.toggle("hidden", mod !== "catalog");
    $("moduleBoard").classList.toggle("hidden", mod !== "board");
    $("moduleTeam").classList.toggle("hidden", mod !== "team");
    $("moduleDelivery").classList.toggle("hidden", mod !== "delivery");
    $("moduleWeekly").classList.toggle("hidden", mod !== "weekly");
    const titles = { catalog: "IP 文稿库", board: "下周排期看板", team: "人员派单", delivery: "交付面板", weekly: "上周产量复盘" };
    pageHeading.textContent = titles[mod] || "观山太保";
    renderAll();
  }

  function renderBizTree() {
    const all = getAllProjects();
    bizPills.innerHTML = BIZ_LINES.map((b) => {
      const cnt = b.id === "all" ? all.length : all.filter((p) => p.bizLine === b.id).length;
      const active = state.bizLine === b.id ? "active" : "";
      let subHtml = "";
      if (b.id === "external_ip") {
        const ext = all.filter((p) => p.bizLine === "external_ip");
        const subs = ["七猫", "阅文", "番茄"];
        subHtml = `<div class="biz-sub-list">
          ${subs.map((s) => {
            const sc = ext.filter((p) => p.ipSource === s).length;
            const subActive = state.bizLine === "external_ip" && state.ipSource === s ? "active" : "";
            return `<button class="biz-sub-item ${subActive}" data-ipsrc="${s}"><span>${s}</span><span>${sc}</span></button>`;
          }).join("")}
        </div>`;
      }
      return `
        <button class="biz-item ${active}" data-biz="${b.id}">
          <span class="stage-dot" style="background:${b.color}"></span>
          <span>${b.label}</span>
          <span class="side-count">${cnt}</span>
        </button>
        ${subHtml}
      `;
    }).join("");
  }

  const KEY_TAGS = ["全部", "家长里短", "产房离婚", "宅斗摆烂", "年代空间", "赶山打猎", "随军灵泉", "逃荒种田", "大明历史", "玄幻系统", "历史争霸"];
  function renderTagPills() {
    tagPills.innerHTML = KEY_TAGS.map((t, idx) => {
      const val = idx === 0 ? "all" : t;
      return `<button class="tag-pill ${state.tag === val ? "active" : ""}" data-tag="${val}">${t}</button>`;
    }).join("");
  }

  function getBizScopedProjects() {
    return getAllProjects().filter((item) => {
      if (state.bizLine !== "all" && item.bizLine !== state.bizLine) return false;
      if (state.bizLine === "external_ip" && state.ipSource !== "all" && item.ipSource !== state.ipSource) return false;
      return true;
    });
  }

  function getFiltered() {
    const q = state.query.trim().toLowerCase();
    let list = getBizScopedProjects().filter((item) => {
      const d = getDispatch(item.id);
      if (state.onlyStarred && !state.stars.has(item.id)) return false;
      if (state.track !== "all" && item.track !== state.track) return false;
      if (state.tag !== "all" && !(item.tags || []).includes(state.tag)) return false;
      if (q) {
        const hay = `${item.title} ${item.author || ""} ${item.copyrightId || ""} ${item.kicker || ""} ${(item.tags || []).join(" ")} ${item.pitch || ""} ${d.assignee} ${getBizLabel(item)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (state.sort === "words-asc") list = [...list].sort((a, b) => (a.words || 0) - (b.words || 0));
    else if (state.sort === "words-desc") list = [...list].sort((a, b) => (b.words || 0) - (a.words || 0));
    else list = [...list].sort((a, b) => (a.rank || 999) - (b.rank || 999));
    return list;
  }

  function renderAll() {
    renderBizTree();
    const all = getAllProjects();
    const scoped = getBizScopedProjects();
    const assigned = all.filter((i) => getDispatch(i.id).assignee).length;
    navTotalCount.textContent = all.length;
    navAssignedCount.textContent = assigned;
    const navDlvEl = $("navDeliveryCount");
    if (navDlvEl) navDlvEl.textContent = state.deliveries.length;
    renderSidebarAccount();
    const bizObj = BIZ_LINES.find((b) => b.id === state.bizLine);
    const scopeLabel = state.bizLine === "external_ip" && state.ipSource !== "all"
      ? `${state.ipSource} IP`
      : (bizObj ? bizObj.label : "全部业务");
    pageMeta.textContent = `${scopeLabel} · 共 ${scoped.length} 部 · 已派单 ${assigned} 部`;

    // Update dynamic track counts for current business line scope
    document.querySelectorAll("#trackTabs .track-tab").forEach((btn) => {
      const tr = btn.dataset.track;
      const cntEl = btn.querySelector(".cnt");
      if (cntEl) {
        cntEl.textContent = tr === "all" ? scoped.length : scoped.filter((p) => p.track === tr).length;
      }
    });

    if (state.module === "catalog") renderCatalog();
    else if (state.module === "board") renderKanban();
    else if (state.module === "team") renderTeam();
    else if (state.module === "delivery") renderDelivery();
    else if (state.module === "weekly") renderWeekly();
  }

  // ==================== ACCOUNT AUTH & DELIVERY CENTER ====================
  let selectedLoginId = AUTH_ACCOUNTS[0].id;

  function renderSidebarAccount() {
    const el = $("sidebarAccount");
    if (!el) return;
    const u = state.currentUser;
    if (!u) {
      el.innerHTML = `<button type="button" class="acc-login-btn" data-open-login="1">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>
        登录成员账号
      </button>`;
      return;
    }
    el.innerHTML = `
      <div class="acc-logged-card">
        <div class="acc-logged-left">
          <div class="avatar sm" style="background:${u.gradient}">${u.short}</div>
          <div style="min-width:0">
            <div class="acc-logged-name">${u.name}</div>
            <div class="acc-logged-sub">已登录 · ${u.role === "producer" ? "制片人权限" : "可提交交付"}</div>
          </div>
        </div>
        <button type="button" class="acc-logout-btn" data-logout="1">退出</button>
      </div>
    `;
  }

  function openLoginModal() {
    const grid = $("loginAccountGrid");
    if (state.currentUser) selectedLoginId = state.currentUser.id;
    grid.innerHTML = AUTH_ACCOUNTS.map((acc) => `
      <button type="button" class="login-acc-tile ${acc.id === selectedLoginId ? "active" : ""}" data-login-pick="${acc.id}">
        <div class="avatar sm" style="background:${acc.gradient}">${acc.short}</div>
        <div class="login-acc-name">${acc.name}</div>
        <div class="login-acc-role">${acc.roleLabel}</div>
      </button>
    `).join("");
    $("loginPasswordInput").value = "";
    $("loginErrorMsg").classList.add("hidden");
    $("loginModalOverlay").classList.remove("hidden");
    setTimeout(() => $("loginPasswordInput").focus(), 40);
  }

  function closeLoginModal() {
    $("loginModalOverlay").classList.add("hidden");
  }

  function parseDurationMinutes(str) {
    if (!str) return 0;
    const s = String(str).trim();
    const hMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:小时|时|h)/i);
    const mMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:分钟|分|m)/i);
    const secMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:秒|s)/i);
    if (hMatch || mMatch || secMatch) {
      return (hMatch ? parseFloat(hMatch[1]) * 60 : 0)
        + (mMatch ? parseFloat(mMatch[1]) : 0)
        + (secMatch ? parseFloat(secMatch[1]) / 60 : 0);
    }
    const num = parseFloat(s);
    return Number.isFinite(num) ? num : 0;
  }

  function fmtMoney(n) {
    const v = Number(n);
    if (!Number.isFinite(v) || v <= 0) return "未填";
    return "¥" + v.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function todayCnDate() {
    const now = new Date();
    return `${now.getMonth() + 1}月${now.getDate()}日`;
  }

  function buildWechatDeliveryText(d) {
    const lines = [
      `1. 制片人: ${d.producer || "观山太保"}`,
      `2. 剧名: ${d.title}`,
      `3. 提交时间: ${d.submitDate || todayCnDate()}`,
      `4. 发布账号`,
      `· ${d.platforms || "抖音 / 视频号 / 拼多多 / 百家号 (全平台通用)"}`,
      `5. 剧本基本信息`
    ];
    if (d.episodes) lines.push(`· 总集数: ${d.episodes}`);
    if (d.format) lines.push(`· ${d.format}`);
    if (d.duration) lines.push(`· 总时长: ${d.duration}`);
    if (d.freeEps) lines.push(d.freeEps);
    lines.push(`6. 版权备注: ${d.copyrightNote || d.bizType || "自有版权"}`);
    lines.push(`7. 制作人员: ${d.member}`);
    const budgetStr = d.budget > 0 ? `预算 ¥${Number(d.budget).toFixed(2)} / ` : "";
    const costStr = d.actualCost > 0 ? `实际花费 ¥${Number(d.actualCost).toFixed(2)}` : "";
    if (budgetStr || costStr) {
      const mins = parseDurationMinutes(d.duration);
      const unitStr = mins > 0 && d.actualCost > 0 ? `（约 ¥${(d.actualCost / mins).toFixed(2)}/分）` : "";
      lines.push(`8. 项目花费: ${budgetStr}${costStr}${unitStr}`);
    }
    if (d.deliveryUrl) {
      const cleanName = d.title.replace(/[《》]/g, "");
      lines.push(`通过网盘分享的文件: ${cleanName}`);
      lines.push(`链接: ${d.deliveryUrl}${d.extractCode ? ` 提取码: ${d.extractCode}` : ""}`);
    }
    return lines.join("\n");
  }

  function openDeliveryForm(editId = null) {
    if (!state.currentUser) {
      openLoginModal();
      showToast("请先登录成员账号后再提交交付单");
      return;
    }
    const card = $("deliveryFormCard");
    const dl = $("studioTitleDatalist");
    if (dl) {
      dl.innerHTML = getAllProjects().map((p) => `<option value="《${p.title.replace(/[《》]/g, "")}》"></option>`).join("");
    }
    const isProducer = state.currentUser.role === "producer";
    const existing = editId ? state.deliveries.find((x) => x.id === editId) : null;

    $("dlvEditId").value = existing ? existing.id : "";
    $("deliveryFormTitle").textContent = existing ? `编辑交付单 · ${existing.title}` : "提交标准交付单";
    $("dlvProducer").value = existing ? (existing.producer || "观山太保") : "观山太保";
    $("dlvTitle").value = existing ? existing.title : "";
    $("dlvSubmitDate").value = existing ? existing.submitDate : todayCnDate();
    $("dlvPlatforms").value = existing ? existing.platforms : "抖音 / 视频号 / 拼多多 / 百家号 (全平台通用)";
    $("dlvEpisodes").value = existing ? (existing.episodes || "") : "";
    $("dlvFormat").value = existing ? (existing.format || "通用 / 数字真人 (16:9横屏)") : "通用 / 数字真人 (16:9横屏)";
    $("dlvDuration").value = existing ? (existing.duration || "") : "";
    $("dlvFreeEps").value = existing ? (existing.freeEps || "") : "前8集免费";
    $("dlvCopyright").value = existing ? (existing.copyrightNote || "") : "自有版权！！";
    $("dlvBudget").value = existing && existing.budget ? existing.budget : "";
    $("dlvActualCost").value = existing && existing.actualCost ? existing.actualCost : "";
    $("dlvExtractCode").value = existing ? (existing.extractCode || "") : "";
    $("dlvUrl").value = existing ? (existing.deliveryUrl || "") : "";

    state.dlvFormBiz = existing ? (existing.bizType || "自有版权") : "自有版权";
    state.dlvFormMember = existing ? existing.member : (isProducer ? TEAM[0].name : state.currentUser.name);

    document.querySelectorAll("#dlvBizPills .choice-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.dlvBiz === state.dlvFormBiz);
    });

    const memberChoices = isProducer ? TEAM : TEAM.filter((m) => m.name === state.currentUser.name);
    $("dlvMemberPills").innerHTML = memberChoices.map((m) => `
      <button type="button" class="choice-pill ${m.name === state.dlvFormMember ? "active" : ""}" data-dlv-mem-pick="${m.name}">
        <span class="mini-av" style="background:${m.gradient}">${m.short}</span>${m.name}
      </button>
    `).join("");

    card.classList.remove("hidden");
    card.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function closeDeliveryForm() {
    $("deliveryFormCard").classList.add("hidden");
    $("dlvEditId").value = "";
  }

  function renderDelivery() {
    const list = state.deliveries || [];
    const totalBudget = list.reduce((s, d) => s + (Number(d.budget) || 0), 0);
    const totalCost = list.reduce((s, d) => s + (Number(d.actualCost) || 0), 0);
    const totalMins = list.reduce((s, d) => s + parseDurationMinutes(d.duration), 0);
    const avgUnit = totalMins > 0 && totalCost > 0 ? `¥${(totalCost / totalMins).toFixed(2)} / 分` : "待统计";

    pageMeta.textContent = `已交付 ${list.length} 部 · 累计实际花费 ${fmtMoney(totalCost)} · 成员登录后可实时提报`;

    $("deliveryKpiGrid").innerHTML = `
      <div class="wk-kpi"><span class="wk-kpi-label">已提交交付单</span><span class="wk-kpi-val">${list.length} 部</span><span class="wk-kpi-sub">含长剧正片 / 投测 / 海外交付</span></div>
      <div class="wk-kpi"><span class="wk-kpi-label">累计项目预算</span><span class="wk-kpi-val">${fmtMoney(totalBudget)}</span><span class="wk-kpi-sub">单部预算汇总</span></div>
      <div class="wk-kpi"><span class="wk-kpi-label">累计实际花费</span><span class="wk-kpi-val" style="color:var(--accent-deep)">${fmtMoney(totalCost)}</span><span class="wk-kpi-sub">${totalBudget > 0 ? (totalCost <= totalBudget ? `较预算结余 ${fmtMoney(totalBudget - totalCost)}` : `超预算 ${fmtMoney(totalCost - totalBudget)}`) : "实时核算"}</span></div>
      <div class="wk-kpi"><span class="wk-kpi-label">综合单分钟成本</span><span class="wk-kpi-val" style="color:var(--emerald)">${avgUnit}</span><span class="wk-kpi-sub">累计成片 ${totalMins.toFixed(1)} 分钟</span></div>
    `;

    const u = state.currentUser;
    $("deliveryAuthBar").innerHTML = u
      ? `
        <div class="delivery-auth-left">
          <div class="avatar sm" style="background:${u.gradient}">${u.short}</div>
          <div>
            <div class="delivery-auth-title">当前已登录：${u.name}</div>
            <div class="delivery-auth-sub">${u.role === "producer" ? "制片人权限 · 可查看、编辑与管理全组所有交付单及预算" : "成员权限 · 可提交本人交付单、填写预算花费并一键生成群报备文案"}</div>
          </div>
        </div>
        <div class="delivery-auth-actions">
          <button type="button" class="btn-primary-sm" data-open-dlv-form="1">+ 提交新交付单</button>
          <button type="button" class="btn-ghost-sm" data-open-login="1">切换账号</button>
        </div>
      `
      : `
        <div class="delivery-auth-left">
          <div class="avatar sm" style="background:linear-gradient(135deg,#64748b,#334155)">登</div>
          <div>
            <div class="delivery-auth-title">请先登录成员账号，再填写和提交交付单</div>
            <div class="delivery-auth-sub">支持 观山太保、穆道利、荀阳阳、潘继翔、徐嘉豪、郭学睿 账号登录</div>
          </div>
        </div>
        <div class="delivery-auth-actions">
          <button type="button" class="btn-primary-sm" data-open-login="1">立即登录成员账号</button>
        </div>
      `;

    const members = ["all", ...TEAM.map((m) => m.name)];
    $("deliveryMemberTabs").innerHTML = members.map((name) => {
      const cnt = name === "all" ? list.length : list.filter((x) => x.member === name).length;
      return `<button class="track-tab ${state.deliveryMember === name ? "active" : ""}" data-dlv-filter-mem="${name}">${name === "all" ? `全部交付 (${cnt})` : `${name} (${cnt})`}</button>`;
    }).join("");

    const bizTypes = ["all", "自有版权", "外部版权", "投测剧", "海外剧"];
    $("deliveryBizTabs").innerHTML = bizTypes.map((b) => `
      <button class="tag-pill ${state.deliveryBiz === b ? "active" : ""}" data-dlv-filter-biz="${b}">${b === "all" ? "全部类型" : b}</button>
    `).join("");

    const q = state.query.trim().toLowerCase();
    const filtered = list.filter((d) => {
      if (state.deliveryMember !== "all" && d.member !== state.deliveryMember) return false;
      if (state.deliveryBiz !== "all" && d.bizType !== state.deliveryBiz) return false;
      if (q && !`${d.title} ${d.member} ${d.bizType} ${d.copyrightNote} ${d.platforms}`.toLowerCase().includes(q)) return false;
      return true;
    });

    $("deliveryList").innerHTML = filtered.length === 0
      ? `<div class="empty-state" style="grid-column:1/-1"><p>当前筛选下暂无交付单</p></div>`
      : filtered.map((d) => {
          const mins = parseDurationMinutes(d.duration);
          const unitCost = mins > 0 && d.actualCost > 0 ? `¥${(d.actualCost / mins).toFixed(2)}/分` : "—";
          const overBudget = d.budget > 0 && d.actualCost > d.budget;
          const canEdit = u && (u.role === "producer" || u.name === d.member || u.name === d.submittedBy);
          const safeUrl = (d.deliveryUrl || "").replace(/"/g, "&quot;");
          return `
            <article class="dlv-card">
              <div class="dlv-head">
                <div class="dlv-title-wrap">
                  <div class="dlv-badges">
                    <span class="chip-biz">${d.bizType || "正片交付"}</span>
                    <span class="chip-assignee">制作：${d.member}</span>
                    <span class="chip-muted">提交：${d.submitDate || "-"}</span>
                  </div>
                  <h3 class="dlv-title">${d.title}</h3>
                  <div class="dlv-meta-line">制片人：${d.producer || "观山太保"} · ${d.format || "标准成片"}</div>
                </div>
              </div>

              <div class="dlv-budget-strip">
                <div>
                  <div class="dlv-stat-k">项目预算</div>
                  <div class="dlv-stat-v">${d.budget > 0 ? fmtMoney(d.budget) : "未设预算"}</div>
                </div>
                <div>
                  <div class="dlv-stat-k">实际花费</div>
                  <div class="dlv-stat-v ${overBudget ? "over" : "accent"}">${fmtMoney(d.actualCost)}</div>
                </div>
                <div>
                  <div class="dlv-stat-k">单分钟成本</div>
                  <div class="dlv-stat-v good">${unitCost}</div>
                </div>
              </div>

              <div class="dlv-spec-grid">
                <div class="dlv-spec-item"><span class="dlv-spec-k">总集数 / 免费集数</span><span class="dlv-spec-v">${d.episodes || "-"} · ${d.freeEps || "-"}</span></div>
                <div class="dlv-spec-item"><span class="dlv-spec-k">成片总时长</span><span class="dlv-spec-v">${d.duration || "-"}</span></div>
                <div class="dlv-spec-item full"><span class="dlv-spec-k">发布账号 / 平台</span><span class="dlv-spec-v">${d.platforms || "-"}</span></div>
                <div class="dlv-spec-item full"><span class="dlv-spec-k">版权备注</span><span class="dlv-spec-v">${d.copyrightNote || "-"}</span></div>
              </div>

              ${d.deliveryUrl ? `
                <div class="dlv-link-box">
                  <div class="dlv-link-info">
                    <a class="dlv-link-url" href="${safeUrl}" target="_blank" rel="noopener">↗ ${d.deliveryUrl}</a>
                  </div>
                  ${d.extractCode ? `<button type="button" class="dlv-code-chip" data-copy-code="${d.extractCode}">提取码：${d.extractCode}</button>` : ""}
                </div>
              ` : ""}

              <div class="dlv-actions">
                <button type="button" class="btn-primary-sm" data-copy-dlv="${d.id}">复制群报备文案</button>
                <div class="dlv-actions-right">
                  ${canEdit ? `<button type="button" class="btn-ghost-sm" data-edit-dlv="${d.id}">编辑</button>` : ""}
                  ${canEdit ? `<button type="button" class="btn-ghost-sm" style="color:var(--rose)" data-del-dlv="${d.id}">删除</button>` : ""}
                </div>
              </div>
            </article>
          `;
        }).join("");
  }

  function renderWeekly() {
    const wr = window.WEEKLY_REPORT;
    if (!wr) return;
    pageMeta.textContent = `统计周期 ${wr.period} · 总成片 ${wr.totalMinutes} 分钟（${wr.totalHours}）`;

    $("weeklyKpiGrid").innerHTML = `
      <div class="wk-kpi"><span class="wk-kpi-label">全组总净时长（4人）</span><span class="wk-kpi-val">${wr.totalMinutes} 分钟</span><span class="wk-kpi-sub">约 ${wr.totalHours}</span></div>
      <div class="wk-kpi"><span class="wk-kpi-label">完成项目总数</span><span class="wk-kpi-val">${wr.totalProjects} 部</span><span class="wk-kpi-sub">84部完整明细 + 徐嘉豪 771 集</span></div>
      <div class="wk-kpi"><span class="wk-kpi-label">已核对总花费（3人）</span><span class="wk-kpi-val" style="color:var(--accent-deep)">${wr.verifiedCost}</span><span class="wk-kpi-sub">综合均价 ${wr.avgUnitCost}</span></div>
      <div class="wk-kpi"><span class="wk-kpi-label">单分钟成本最优</span><span class="wk-kpi-val" style="color:var(--emerald)">¥8.20 / 分</span><span class="wk-kpi-sub">穆道利 · 907.11 分钟</span></div>
    `;

    $("weeklyMemberGrid").innerHTML = wr.members.map((m) => `
      <div class="wk-mem-card ${state.weeklyMember === m.name ? "active" : ""}" data-wk-mem="${m.name}">
        <div class="wk-mem-top">
          <div class="wk-mem-id">
            <div class="avatar sm" style="background:${m.gradient}">${m.short}</div>
            <div>
              <div class="wk-mem-name">${m.name}</div>
              <div class="wk-mem-hours">${m.hoursText}</div>
            </div>
          </div>
          <span class="chip-biz">${m.projects} 部</span>
        </div>
        <div class="wk-mem-nums">
          <div><div class="wk-num-k">净时长</div><div class="wk-num-v">${m.minutes} 分</div></div>
          <div><div class="wk-num-k">合计花费</div><div class="wk-num-v">${m.cost}</div></div>
        </div>
        <div class="wk-mem-break">${m.breakdown}${m.note ? ` · ${m.note}` : ""}</div>
      </div>
    `).join("");

    const memList = ["all", "荀阳阳", "穆道利", "潘继翔", "徐嘉豪"];
    $("weeklyMemberTabs").innerHTML = memList.map((name) => {
      const cnt = name === "all" ? wr.items.length : wr.items.filter((i) => i.member === name).length;
      const label = name === "all" ? `全部明细 (${cnt})` : `${name} (${cnt})`;
      return `<button class="track-tab ${state.weeklyMember === name ? "active" : ""}" data-wk-mem="${name}">${label}</button>`;
    }).join("");

    const buckets = ["all", "中文正片", "英文出海", "3D漫剧", "投测短片"];
    $("weeklyBucketTabs").innerHTML = buckets.map((b) => {
      const label = b === "all" ? "全部板块" : b;
      return `<button class="tag-pill ${state.weeklyBucket === b ? "active" : ""}" data-wk-bucket="${b}">${label}</button>`;
    }).join("");

    const q = state.query.trim().toLowerCase();
    const filtered = wr.items.filter((i) => {
      if (state.weeklyMember !== "all" && i.member !== state.weeklyMember) return false;
      if (state.weeklyBucket !== "all" && i.bucket !== state.weeklyBucket) return false;
      if (q && !`${i.title} ${i.member} ${i.bucket} ${i.spec}`.toLowerCase().includes(q)) return false;
      return true;
    });

    $("weeklyTableMeta").textContent = state.weeklyMember === "徐嘉豪"
      ? "徐嘉豪上周正片合计 896.33 分钟（14小时56分20秒 · 共 771 集 · 均集 69.7 秒），具体剧名与投测明细待周一补齐"
      : `当前展示 ${filtered.length} 部已完成作品（统计周期 ${wr.period}）`;

    $("weeklyTableBody").innerHTML = filtered.length === 0
      ? `<tr><td colspan="7" style="text-align:center;padding:36px;color:var(--text-muted)">${state.weeklyMember === "徐嘉豪" ? "徐嘉豪上周共完成 771 集 / 896.33 分钟（14小时56分20秒），明细表待周一补齐" : "暂无匹配作品"}</td></tr>`
      : filtered.map((it, idx) => `
          <tr>
            <td><strong>${idx + 1}</strong></td>
            <td><span class="chip-muted">${it.member}</span></td>
            <td><span class="chip-biz">${it.bucket}</span></td>
            <td><div class="td-title">${it.title}</div><div class="td-sub">${it.spec}</div></td>
            <td><strong>${it.duration}</strong></td>
            <td>${it.cost}</td>
            <td><strong>${it.unitCost}</strong></td>
          </tr>
        `).join("");
  }

  function renderCatalog() {
    const items = getFiltered();
    if (items.length === 0) {
      gridView.classList.add("hidden");
      tableView.classList.add("hidden");
      emptyState.classList.remove("hidden");
      return;
    }
    emptyState.classList.add("hidden");
    if (state.view === "grid") {
      gridView.classList.remove("hidden");
      tableView.classList.add("hidden");
      renderGrid(items);
    } else {
      gridView.classList.add("hidden");
      tableView.classList.remove("hidden");
      renderTable(items);
    }
  }

  function renderGrid(items) {
    gridView.innerHTML = items.map((item) => {
      const starred = state.stars.has(item.id);
      const d = getDispatch(item.id);
      const assigneeTag = d.assignee
        ? `<span class="glass-tag assignee">${d.assignee} · ${stageShort(d.stage)}</span>`
        : "";
      const compHtml = item.complianceLevel === "warn"
        ? `<span class="compliance-dot warn">● 首章轻脱敏</span>`
        : `<span class="compliance-dot safe">● 合规极佳</span>`;

      const isMdScript = item.docxPath && item.docxPath.endsWith(".md");
      const primaryBtn = item.docxPath
        ? `<a class="btn-dl" href="${item.docxPath}" download="${item.docxName}" onclick="event.stopPropagation()">${isMdScript ? "下载剧本" : "下载文稿"}</a>`
        : (d.deliveryUrl
            ? `<a class="btn-dl" href="${d.deliveryUrl}" target="_blank" rel="noopener" onclick="event.stopPropagation()">打开交付链接</a>`
            : `<button class="btn-dl" data-open="${item.id}">派单 / 管理</button>`);
      const readBtn = item.docxPath ? `<button class="btn-ghost" data-read="${item.id}">${isMdScript ? "读剧本" : "试读"}</button>` : "";
      const extraBtn = d.deliveryUrl && item.docxPath
        ? `<a class="btn-ghost" style="color:var(--accent-deep)" href="${d.deliveryUrl}" target="_blank" rel="noopener" onclick="event.stopPropagation()">交付</a>`
        : (item.copyrightId ? `<button class="btn-ghost" data-copy-id="${item.copyrightId}" title="复制版权ID">ID</button>` : "");

      const posterUrl = item.poster || "./posters/08.jpg";

      return `
        <article class="ip-card" data-open="${item.id}">
          <div class="card-poster-wrap">
            <img class="card-poster-img" src="${posterUrl}" alt="${item.title}" loading="lazy" />
            <div class="card-poster-scrim"></div>
            <div class="card-poster-top">
              <div class="card-badges">
                <span class="glass-tag accent">${getBizLabel(item)}</span>
                ${item.wordsLabel || item.words ? `<span class="glass-tag">${item.wordsLabel || (item.words + "万字")}</span>` : ""}
              </div>
              <button class="poster-star ${starred ? "starred" : ""}" data-star="${item.id}" title="标记意向">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                </svg>
              </button>
            </div>
            <div class="card-poster-bottom">
              <span class="glass-tag">#${item.id} · ${item.trackLabel}</span>
              ${assigneeTag}
            </div>
          </div>

          <div class="card-inner">
            <div class="card-title-group">
              <h3 class="card-title">${item.title}</h3>
            </div>

            <p class="card-pitch">${item.pitch || "点击查看详情、派单与交付链接"}</p>

            <div class="card-footer-meta">
              <span>${item.author || "内部项目"}</span>
              ${compHtml}
            </div>

            <div class="card-actions">
              ${primaryBtn}
              ${readBtn}
              ${extraBtn}
            </div>
          </div>
        </article>
      `;
    }).join("");
  }

  function renderTable(items) {
    tableBody.innerHTML = items.map((item) => {
      const d = getDispatch(item.id);
      const deliveryCell = d.deliveryUrl
        ? `<a class="delivery-link-btn" href="${d.deliveryUrl}" target="_blank" rel="noopener" onclick="event.stopPropagation()">打开链接</a>`
        : `<span class="td-sub">未填写</span>`;
      return `
        <tr data-open="${item.id}">
          <td><strong>#${item.id}</strong></td>
          <td>
            <div class="td-title">${item.title}</div>
            <div class="td-sub">${getBizLabel(item)} · ${item.trackLabel}</div>
          </td>
          <td>${d.assignee ? `<span class="chip-assignee">${d.assignee} · ${stageShort(d.stage)}</span>` : `<span class="chip-muted">待派单</span>`}</td>
          <td>${deliveryCell}</td>
          <td>${item.copyrightId ? `<button class="id-chip" data-copy-id="${item.copyrightId}">${item.copyrightId}</button>` : `<span class="td-sub">-</span>`}</td>
          <td>${item.wordsLabel || (item.words ? item.words + "万" : "-")}</td>
          <td style="text-align:right;white-space:nowrap;">
            ${item.docxPath ? `<button class="btn-ghost" style="height:28px;margin-right:6px" data-read="${item.id}">试读</button><a class="btn-ghost" style="height:28px;color:var(--accent);border-color:var(--accent-border)" href="${item.docxPath}" download="${item.docxName}" onclick="event.stopPropagation()">下载</a>` : `<button class="btn-ghost" style="height:28px" data-open="${item.id}">管理</button>`}
          </td>
        </tr>
      `;
    }).join("");
  }

  function assigneeOptionsHtml(selected) {
    return `<option value="">未派单</option>` + TEAM.map((m) =>
      `<option value="${m.name}" ${m.name === selected ? "selected" : ""}>${m.name}</option>`
    ).join("");
  }

  function stageOptionsHtml(selected) {
    return STAGES.map((s) =>
      `<option value="${s.id}" ${s.id === selected ? "selected" : ""}>${s.shortLabel || s.label}</option>`
    ).join("");
  }

  function renderKanban() {
    const scoped = getBizScopedProjects();
    const bizColorMap = { external_ip: "#f59e0b", owned_ip: "#8b5cf6", ad_test: "#ec4899", overseas: "#06b6d4" };
    kanbanBoard.innerHTML = STAGES.map((st, stIdx) => {
      const colItems = scoped.filter((item) => getDispatch(item.id).stage === st.id);
      const nextStage = STAGES[stIdx + 1];
      return `
        <div class="kanban-col">
          <div class="kanban-col-head">
            <span class="kanban-col-title">
              <span class="stage-dot" style="background:${st.color}"></span>
              ${st.shortLabel || st.label}
            </span>
            <span class="kanban-count">${colItems.length}</span>
          </div>
          <div class="kanban-list">
            ${colItems.length === 0
              ? `<div class="kanban-empty">暂无剧目</div>`
              : colItems.map((item) => {
                  const d = getDispatch(item.id);
                  const mem = d.assignee ? TEAM.find((m) => m.name === d.assignee) : null;
                  const dotColor = bizColorMap[item.bizLine] || "#64748b";
                  const cleanTitle = item.title;
                  return `
                    <div class="k-card" data-open="${item.id}">
                      <div class="k-card-title" title="${cleanTitle}">${cleanTitle}</div>
                      <div class="k-card-foot">
                        <span class="k-biz-pill"><span class="k-biz-dot" style="background:${dotColor}"></span>${getBizLabel(item)}</span>
                        <div class="k-foot-right">
                          ${mem
                            ? `<span class="k-mem-pill"><span class="k-mem-av" style="background:${mem.gradient}">${mem.short}</span>${mem.name}</span>`
                            : `<span class="k-unassigned">待指派</span>`}
                          ${d.deliveryUrl
                            ? `<a class="k-icon-btn" href="${d.deliveryUrl}" target="_blank" rel="noopener" title="打开交付链接" onclick="event.stopPropagation()">↗</a>`
                            : ""}
                          ${nextStage
                            ? `<button type="button" class="k-icon-btn" data-quick-stage="${item.id}:${nextStage.id}" title="推进到：${nextStage.shortLabel || nextStage.label}" onclick="event.stopPropagation()">→</button>`
                            : ""}
                        </div>
                      </div>
                    </div>
                  `;
                }).join("")}
          </div>
        </div>
      `;
    }).join("");
  }

  function renderTeam() {
    const scoped = getBizScopedProjects();
    const bizOrder = BIZ_LINES.filter((b) => b.id !== "all");
    teamGrid.innerHTML = TEAM.map((m) => {
      const myBooks = scoped.filter((i) => getDispatch(i.id).assignee === m.name);
      const groupsHtml = bizOrder.map((b) => {
        const groupBooks = myBooks.filter((item) => item.bizLine === b.id);
        if (groupBooks.length === 0) return "";
        return `
          <div class="member-biz-group">
            <div class="member-biz-head">
              <span class="member-biz-label">
                <span class="stage-dot" style="background:${b.color}"></span>
                ${b.label}
              </span>
              <span>${groupBooks.length} 部</span>
            </div>
            ${groupBooks.map((item) => {
              const d = getDispatch(item.id);
              const posterUrl = item.poster || "./posters/08.jpg";
              return `
                <div class="member-task-item" data-open="${item.id}">
                  <div class="mt-thumb"><img src="${posterUrl}" alt="" /></div>
                  <div class="mt-left" style="flex:1">
                    <div class="mt-title">${item.title}</div>
                    <div class="mt-sub">${item.ipSource ? item.ipSource + " · " : ""}${d.deliveryUrl ? "已挂交付链接" : "待挂交付链接"}</div>
                  </div>
                  <span class="chip-biz">${stageShort(d.stage)}</span>
                </div>
              `;
            }).join("")}
          </div>
        `;
      }).join("");

      return `
        <div class="member-card">
          <div class="member-head">
            <div class="member-id">
              <div class="avatar" style="background:${m.gradient}">${m.short}</div>
              <div class="member-name">${m.name}</div>
            </div>
            <span class="load-pill ${myBooks.length > 0 ? "busy" : ""}">负责 ${myBooks.length} 部</span>
          </div>

          <div class="member-tasks">
            ${myBooks.length === 0
              ? `<div class="member-empty">暂未派单 · 点击下方按钮从海报库一键派单</div>`
              : groupsHtml}
          </div>

          <div class="member-quick-add">
            <button class="btn-assign-open" data-open-assign="${m.name}">
              + 给 ${m.name} 指派剧目
            </button>
          </div>
        </div>
      `;
    }).join("");
  }

  // Visual Assignment Picker Modal (Zero Native Select!)
  let activeAssignMember = null;
  function openAssignModal(memberName) {
    const m = TEAM.find((x) => x.name === memberName);
    if (!m) return;
    activeAssignMember = memberName;
    const av = $("assignModalAvatar");
    av.textContent = m.short;
    av.style.background = m.gradient;
    $("assignModalTitle").textContent = `给 ${m.name} 指派剧目`;
    renderAssignModalList();
    $("assignModalOverlay").classList.remove("hidden");
  }
  function renderAssignModalList() {
    if (!activeAssignMember) return;
    const scoped = getBizScopedProjects();
    $("assignModalList").innerHTML = scoped.map((b) => {
      const d = getDispatch(b.id);
      const isMine = d.assignee === activeAssignMember;
      const other = d.assignee && !isMine ? `当前由 ${d.assignee} 负责` : (isMine ? `已指派给 ${activeAssignMember}` : "待派单");
      return `
        <div class="assign-row ${isMine ? "selected" : ""}" data-toggle-assign="${b.id}">
          <div class="assign-thumb"><img src="${b.poster || "./posters/08.jpg"}" alt="" /></div>
          <div class="assign-info">
            <div class="assign-title">#${b.id} ${b.title}</div>
            <div class="assign-meta">${getBizLabel(b)} · ${b.trackLabel} · ${other}</div>
          </div>
          <div class="assign-check">${isMine ? "✓" : ""}</div>
        </div>
      `;
    }).join("");
  }
  function closeAssignModal() {
    $("assignModalOverlay").classList.add("hidden");
    activeAssignMember = null;
  }

  function buildDispatchSummaryText() {
    const all = getBizScopedProjects();
    const lines = ["【观山太保 · 全业务派单总表】"];
    TEAM.forEach((m) => {
      const books = all.filter((i) => getDispatch(i.id).assignee === m.name);
      if (books.length > 0) {
        const list = books.map((b) => {
          const d = getDispatch(b.id);
          return `[${getBizLabel(b)}]《${b.title}》(${stageShort(d.stage)}${d.deliveryUrl ? "｜" + d.deliveryUrl : ""})`;
        }).join("、");
        lines.push(`• ${m.name}：${list}`);
      } else {
        lines.push(`• ${m.name}：待分配`);
      }
    });
    return lines.join("\n");
  }

  // Drawer Logic
  async function loadPreviews() {
    if (PREVIEWS) return PREVIEWS;
    try { const res = await fetch("./previews.json"); PREVIEWS = await res.json(); }
    catch { PREVIEWS = {}; }
    return PREVIEWS;
  }

  function switchDrawerTab(tab) {
    state.drawerTab = tab;
    document.querySelectorAll(".drawer-tab").forEach((b) => b.classList.toggle("active", b.dataset.dtab === tab));
    panelOverview.classList.toggle("hidden", tab !== "overview");
    panelReader.classList.toggle("hidden", tab !== "reader");
    $("drawerBody").scrollTop = 0;
    if (tab === "reader" && state.activeId) renderReader(state.activeId);
  }

  async function renderReader(id) {
    const item = getAllProjects().find((x) => x.id === id);
    if (!item) return;
    if (!item.docxPath) {
      readerMeta.textContent = "自定义项目暂无内置原著试读，请通过上方交付链接查看。";
      readerContent.innerHTML = "";
      return;
    }
    readerMeta.textContent = "正在加载原著开篇试读...";
    readerContent.innerHTML = "";
    const data = await loadPreviews();
    const entry = data[id];
    if (!entry || !entry.previewLines) { readerMeta.textContent = "请点击下方按钮下载完整 Word 文稿"; return; }
    const isFullScript = item.docxPath && item.docxPath.endsWith(".md");
    readerMeta.textContent = `${entry.fileName} · ${entry.sizeKB} KB（${isFullScript ? "完整成品剧本 · 共 " + entry.previewLines.length + " 段" : "前 " + entry.previewLines.length + " 段试读"}）`;
    readerContent.style.fontSize = `${state.readerFontSize}px`;
    readerContent.innerHTML = entry.previewLines.map((line) => {
      const isHeading = /^(第[一二三四五六七八九十百千万0-9]+[章回节]|楔子|序章|#\s|\d+-\d+\s)/.test(line) && line.length < 60;
      const clean = line.replace(/^#\s+/, "");
      const safe = clean.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      return `<p class="${isHeading ? "ch-heading" : ""}">${safe}</p>`;
    }).join("");
  }

  function openDrawer(id, tab = "overview") {
    const item = getAllProjects().find((x) => x.id === id);
    if (!item) return;
    state.activeId = id;
    const d = getDispatch(id);

    panelOverview.innerHTML = `
      <div class="drawer-poster">
        <img src="${item.poster || "./posters/08.jpg"}" alt="${item.title}" />
      </div>

      <div class="drawer-title-block">
        <div class="card-badges">
          <span class="chip-biz">${getBizLabel(item)}</span>
          ${item.level ? `<span class="chip-muted">${item.level}</span>` : ""}
          ${item.wordsLabel || item.words ? `<span class="chip-muted">${item.wordsLabel || (item.words + "万字")}</span>` : ""}
          ${item.share ? `<span class="chip-muted">${item.share} 分成</span>` : ""}
        </div>
        <h2 id="drawerTitle">${item.title}</h2>
        <div class="drawer-sub">${item.author ? `作者：${item.author} · ` : ""}${item.source || item.trackLabel}${item.copyrightId ? ` · ID：${item.copyrightId}` : ""}</div>
      </div>

      <div class="dispatch-panel">
        <h4>制片派单、阶段与交付链接（点选即同步全员）</h4>
        <div class="dispatch-field">
          <label>负责人</label>
          <div class="pill-selector">
            <button type="button" class="choice-pill ${!d.assignee ? "active" : ""}" data-pill-assign="${item.id}:">待派单</button>
            ${TEAM.map((m) => `
              <button type="button" class="choice-pill ${d.assignee === m.name ? "active" : ""}" data-pill-assign="${item.id}:${m.name}">
                <span class="mini-av" style="background:${m.gradient}">${m.short}</span>${m.name}
              </button>
            `).join("")}
          </div>
        </div>
        <div class="dispatch-field">
          <label>当前阶段</label>
          <div class="pill-selector">
            ${STAGES.map((s) => `
              <button type="button" class="choice-pill ${d.stage === s.id ? "active" : ""}" data-pill-stage="${item.id}:${s.id}">${s.shortLabel || s.label}</button>
            `).join("")}
          </div>
        </div>
        <div class="dispatch-field">
          <label>交付 / 交互链接（飞书剧本 / 预览 / 网盘）</label>
          <div class="delivery-link-row">
            <input id="drawerDeliveryInput" class="field-input" type="url" placeholder="粘贴 https:// 交付链接..." value="${(d.deliveryUrl || "").replace(/"/g, "&quot;")}" />
            <button id="saveDeliveryBtn" class="btn-ghost-sm" style="height:36px;white-space:nowrap">保存</button>
            ${d.deliveryUrl ? `<a class="delivery-link-btn" style="height:36px" href="${d.deliveryUrl}" target="_blank" rel="noopener">↗ 打开</a>` : ""}
          </div>
        </div>
      </div>

      ${item.complianceText ? `<div class="compliance-box ${item.complianceLevel || "safe"}"><span>${item.complianceLevel === "warn" ? "⚠" : "✓"}</span><div>${item.complianceText}</div></div>` : ""}
      ${item.benchmark ? `<div class="info-block"><h4>大盘对标</h4><p>${item.benchmark}</p></div>` : ""}
      <div class="info-block"><h4>核心卖点 / 备注</h4><p>${item.pitch || "暂无备注"}</p></div>
      ${item.hook ? `<div class="info-block"><h4>第 1 章开篇钩子</h4><p>${item.hook}</p></div>` : ""}
      ${item.first5 ? `<div class="info-block"><h4>前 5 章节奏</h4><ul class="chapter-timeline">${item.first5.map((ch, i) => `<li><span class="ch-num">${i + 1}</span><span>${ch}</span></li>`).join("")}</ul></div>` : ""}
    `;

    $("saveDeliveryBtn").onclick = () => {
      const val = $("drawerDeliveryInput").value.trim();
      setDispatch(item.id, { deliveryUrl: val });
      showToast(val ? "已保存并同步交付链接" : "已清空交付链接");
      openDrawer(item.id, "overview");
    };

    const isMdFooter = item.docxPath && item.docxPath.endsWith(".md");
    drawerFooter.innerHTML = item.docxPath
      ? `<a class="btn-primary" style="flex:1" href="${item.docxPath}" download="${item.docxName}">${isMdFooter ? "下载完整剧本（.md）" : "下载完整 Word 文稿（.docx）"}</a>
         ${item.copyrightId ? `<button class="btn-ghost-sm" id="drawerCopyIdBtn">复制 ID</button>` : ""}
         ${item.baiduUrl ? `<a class="btn-ghost-sm" href="${item.baiduUrl}" target="_blank" rel="noopener">百家号原页 ↗</a>` : ""}`
      : `${d.deliveryUrl ? `<a class="btn-primary" style="flex:1" href="${d.deliveryUrl}" target="_blank" rel="noopener">打开交付 / 交互链接</a>` : `<span style="flex:1;font-size:12px;color:var(--text-muted)">可在上方粘贴交付链接</span>`}
         ${item.isCustom ? `<button class="btn-ghost-sm" id="deleteCustomBtn" style="color:var(--rose);border-color:rgba(251,113,133,0.4)">删除</button>` : ""}`;

    if ($("drawerCopyIdBtn")) $("drawerCopyIdBtn").onclick = () => copyText(item.copyrightId, "版权 ID");
    if ($("deleteCustomBtn")) {
      $("deleteCustomBtn").onclick = () => {
        state.customProjects = state.customProjects.filter((p) => p.id !== item.id);
        delete state.dispatch[item.id];
        closeDrawer();
        renderAll();
        schedulePush();
        showToast("已删除项目并同步云端");
      };
    }

    drawerOverlay.classList.remove("hidden");
    requestAnimationFrame(() => {
      drawerOverlay.classList.add("open");
      detailDrawer.classList.add("open");
    });
    document.body.style.overflow = "hidden";
    switchDrawerTab(tab);
  }

  function closeDrawer() {
    drawerOverlay.classList.remove("open");
    detailDrawer.classList.remove("open");
    document.body.style.overflow = "";
    setTimeout(() => drawerOverlay.classList.add("hidden"), 220);
  }

  // Custom Sort Dropdown
  sortTrigger.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = !sortMenu.classList.contains("hidden");
    sortMenu.classList.toggle("hidden", isOpen);
    sortTrigger.setAttribute("aria-expanded", String(!isOpen));
  });
  sortMenu.addEventListener("click", (e) => {
    const item = e.target.closest(".dropdown-item");
    if (!item) return;
    state.sort = item.dataset.sort;
    sortLabel.textContent = item.dataset.sort === "default" ? "推荐序" : item.dataset.sort === "words-asc" ? "字数升序" : "字数降序";
    sortMenu.querySelectorAll(".dropdown-item").forEach((b) => b.classList.toggle("active", b === item));
    sortMenu.classList.add("hidden");
    sortTrigger.setAttribute("aria-expanded", "false");
    renderAll();
  });
  document.addEventListener("click", () => {
    sortMenu.classList.add("hidden");
    sortTrigger.setAttribute("aria-expanded", "false");
  });

  // Add Project Modal
  function openAddModal() {
    $("fAssignee").innerHTML = assigneeOptionsHtml("");
    $("fStage").innerHTML = stageOptionsHtml("unassigned");
    addProjectForm.reset();
    $("fIpSourceWrap").style.display = "block";
    addModalOverlay.classList.remove("hidden");
  }
  function closeAddModal() { addModalOverlay.classList.add("hidden"); }

  $("openAddModalBtn").addEventListener("click", openAddModal);
  $("closeAddModalBtn").addEventListener("click", closeAddModal);
  $("cancelAddBtn").addEventListener("click", closeAddModal);
  $("fBizLine").addEventListener("change", (e) => {
    $("fIpSourceWrap").style.display = e.target.value === "external_ip" ? "block" : "none";
  });

  addProjectForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const bizLine = $("fBizLine").value;
    const ipSource = bizLine === "external_ip" ? $("fIpSource").value : "";
    const track = $("fFormat").value;
    const trackMap = { family: "AI仿真人 · 家长里短", era: "AI仿真人 · 年代/打猎", "3d": "3D漫剧" };
    const newId = "P" + String(Date.now()).slice(-4);
    const title = $("fTitle").value.trim();
    if (!title) return;

    const proj = {
      id: newId,
      rank: 100 + state.customProjects.length,
      isCustom: true,
      bizLine,
      ipSource,
      title,
      track,
      trackLabel: trackMap[track],
      tags: [bizLine === "external_ip" ? `${ipSource}IP` : (BIZ_LINES.find((b) => b.id === bizLine)?.short || "项目")],
      wordsLabel: $("fWords").value.trim() || "",
      pitch: $("fPitch").value.trim() || "新建项目",
      source: bizLine === "external_ip" ? `${ipSource}版权` : (BIZ_LINES.find((b) => b.id === bizLine)?.label || "")
    };

    const assignee = $("fAssignee").value;
    let stage = $("fStage").value;
    if (assignee && stage === "unassigned") stage = "scripting";
    const deliveryUrl = $("fDeliveryUrl").value.trim();

    state.customProjects.push(proj);
    state.dispatch[newId] = { assignee, stage, deliveryUrl };
    closeAddModal();
    renderAll();
    schedulePush();
    showToast(`已新增《${title}》并同步全员`);
  });

  // Event Listeners
  $("mainNav").addEventListener("click", (e) => {
    const btn = e.target.closest(".side-item");
    if (btn) switchModule(btn.dataset.module);
  });

  bizPills.addEventListener("click", (e) => {
    const subBtn = e.target.closest("[data-ipsrc]");
    if (subBtn) {
      state.bizLine = "external_ip";
      state.ipSource = subBtn.dataset.ipsrc;
      renderAll();
      return;
    }
    const bizBtn = e.target.closest("[data-biz]");
    if (bizBtn) {
      state.bizLine = bizBtn.dataset.biz;
      state.ipSource = "all";
      renderAll();
    }
  });

  document.addEventListener("change", (e) => {
    const assignSel = e.target.closest("[data-assign-id]");
    if (assignSel) { setDispatch(assignSel.dataset.assignId, { assignee: assignSel.value }); showToast(assignSel.value ? `已派给 ${assignSel.value}` : "已移回待派单"); return; }
    const stageSel = e.target.closest("[data-stage-id]");
    if (stageSel) { setDispatch(stageSel.dataset.stageId, { stage: stageSel.value }); showToast(`已更新阶段：${stageShort(stageSel.value)}`); return; }
    const quickMember = e.target.closest("[data-quick-member]");
    if (quickMember && quickMember.value) { setDispatch(quickMember.value, { assignee: quickMember.dataset.quickMember, stage: "scripting" }); showToast(`已派给 ${quickMember.dataset.quickMember}`); }
  });

  document.addEventListener("click", (e) => {
    const openLogin = e.target.closest("[data-open-login]");
    if (openLogin) { openLoginModal(); return; }

    const logoutBtn = e.target.closest("[data-logout]");
    if (logoutBtn) {
      state.currentUser = null;
      localStorage.removeItem(AUTH_KEY);
      closeDeliveryForm();
      renderAll();
      showToast("已退出当前账号");
      return;
    }

    const loginPick = e.target.closest("[data-login-pick]");
    if (loginPick) {
      selectedLoginId = loginPick.dataset.loginPick;
      document.querySelectorAll(".login-acc-tile").forEach((t) => t.classList.toggle("active", t.dataset.loginPick === selectedLoginId));
      $("loginErrorMsg").classList.add("hidden");
      $("loginPasswordInput").focus();
      return;
    }

    const openDlvForm = e.target.closest("[data-open-dlv-form]");
    if (openDlvForm) { openDeliveryForm(null); return; }

    const dlvBizBtn = e.target.closest("[data-dlv-biz]");
    if (dlvBizBtn) {
      state.dlvFormBiz = dlvBizBtn.dataset.dlvBiz;
      document.querySelectorAll("#dlvBizPills .choice-pill").forEach((b) => b.classList.toggle("active", b === dlvBizBtn));
      return;
    }

    const dlvMemPick = e.target.closest("[data-dlv-mem-pick]");
    if (dlvMemPick) {
      state.dlvFormMember = dlvMemPick.dataset.dlvMemPick;
      document.querySelectorAll("#dlvMemberPills .choice-pill").forEach((b) => b.classList.toggle("active", b === dlvMemPick));
      return;
    }

    const dlvFilterMem = e.target.closest("[data-dlv-filter-mem]");
    if (dlvFilterMem) { state.deliveryMember = dlvFilterMem.dataset.dlvFilterMem; renderDelivery(); return; }

    const dlvFilterBiz = e.target.closest("[data-dlv-filter-biz]");
    if (dlvFilterBiz) { state.deliveryBiz = dlvFilterBiz.dataset.dlvFilterBiz; renderDelivery(); return; }

    const copyDlv = e.target.closest("[data-copy-dlv]");
    if (copyDlv) {
      const d = state.deliveries.find((x) => x.id === copyDlv.dataset.copyDlv);
      if (d) copyText(buildWechatDeliveryText(d), "微信群标准报备文案");
      return;
    }

    const copyCode = e.target.closest("[data-copy-code]");
    if (copyCode) { copyText(copyCode.dataset.copyCode, "提取码"); return; }

    const editDlv = e.target.closest("[data-edit-dlv]");
    if (editDlv) { openDeliveryForm(editDlv.dataset.editDlv); return; }

    const delDlv = e.target.closest("[data-del-dlv]");
    if (delDlv) {
      const id = delDlv.dataset.delDlv;
      state.deliveries = state.deliveries.filter((x) => x.id !== id);
      renderAll();
      schedulePush();
      showToast("已删除交付单并同步云端");
      return;
    }

    const wkMem = e.target.closest("[data-wk-mem]");
    if (wkMem) {
      const m = wkMem.dataset.wkMem;
      state.weeklyMember = state.weeklyMember === m && wkMem.classList.contains("wk-mem-card") ? "all" : m;
      renderWeekly();
      return;
    }
    const wkBucket = e.target.closest("[data-wk-bucket]");
    if (wkBucket) {
      state.weeklyBucket = wkBucket.dataset.wkBucket;
      renderWeekly();
      return;
    }
    const openAssignBtn = e.target.closest("[data-open-assign]");
    if (openAssignBtn) { openAssignModal(openAssignBtn.dataset.openAssign); return; }

    const toggleAssignRow = e.target.closest("[data-toggle-assign]");
    if (toggleAssignRow && activeAssignMember) {
      const bid = toggleAssignRow.dataset.toggleAssign;
      const cur = getDispatch(bid);
      if (cur.assignee === activeAssignMember) {
        setDispatch(bid, { assignee: "" });
        showToast(`已取消 ${activeAssignMember} 的指派`);
      } else {
        setDispatch(bid, { assignee: activeAssignMember, stage: cur.stage === "unassigned" ? "scripting" : cur.stage });
        showToast(`已派给 ${activeAssignMember}`);
      }
      renderAssignModalList();
      return;
    }

    const pillAssign = e.target.closest("[data-pill-assign]");
    if (pillAssign) {
      const [bid, name] = pillAssign.dataset.pillAssign.split(":");
      setDispatch(bid, { assignee: name });
      showToast(name ? `已派给 ${name}` : "已移回待派单");
      openDrawer(bid, "overview");
      return;
    }

    const pillStage = e.target.closest("[data-pill-stage]");
    if (pillStage) {
      const [bid, st] = pillStage.dataset.pillStage.split(":");
      setDispatch(bid, { stage: st });
      showToast(`已更新阶段：${stageShort(st)}`);
      openDrawer(bid, "overview");
      return;
    }

    const quickStage = e.target.closest("[data-quick-stage]");
    if (quickStage) {
      const [bid, st] = quickStage.dataset.quickStage.split(":");
      setDispatch(bid, { stage: st });
      showToast(`已移至：${stageShort(st)}`);
      return;
    }

    const starBtn = e.target.closest("[data-star]");
    if (starBtn) { toggleStar(starBtn.dataset.star, e); return; }
    const copyIdBtn = e.target.closest("[data-copy-id]");
    if (copyIdBtn) { e.stopPropagation(); copyText(copyIdBtn.dataset.copyId, "版权 ID"); return; }
    const readBtn = e.target.closest("[data-read]");
    if (readBtn) { e.stopPropagation(); openDrawer(readBtn.dataset.read, "reader"); return; }
    const openTarget = e.target.closest("[data-open]");
    if (openTarget) { openDrawer(openTarget.dataset.open, "overview"); return; }
  });

  $("closeAssignModalBtn").addEventListener("click", closeAssignModal);
  $("doneAssignModalBtn").addEventListener("click", closeAssignModal);
  $("assignModalOverlay").addEventListener("click", (e) => {
    if (e.target === $("assignModalOverlay")) closeAssignModal();
  });

  $("trackTabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".track-tab");
    if (!btn) return;
    state.track = btn.dataset.track;
    document.querySelectorAll(".track-tab").forEach((b) => b.classList.toggle("active", b === btn));
    renderAll();
  });

  tagPills.addEventListener("click", (e) => {
    const btn = e.target.closest(".tag-pill");
    if (!btn) return;
    state.tag = btn.dataset.tag;
    renderTagPills();
    renderAll();
  });

  searchInput.addEventListener("input", (e) => { state.query = e.target.value; renderAll(); });
  starFilterBtn.addEventListener("click", () => { state.onlyStarred = !state.onlyStarred; starFilterBtn.classList.toggle("active", state.onlyStarred); renderAll(); });

  document.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.view = btn.dataset.view;
      document.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderAll();
    });
  });

  $("themeToggle").addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("gstb_theme_v4", next);
  });

  $("resetFilterBtn").addEventListener("click", () => {
    state.bizLine = "all"; state.ipSource = "all"; state.track = "all"; state.tag = "all"; state.query = ""; state.onlyStarred = false;
    searchInput.value = ""; starFilterBtn.classList.remove("active");
    document.querySelectorAll(".track-tab").forEach((b) => b.classList.toggle("active", b.dataset.track === "all"));
    renderTagPills(); renderAll();
  });

  $("exportStarBtn").addEventListener("click", () => {
    const target = state.stars.size > 0 ? getAllProjects().filter((i) => state.stars.has(i.id)) : getFiltered();
    const lines = target.map((i) => `[${getBizLabel(i)}]《${i.title}》${i.copyrightId ? "｜ID:" + i.copyrightId : ""}`);
    copyText(lines.join("\n"), `片单（${target.length}部）`);
  });

  $("copyDispatchBtn").addEventListener("click", () => copyText(buildDispatchSummaryText(), "当前派单方案"));
  $("copyTeamDispatchBtn").addEventListener("click", () => copyText(buildDispatchSummaryText(), "5人派单总表"));
  $("resetDispatchBtn").addEventListener("click", () => {
    state.dispatch = { ...DEFAULT_DISPATCH };
    renderAll();
    schedulePush();
    showToast("已重置派单状态");
  });

  if (syncStatusBtn) syncStatusBtn.addEventListener("click", () => pullFromCloud(false));

  $("closeLoginModalBtn").addEventListener("click", closeLoginModal);
  $("cancelLoginBtn").addEventListener("click", closeLoginModal);
  $("loginModalOverlay").addEventListener("click", (e) => {
    if (e.target === $("loginModalOverlay")) closeLoginModal();
  });

  $("loginForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const acc = AUTH_ACCOUNTS.find((a) => a.id === selectedLoginId);
    const pwd = $("loginPasswordInput").value.trim();
    if (!acc || pwd !== acc.pass) {
      $("loginErrorMsg").classList.remove("hidden");
      return;
    }
    state.currentUser = { id: acc.id, name: acc.name, short: acc.short, role: acc.role, gradient: acc.gradient };
    localStorage.setItem(AUTH_KEY, JSON.stringify(state.currentUser));
    closeLoginModal();
    renderAll();
    showToast(`欢迎回来，${acc.name}`);
  });

  $("closeDeliveryFormBtn").addEventListener("click", closeDeliveryForm);
  $("cancelDeliveryFormBtn").addEventListener("click", closeDeliveryForm);

  $("deliveryForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!state.currentUser) { openLoginModal(); return; }
    const editId = $("dlvEditId").value.trim();
    const title = $("dlvTitle").value.trim();
    if (!title) return;
    const record = {
      id: editId || ("D" + String(Date.now()).slice(-6)),
      producer: $("dlvProducer").value.trim() || "观山太保",
      title,
      bizType: state.dlvFormBiz || "自有版权",
      submitDate: $("dlvSubmitDate").value.trim() || todayCnDate(),
      platforms: $("dlvPlatforms").value.trim(),
      episodes: $("dlvEpisodes").value.trim(),
      format: $("dlvFormat").value.trim(),
      duration: $("dlvDuration").value.trim(),
      freeEps: $("dlvFreeEps").value.trim(),
      copyrightNote: $("dlvCopyright").value.trim(),
      member: state.dlvFormMember || state.currentUser.name,
      budget: parseFloat($("dlvBudget").value) || 0,
      actualCost: parseFloat($("dlvActualCost").value) || 0,
      deliveryUrl: $("dlvUrl").value.trim(),
      extractCode: $("dlvExtractCode").value.trim(),
      createdAt: Date.now(),
      submittedBy: state.currentUser.name
    };
    if (editId) {
      state.deliveries = state.deliveries.map((x) => (x.id === editId ? record : x));
      showToast(`已更新《${title.replace(/[《》]/g, "")}》交付单并同步云端`);
    } else {
      state.deliveries = [record, ...state.deliveries];
      showToast(`已提交《${title.replace(/[《》]/g, "")}》交付单并同步云端`);
    }
    closeDeliveryForm();
    renderAll();
    schedulePush();
  });

  $("exportBackupBtn").addEventListener("click", () => {
    const payload = {
      app: "观山太保制片工作台",
      version: 4,
      exportedAt: new Date().toISOString(),
      dispatch: state.dispatch,
      customProjects: state.customProjects,
      deliveries: state.deliveries,
      stars: [...state.stars]
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const day = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `观山太保_排期数据备份_${day}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`已下载备份：观山太保_排期数据备份_${day}.json`);
  });

  $("importBackupBtn").addEventListener("click", () => $("importBackupInput").click());
  $("importBackupInput").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        if (!parsed || (typeof parsed.dispatch !== "object" && !Array.isArray(parsed.customProjects))) {
          showToast("备份文件格式不正确");
          return;
        }
        state.dispatch = { ...DEFAULT_DISPATCH, ...(parsed.dispatch || {}) };
        state.customProjects = Array.isArray(parsed.customProjects) ? parsed.customProjects : [];
        if (Array.isArray(parsed.deliveries)) state.deliveries = parsed.deliveries;
        if (Array.isArray(parsed.stars)) { state.stars = new Set(parsed.stars); saveStars(); }
        renderAll();
        schedulePush();
        showToast("备份恢复成功，已同步全员");
      } catch {
        showToast("读取备份文件失败");
      } finally {
        e.target.value = "";
      }
    };
    reader.readAsText(file, "utf-8");
  });

  document.querySelectorAll(".drawer-tab").forEach((btn) => btn.addEventListener("click", () => switchDrawerTab(btn.dataset.dtab)));
  $("closeDrawerBtn").addEventListener("click", closeDrawer);
  drawerOverlay.addEventListener("click", closeDrawer);
  $("fontDown").addEventListener("click", () => { state.readerFontSize = Math.max(13, state.readerFontSize - 1); readerContent.style.fontSize = `${state.readerFontSize}px`; });
  $("fontUp").addEventListener("click", () => { state.readerFontSize = Math.min(22, state.readerFontSize + 1); readerContent.style.fontSize = `${state.readerFontSize}px`; });

  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== searchInput) { e.preventDefault(); searchInput.focus(); }
    else if (e.key === "Escape") { closeDrawer(); closeAddModal(); closeLoginModal(); sortMenu.classList.add("hidden"); }
  });

  const savedTheme = localStorage.getItem("gstb_theme_v4");
  if (savedTheme) document.documentElement.setAttribute("data-theme", savedTheme);
  saveStars();
  renderTagPills();
  renderAll();
  pullFromCloud(true);
  setInterval(() => { if (document.visibilityState === "visible") pullFromCloud(true); }, 10000);
})();
