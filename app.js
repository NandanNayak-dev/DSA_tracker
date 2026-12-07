(function () {
  "use strict";

  const PROGRESS_KEY = "dsa-sheet-progress-v1";
  const THEME_KEY = "dsa-sheet-theme-v1";
  const PAGE_SIZE = 30;
  const CATEGORY_GLYPHS = {
    "Arrays": "▦",
    "Strings": "T",
    "Searching": "⌕",
    "Sorting": "⇅",
    "Binary Search": "⌖",
    "Two Pointers": "↔",
    "Sliding Window": "▣",
    "Linked Lists": "↗",
    "Stacks & Queues": "▤",
    "Trees": "♧",
    "Graphs": "⌘",
    "Greedy": "◆",
    "Dynamic Programming": "◫",
    "Bit Manipulation": "01",
    "Mathematics": "∑",
    "Hashing": "#",
    "Heaps": "△",
    "Intervals": "↔",
    "Prefix Sum": "∑",
    "Backtracking": "↶",
    "Tries": "⌕",
    "Matrices": "▦",
    "Other / Unclassified": "···"
  };
  const PLATFORM_MARKS = {
    "LeetCode": "LC",
    "GeeksforGeeks": "GfG",
    "CodeChef": "CC",
    "Codeforces": "CF",
    "HackerRank": "HR",
    "Code360": "360",
    "AtCoder": "At",
    "CSES": "CS",
    "SPOJ": "S"
  };
  const REQUIRED_PLATFORMS = ["LeetCode", "GeeksforGeeks", "CodeChef", "Codeforces", "HackerRank", "Code360"];
  const categories = [...new Set(PROBLEMS.map((problem) => problem.category))];
  const countsByCategory = new Map();
  const countsByPlatform = new Map();
  const problemsByUrl = new Map();
  const state = {
    view: "dashboard",
    query: "",
    category: "",
    difficulty: "",
    platform: "",
    solvedOnly: false,
    page: 1
  };
  let solved = new Set();
  let toastTimer;

  PROBLEMS.forEach((problem) => {
    countsByCategory.set(problem.category, (countsByCategory.get(problem.category) || 0) + 1);
    countsByPlatform.set(problem.platform, (countsByPlatform.get(problem.platform) || 0) + 1);
    problemsByUrl.set(problem.url, (problemsByUrl.get(problem.url) || 0) + 1);
  });

  const elements = {
    categoryNav: document.getElementById("categoryNav"),
    categoryFilter: document.getElementById("categoryFilter"),
    difficultyFilter: document.getElementById("difficultyFilter"),
    platformFilter: document.getElementById("platformFilter"),
    solvedFilter: document.getElementById("solvedFilter"),
    globalSearch: document.getElementById("globalSearch"),
    problemRows: document.getElementById("problemRows"),
    emptyState: document.getElementById("emptyState"),
    pageSummary: document.getElementById("pageSummary"),
    pageIndicator: document.getElementById("pageIndicator"),
    previousPage: document.getElementById("previousPage"),
    nextPage: document.getElementById("nextPage"),
    breadcrumbCurrent: document.getElementById("breadcrumbCurrent"),
    dashboardView: document.getElementById("dashboardView"),
    problemsView: document.getElementById("problemsView"),
    activityView: document.getElementById("activityView"),
    sidebar: document.getElementById("sidebar"),
    sidebarBackdrop: document.getElementById("sidebarBackdrop"),
    sidebarToggle: document.getElementById("sidebarToggle"),
    toast: document.getElementById("toast")
  };

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => elements.toast.classList.remove("is-visible"), 3600);
  }

  function readStoredValue(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      showToast("Browser storage is unavailable. Changes may not persist after closing this page.");
      return null;
    }
  }

  function writeStoredValue(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (error) {
      showToast("Could not save your changes. Check your browser storage settings.");
      return false;
    }
  }

  function loadProgress() {
    const stored = readStoredValue(PROGRESS_KEY);
    if (!stored) return;
    try {
      const savedRows = JSON.parse(stored);
      if (!Array.isArray(savedRows)) throw new TypeError("Saved progress must be an array.");
      const validRows = new Set(PROBLEMS.map((problem) => problem.sourceRow));
      solved = new Set(savedRows.filter((row) => Number.isInteger(row) && validRows.has(row)));
    } catch (error) {
      solved = new Set();
      showToast("Saved progress could not be read. Your current progress will start fresh.");
    }
  }

  function platformMark(platform) {
    return `<span class="platform-mark" data-platform="${escapeHtml(platform)}" aria-hidden="true">${escapeHtml(PLATFORM_MARKS[platform] || platform.slice(0, 2))}</span>`;
  }

  function setTheme(theme, save) {
    document.documentElement.dataset.theme = theme;
    const dark = theme === "dark";
    document.getElementById("themeIcon").textContent = dark ? "☀" : "☾";
    document.getElementById("themeToggle").setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    if (save) writeStoredValue(THEME_KEY, theme);
  }

  function loadTheme() {
    const savedTheme = readStoredValue(THEME_KEY);
    if (savedTheme === "light" || savedTheme === "dark") {
      setTheme(savedTheme, false);
      return;
    }
    setTheme(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light", false);
  }

  function renderCategoryNavigation() {
    const ordered = [...categories].sort((a, b) => (countsByCategory.get(b) - countsByCategory.get(a)) || a.localeCompare(b));
    elements.categoryNav.innerHTML = ordered.map((category) => `
      <button class="nav-link category-link" data-category="${escapeHtml(category)}" type="button">
        <span class="nav-icon" aria-hidden="true">${escapeHtml(CATEGORY_GLYPHS[category] || "·")}</span>
        <span>${escapeHtml(category)}</span>
        <span class="nav-count">${countsByCategory.get(category)}</span>
      </button>`).join("");
    document.getElementById("topicTotal").textContent = String(ordered.length);
    document.getElementById("navProblemCount").textContent = String(PROBLEMS.length);
    elements.categoryFilter.innerHTML = `<option value="">All topics</option>${ordered.map((category) =>
      `<option value="${escapeHtml(category)}">${escapeHtml(category)} (${countsByCategory.get(category)})</option>`
    ).join("")}`;
  }

  function renderPlatformFilters() {
    const available = [...countsByPlatform.keys()].sort((a, b) => a.localeCompare(b));
    const platformOptions = [...new Set([...REQUIRED_PLATFORMS, ...available])];
    elements.platformFilter.innerHTML = `<option value="">All platforms</option>${platformOptions.map((platform) => {
      const count = countsByPlatform.get(platform) || 0;
      return `<option value="${escapeHtml(platform)}">${escapeHtml(platform)} (${count})</option>`;
    }).join("")}`;
  }

  function currentProblems() {
    const query = state.query.trim().toLocaleLowerCase();
    return PROBLEMS.filter((problem) => {
      if (state.category && problem.category !== state.category) return false;
      if (state.difficulty && problem.difficulty !== state.difficulty) return false;
      if (state.platform && problem.platform !== state.platform) return false;
      if (state.solvedOnly && !solved.has(problem.sourceRow)) return false;
      if (!query) return true;
      const searchText = `${problem.title} ${problem.category} ${problem.platform} ${problem.sourceRow}`.toLocaleLowerCase();
      return searchText.includes(query);
    });
  }

  function renderProblemRows() {
    const matching = currentProblems();
    const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
    state.page = Math.min(state.page, pageCount);
    const start = (state.page - 1) * PAGE_SIZE;
    const pageProblems = matching.slice(start, start + PAGE_SIZE);
    elements.problemRows.innerHTML = pageProblems.map((problem) => {
      const isSolved = solved.has(problem.sourceRow);
      const repeatCount = problemsByUrl.get(problem.url) || 1;
      const repeated = repeatCount > 1
        ? `<span class="duplicate-note" title="This URL appears ${repeatCount} times in the source">×${repeatCount} in source</span>`
        : "";
      const titleNote = problem.titleAvailable ? "" : `<span class="title-note">Title unavailable in source</span>`;
      const difficulty = problem.difficulty.toLowerCase();
      return `<tr class="${isSolved ? "is-solved" : ""}">
        <td class="status-cell" data-label="Status"><input class="problem-checkbox" type="checkbox" data-row="${problem.sourceRow}" aria-label="Mark ${escapeHtml(problem.title)} as solved" ${isSolved ? "checked" : ""}></td>
        <td class="problem-name-cell" data-label="Problem">
          <a class="problem-title-link" href="${escapeHtml(problem.url)}" target="_blank" rel="noopener noreferrer"><span class="source-row-number">#${problem.sourceRow}</span> ${escapeHtml(problem.title)}</a>${repeated}${titleNote}
        </td>
        <td class="topic-cell" data-label="Topic"><span class="category-pill" title="${escapeHtml(problem.category)}">${escapeHtml(problem.category)}</span></td>
        <td class="difficulty-cell" data-label="Difficulty"><span class="difficulty-badge ${difficulty}">${escapeHtml(problem.difficulty)}</span></td>
        <td class="link-table-cell" data-label="Link"><a class="external-link" href="${escapeHtml(problem.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${escapeHtml(problem.title)} on ${escapeHtml(problem.platform)}">↗</a></td>
      </tr>`;
    }).join("");

    elements.emptyState.classList.toggle("is-hidden", matching.length !== 0);
    document.querySelector(".problem-table").classList.toggle("is-hidden", matching.length === 0);
    document.getElementById("resultCount").textContent = `${matching.length.toLocaleString()} ${matching.length === 1 ? "problem" : "problems"}`;
    document.getElementById("headingProblemCount").textContent = matching.length.toLocaleString();
    elements.pageSummary.textContent = matching.length
      ? `Showing ${start + 1}–${Math.min(start + PAGE_SIZE, matching.length)} of ${matching.length.toLocaleString()}`
      : "Showing 0 of 0";
    elements.pageIndicator.textContent = `${state.page} / ${pageCount}`;
    elements.previousPage.disabled = state.page <= 1;
    elements.nextPage.disabled = state.page >= pageCount;
  }

  function renderPlatformSummary() {
    const sourcePlatforms = [...countsByPlatform.keys()].sort((a, b) => a.localeCompare(b));
    const platforms = [...new Set([...REQUIRED_PLATFORMS, ...sourcePlatforms])];
    const maxCount = Math.max(...platforms.map((platform) => countsByPlatform.get(platform) || 0), 1);
    document.getElementById("platformTotal").textContent = String(countsByPlatform.size);
    document.getElementById("platformSummary").innerHTML = platforms.map((platform) => {
      const count = countsByPlatform.get(platform) || 0;
      const sourceMissing = count === 0 ? ` title="No problems from ${escapeHtml(platform)} are included in the source"` : "";
      return `<div class="platform-row"${sourceMissing}>${platformMark(platform)}<span class="platform-name">${escapeHtml(platform)}</span><span class="platform-count">${count.toLocaleString()}</span><span class="platform-bar" aria-hidden="true"><i style="width:${Math.round(count / maxCount * 100)}%"></i></span></div>`;
    }).join("");
  }

  function renderTopicProgress() {
    const ordered = [...categories].sort((a, b) => (countsByCategory.get(b) - countsByCategory.get(a)) || a.localeCompare(b));
    document.getElementById("topicProgress").innerHTML = ordered.slice(0, 6).map((category) => {
      const total = countsByCategory.get(category);
      const done = PROBLEMS.reduce((count, problem) => count + (problem.category === category && solved.has(problem.sourceRow) ? 1 : 0), 0);
      const percentage = total ? Math.round(done / total * 100) : 0;
      return `<button class="topic-progress-card" data-category="${escapeHtml(category)}" type="button" aria-label="View ${escapeHtml(category)} problems, ${done} of ${total} solved">
        <span class="topic-card-top"><strong>${escapeHtml(category)}</strong><span>${total}</span></span>
        <span class="topic-progress-track"><i style="width:${percentage}%"></i></span>
        <span class="topic-card-bottom"><span>${done} solved</span><strong>${percentage}%</strong></span>
      </button>`;
    }).join("");
  }

  function renderDashboard() {
    const total = PROBLEMS.length;
    const solvedCount = solved.size;
    const pending = total - solvedCount;
    const percentage = total ? Math.round(solvedCount / total * 100) : 0;
    document.getElementById("totalCount").textContent = total.toLocaleString();
    document.getElementById("solvedCount").textContent = solvedCount.toLocaleString();
    document.getElementById("pendingCount").textContent = pending.toLocaleString();
    document.getElementById("completionCount").textContent = `${percentage}%`;
    document.getElementById("ringPercentage").textContent = `${percentage}%`;
    document.getElementById("legendSolved").textContent = solvedCount.toLocaleString();
    document.getElementById("legendPending").textContent = pending.toLocaleString();
    const ring = document.getElementById("progressRing");
    ring.style.background = `conic-gradient(var(--green) ${percentage}%, var(--border) ${percentage}% 100%)`;
    ring.setAttribute("aria-label", `${percentage}% completed`);

    const sourceRows = SOURCE_STATS.rowCount;
    const repeatedRows = SOURCE_STATS.repeatedRows;
    document.getElementById("sourceNote").textContent = `${sourceRows.toLocaleString()} original rows are retained. ${repeatedRows} rows repeat a URL from elsewhere in the source; repeats are labeled in the problem list.`;
    // Platform summary removed
    // Topic progress removed
  }

  const ACTIVITY_KEY = "dsa-sheet-activity-v1";

  function loadActivity() {
    try {
      return JSON.parse(localStorage.getItem(ACTIVITY_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function localDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function recordActivity(delta) {
    const activity = loadActivity();
    const today = localDateKey(new Date());
    const next = Math.max(0, (activity[today] || 0) + delta);
    if (next === 0) delete activity[today];
    else activity[today] = next;
    try {
      localStorage.setItem(ACTIVITY_KEY, JSON.stringify(activity));
    } catch {}
    if (state.view === "activity") renderActivity();
  }

  function renderActivity() {
    const grid = document.getElementById("activityGrid");
    const statsEl = document.getElementById("activityStats");
    if (!grid) return;

    const activity = loadActivity();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Start 52 weeks ago on Sunday
    const start = new Date(today);
    start.setDate(start.getDate() - 364 - start.getDay());

    const cells = [];
    let activeDays = 0;
    const cursor = new Date(start);
    while (cursor <= today) {
      const key = localDateKey(cursor);
      const count = activity[key] || 0;
      if (count > 0) activeDays++;
      const level = count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
      cells.push(`<span class="activity-cell level-${level}" title="${key}: ${count} solved"></span>`);
      cursor.setDate(cursor.getDate() + 1);
    }
    grid.innerHTML = cells.join("");

    if (statsEl) {
      statsEl.innerHTML = `<span><strong>${solved.size}</strong> total solved</span><span><strong>${activeDays}</strong> active days</span>`;
    }
  }

  function renderAll() {
    renderDashboard();
    renderProblemRows();
    document.querySelectorAll(".nav-link[data-view]").forEach((link) => {
      link.classList.toggle("is-active", link.dataset.view === state.view);
    });
    document.querySelectorAll(".category-link").forEach((link) => {
      link.classList.toggle("is-active", link.dataset.category === state.category && state.view === "problems");
    });
    elements.dashboardView.classList.toggle("is-hidden", state.view !== "dashboard");
    elements.problemsView.classList.toggle("is-hidden", state.view !== "problems");
    if (elements.activityView) elements.activityView.classList.toggle("is-hidden", state.view !== "activity");
    elements.breadcrumbCurrent.textContent = state.view === "dashboard" ? "Overview" : state.view === "activity" ? "Activity" : state.category || "All problems";
    if (state.view === "activity") renderActivity();
  }

  function showProblems(category) {
    state.view = "problems";
    state.category = category || "";
    state.page = 1;
    elements.categoryFilter.value = state.category;
    renderAll();
    closeSidebar();
  }

  function closeSidebar() {
    elements.sidebar.classList.remove("is-open");
    elements.sidebarBackdrop.classList.remove("is-visible");
    elements.sidebarToggle.setAttribute("aria-expanded", "false");
  }

  function clearFilters() {
    state.query = "";
    state.category = "";
    state.difficulty = "";
    state.platform = "";
    state.solvedOnly = false;
    state.page = 1;
    elements.globalSearch.value = "";
    elements.categoryFilter.value = "";
    elements.difficultyFilter.value = "";
    elements.platformFilter.value = "";
    elements.solvedFilter.checked = false;
    renderAll();
  }

  function bindEvents() {
    document.querySelectorAll(".nav-link[data-view]").forEach((button) => {
      button.addEventListener("click", () => {
        state.view = button.dataset.view;
        if (state.view === "problems") state.category = "";
        state.page = 1;
        elements.categoryFilter.value = state.category;
        renderAll();
        closeSidebar();
      });
    });

    elements.categoryNav.addEventListener("click", (event) => {
      const button = event.target.closest("[data-category]");
      if (button) showProblems(button.dataset.category);
    });
    const topicProgressEl = document.getElementById("topicProgress");
    if (topicProgressEl) {
      topicProgressEl.addEventListener("click", (event) => {
        const button = event.target.closest("[data-category]");
        if (button) showProblems(button.dataset.category);
      });
    }
    const viewAllTopicsEl = document.getElementById("viewAllTopics");
    if (viewAllTopicsEl) {
      viewAllTopicsEl.addEventListener("click", () => showProblems(""));
    }
    document.getElementById("continueButton").addEventListener("click", () => showProblems(""));

    elements.globalSearch.addEventListener("input", () => {
      state.query = elements.globalSearch.value;
      state.page = 1;
      if (state.view !== "problems") {
        state.view = "problems";
        renderAll();
      } else {
        renderProblemRows();
      }
    });
    elements.categoryFilter.addEventListener("change", () => {
      state.category = elements.categoryFilter.value;
      state.page = 1;
      renderAll();
    });
    elements.difficultyFilter.addEventListener("change", () => {
      state.difficulty = elements.difficultyFilter.value;
      state.page = 1;
      renderProblemRows();
    });
    elements.platformFilter.addEventListener("change", () => {
      state.platform = elements.platformFilter.value;
      state.page = 1;
      renderProblemRows();
    });
    elements.solvedFilter.addEventListener("change", () => {
      state.solvedOnly = elements.solvedFilter.checked;
      state.page = 1;
      renderProblemRows();
    });

    elements.problemRows.addEventListener("change", (event) => {
      const checkbox = event.target.closest(".problem-checkbox");
      if (!checkbox) return;
      const sourceRow = Number(checkbox.dataset.row);
      if (checkbox.checked) solved.add(sourceRow);
      else solved.delete(sourceRow);
      recordActivity(checkbox.checked ? 1 : -1);
      writeStoredValue(PROGRESS_KEY, JSON.stringify([...solved]));
      renderAll();
    });

    elements.previousPage.addEventListener("click", () => {
      if (state.page > 1) {
        state.page -= 1;
        renderProblemRows();
      }
    });
    elements.nextPage.addEventListener("click", () => {
      if (state.page < Math.ceil(currentProblems().length / PAGE_SIZE)) {
        state.page += 1;
        renderProblemRows();
      }
    });
    document.getElementById("clearFilters").addEventListener("click", clearFilters);
    document.getElementById("themeToggle").addEventListener("click", () => {
      const currentTheme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
      setTheme(currentTheme === "dark" ? "light" : "dark", true);
    });

    elements.sidebarToggle.addEventListener("click", () => {
      const open = !elements.sidebar.classList.contains("is-open");
      elements.sidebar.classList.toggle("is-open", open);
      elements.sidebarBackdrop.classList.toggle("is-visible", open);
      elements.sidebarToggle.setAttribute("aria-expanded", String(open));
    });
    elements.sidebarBackdrop.addEventListener("click", closeSidebar);
    window.addEventListener("resize", () => {
      if (window.innerWidth > 680) closeSidebar();
    });
    window.addEventListener("keydown", (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        elements.globalSearch.focus();
      }
      if (event.key === "Escape") closeSidebar();
    });
  }

  loadProgress();
  loadTheme();
  renderCategoryNavigation();
  renderPlatformFilters();
  bindEvents();
  renderAll();
})();
