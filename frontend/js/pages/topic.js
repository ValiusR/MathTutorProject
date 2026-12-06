(function () {
  const state = { id: null, topic: null, skip: 0, limit: 8, difficulty: "", max: 3 };

  function taskItem(task) {
    return '<article class="admin-item">' +
      "<div>" +
      '<div class="row" style="gap:12px">' +
      UI.difficultyDots(task.difficulty) +
      '<span class="badge badge-outline">#' + task.id + "</span>" +
      '<span class="badge badge-primary">' + UI.escapeHtml(UI.difficultyLabel(task.difficulty)) + "</span>" +
      "</div>" +
      '<h3 style="margin-top:8px">' + UI.escapeHtml(task.question) + "</h3>" +
      "</div>" +
      '<a class="btn btn-sm" href="task.html?topic=' + task.topic_id + "&task=" + task.id + '">Spręsti ' +
      UI.icon("arrow-right", "icon-sm") + "</a>" +
      "</article>";
  }

  function showTopicError(message, notFound) {
    document.getElementById("topic-layout").hidden = true;
    const box = document.getElementById("topic-error");
    box.hidden = false;
    box.innerHTML = UI.emptyState({
      icon: notFound ? "search" : "alert",
      title: notFound ? "Tema nerasta" : "Nepavyko įkelti temos",
      text: message,
      action: '<a class="btn btn-outline" href="topics.html">Grįžti į temų sąrašą</a>'
    });
  }

  function renderTopic() {
    const topic = state.topic;
    document.title = topic.title + " · MatematikaLab";
    document.getElementById("crumb-topic").textContent = topic.title;
    document.getElementById("topic-eyebrow").textContent = "Tema #" + topic.id;
    document.getElementById("topic-title").textContent = topic.title;
    document.getElementById("topic-description").textContent = topic.description || "Ši tema dar neturi aprašymo.";
    document.getElementById("topic-side-description").textContent = topic.description || "Aprašymo nėra.";
  }

  function renderTasks(tasks) {
    const list = document.getElementById("task-list");
    const empty = document.getElementById("task-empty");
    const pagination = document.getElementById("task-pagination");
    list.removeAttribute("aria-busy");
    if (!tasks.length) {
      list.innerHTML = "";
      empty.hidden = false;
      empty.innerHTML = UI.emptyState({
        icon: "filter",
        title: "Užduočių nerasta",
        text: state.difficulty || state.max < 3
          ? "Pagal pasirinktus filtrus užduočių nėra. Pabandykite praplėsti sudėtingumo diapazoną."
          : "Šioje temoje dar nėra užduočių.",
        action: '<button type="button" class="btn btn-outline" id="empty-reset">Išvalyti filtrus</button>'
      });
      const reset = document.getElementById("empty-reset");
      if (reset) reset.addEventListener("click", resetFilters);
      pagination.innerHTML = "";
    } else {
      empty.hidden = true;
      list.innerHTML = tasks.map(taskItem).join("");
      UI.pagination(pagination, {
        page: Math.floor(state.skip / state.limit) + 1,
        hasPrev: state.skip > 0,
        hasNext: tasks.length === state.limit,
        onPrev: function () {
          state.skip = Math.max(0, state.skip - state.limit);
          loadTasks(true);
        },
        onNext: function () {
          state.skip += state.limit;
          loadTasks(true);
        }
      });
    }
    document.getElementById("task-count-label").textContent =
      tasks.length ? "Rodoma " + tasks.length + " užduočių" : "Užduočių nėra";
  }

  async function loadTasks(scrollTop) {
    const list = document.getElementById("task-list");
    const errorBox = document.getElementById("topic-error");
    list.setAttribute("aria-busy", "true");
    if (!list.querySelector(".skeleton")) {
      list.innerHTML = '<div class="skeleton skeleton-card"></div>';
    }
    const params = new URLSearchParams();
    params.set("skip", String(state.skip));
    params.set("limit", String(state.limit));
    if (state.difficulty) params.set("difficulty", state.difficulty);
    if (state.max < 3) params.set("max_difficulty", String(state.max));
    try {
      const tasks = await API.request("/topics/" + state.id + "/tasks?" + params.toString(), { auth: false });
      errorBox.hidden = true;
      renderTasks(tasks);
      if (scrollTop) {
        document.getElementById("task-filters").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } catch (error) {
      list.removeAttribute("aria-busy");
      list.innerHTML = "";
      errorBox.hidden = false;
      errorBox.innerHTML = '<div class="alert alert-error">' + UI.icon("alert", "icon-sm") +
        "<span>" + UI.escapeHtml(API.errorMessage(error)) + "</span></div>";
    }
  }

  function resetFilters() {
    state.difficulty = "";
    state.max = 3;
    state.skip = 0;
    document.getElementById("difficulty").value = "";
    document.getElementById("max-difficulty").value = "3";
    document.getElementById("max-value").textContent = "3";
    loadTasks(true);
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    state.id = parseInt(params.get("id"), 10);
    if (!state.id || state.id < 1) {
      showTopicError("Nenurodytas temos identifikatorius. Nuorodoje turi būti ?id=…", true);
      return;
    }

    const difficulty = document.getElementById("difficulty");
    const max = document.getElementById("max-difficulty");
    difficulty.addEventListener("change", function () {
      state.difficulty = difficulty.value;
      state.skip = 0;
      loadTasks();
    });
    max.addEventListener("input", function () {
      state.max = parseInt(max.value, 10) || 3;
      document.getElementById("max-value").textContent = max.value;
      state.skip = 0;
      loadTasks();
    });
    document.getElementById("reset-filters").addEventListener("click", resetFilters);

    try {
      state.topic = await API.request("/topics/" + state.id, { auth: false });
      renderTopic();
      await loadTasks();
    } catch (error) {
      const notFound = error && error.status === 404;
      showTopicError(API.errorMessage(error), notFound);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
