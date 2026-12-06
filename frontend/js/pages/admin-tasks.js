(function () {
  const state = { topics: [], tasks: [], topicId: null, editingId: null };

  function difficultyBadge(level) {
    return { 1: "badge-success", 2: "badge-warning", 3: "badge-danger" }[level] || "badge-primary";
  }

  function item(task) {
    return '<li class="admin-item">' +
      '<div style="min-width:0">' +
      '<div class="row" style="gap:8px"><span class="badge badge-outline">#' + task.id + "</span>" +
      UI.difficultyDots(task.difficulty) +
      '<span class="badge ' + difficultyBadge(task.difficulty) + '">' + UI.escapeHtml(UI.difficultyLabel(task.difficulty)) + "</span></div>" +
      '<h3 style="margin-top:8px">' + UI.escapeHtml(task.question) + "</h3>" +
      "</div>" +
      '<div class="item-actions">' +
      '<button type="button" class="btn btn-sm btn-outline" data-action="edit" data-id="' + task.id + '">' +
      UI.icon("edit", "icon-sm") + " Redaguoti</button>" +
      '<button type="button" class="btn btn-sm btn-danger-outline" data-action="delete" data-id="' + task.id + '">' +
      UI.icon("trash", "icon-sm") + " Šalinti</button>" +
      "</div></li>";
  }

  function renderTasks() {
    const list = document.getElementById("task-list");
    const empty = document.getElementById("task-empty");
    document.getElementById("task-count").textContent = state.tasks.length + " užduotys";
    if (!state.tasks.length) {
      list.innerHTML = "";
      empty.hidden = false;
      empty.innerHTML = UI.emptyState({
        icon: "task",
        title: "Užduočių nėra",
        text: "Šioje temoje dar nėra užduočių. Sukurkite pirmą dešinėje esančioje formoje."
      });
      return;
    }
    empty.hidden = true;
    list.innerHTML = state.tasks.map(item).join("");
    list.querySelectorAll('[data-action="edit"]').forEach(function (btn) {
      const task = state.tasks.find(function (t) { return String(t.id) === btn.dataset.id; });
      btn.addEventListener("click", function () { startEdit(task, btn); });
    });
    list.querySelectorAll('[data-action="delete"]').forEach(function (btn) {
      const task = state.tasks.find(function (t) { return String(t.id) === btn.dataset.id; });
      btn.addEventListener("click", function () { remove(task); });
    });
  }

  async function loadTasks() {
    const list = document.getElementById("task-list");
    const errorBox = document.getElementById("admin-error");
    if (!state.topicId) return;
    list.innerHTML = '<li class="skeleton skeleton-line w-60"></li><li class="skeleton skeleton-card"></li>';
    try {
      state.tasks = await API.request("/topics/" + state.topicId + "/tasks?skip=0&limit=100", { auth: false });
      errorBox.hidden = true;
      renderTasks();
    } catch (error) {
      list.innerHTML = "";
      errorBox.hidden = false;
      errorBox.innerHTML = '<div class="alert alert-error">' + UI.icon("alert", "icon-sm") +
        "<span>" + UI.escapeHtml(API.errorMessage(error)) + "</span></div>";
    }
  }

  async function loadTopics() {
    const errorBox = document.getElementById("admin-error");
    const select = document.getElementById("topic-select");
    try {
      state.topics = await API.request("/topics?skip=0&limit=100", { auth: false });
      if (!state.topics.length) {
        select.innerHTML = '<option value="">Nėra temų</option>';
        document.getElementById("task-list").innerHTML = "";
        document.getElementById("task-empty").hidden = false;
        document.getElementById("task-empty").innerHTML = UI.emptyState({
          icon: "book",
          title: "Pirmiausia sukurkite temą",
          text: "Užduotys kuriamos temų viduje. Eikite į temų valdymą ir sukurkite bent vieną temą.",
          action: '<a class="btn btn-outline" href="admin-topics.html">Temų valdymas</a>'
        });
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const requested = parseInt(params.get("topic"), 10);
      const found = state.topics.find(function (t) { return t.id === requested; });
      state.topicId = found ? found.id : state.topics[0].id;
      select.innerHTML = state.topics.map(function (topic) {
        return '<option value="' + topic.id + '">' + UI.escapeHtml(topic.title) + "</option>";
      }).join("");
      select.value = String(state.topicId);
      errorBox.hidden = true;
      await loadTasks();
    } catch (error) {
      errorBox.hidden = false;
      errorBox.innerHTML = '<div class="alert alert-error">' + UI.icon("alert", "icon-sm") +
        "<span>" + UI.escapeHtml(API.errorMessage(error)) + "</span></div>";
    }
  }

  function resetForm() {
    state.editingId = null;
    document.getElementById("task-form").reset();
    document.getElementById("task-id").value = "";
    document.getElementById("task-difficulty-input").value = "1";
    document.getElementById("task-form-title").textContent = "Nauja užduotis";
    document.getElementById("form-mode").textContent = "Kūrimas";
    document.getElementById("task-submit").textContent = "Sukurti užduotį";
    document.getElementById("task-cancel").hidden = true;
    UI.clearFormErrors(document.getElementById("task-form"));
  }

  async function startEdit(task, trigger) {
    if (trigger) trigger.disabled = true;
    state.editingId = task.id;
    document.getElementById("task-id").value = String(task.id);
    document.getElementById("task-question").value = task.question;
    document.getElementById("task-difficulty-input").value = String(task.difficulty);
    document.getElementById("task-answer").value = "";
    document.getElementById("task-form-title").textContent = "Redaguoti užduotį #" + task.id;
    document.getElementById("form-mode").textContent = "Redagavimas";
    document.getElementById("task-submit").textContent = "Atnaujinti užduotį";
    document.getElementById("task-cancel").hidden = false;
    UI.clearFormErrors(document.getElementById("task-form"));
    try {
      const data = await API.request("/tasks/" + task.id + "/answer");
      document.getElementById("task-answer").value = data.correct_answer;
    } catch (error) {
      UI.toast("Nepavyko gauti teisingo atsakymo: " + API.errorMessage(error), "error");
    } finally {
      if (trigger) trigger.disabled = false;
    }
    document.getElementById("task-form").scrollIntoView({ behavior: "smooth", block: "start" });
    document.getElementById("task-question").focus();
  }

  async function remove(task) {
    const ok = await UI.confirm({
      title: "Pašalinti užduotį?",
      message: "Užduotis #" + task.id + " bus pašalinta kartu su visais jos bandymais.",
      confirmLabel: "Pašalinti"
    });
    if (!ok) return;
    try {
      await API.request("/tasks/" + task.id, { method: "DELETE" });
      UI.toast("Užduotis pašalinta", "success");
      if (state.editingId === task.id) resetForm();
      loadTasks();
    } catch (error) {
      UI.toast(API.errorMessage(error), "error");
    }
  }

  function init() {
    if (!Auth.requireAuth(["teacher", "admin"])) return;
    const form = document.getElementById("task-form");
    const question = document.getElementById("task-question");
    const answer = document.getElementById("task-answer");
    const difficulty = document.getElementById("task-difficulty-input");
    const topicSelect = document.getElementById("topic-select");
    document.getElementById("task-cancel").addEventListener("click", resetForm);

    topicSelect.addEventListener("change", function () {
      state.topicId = parseInt(topicSelect.value, 10) || null;
      resetForm();
      loadTasks();
    });

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      UI.clearFormErrors(form);
      if (!state.topicId) {
        UI.toast("Pirmiausia pasirinkite temą.", "warning");
        return;
      }
      const questionValue = question.value.trim();
      const answerValue = answer.value.trim();
      if (!questionValue) {
        UI.setFieldError(question, "Įveskite klausimą.");
        question.focus();
        return;
      }
      if (!answerValue) {
        UI.setFieldError(answer, "Įveskite teisingą atsakymą.");
        answer.focus();
        return;
      }
      const difficultyValue = parseInt(difficulty.value, 10);
      if ([1, 2, 3].indexOf(difficultyValue) === -1) {
        UI.setFieldError(difficulty, "Pasirinkite sudėtingumą nuo 1 iki 3.");
        difficulty.focus();
        return;
      }
      const payload = {
        question: questionValue,
        correct_answer: answerValue,
        difficulty: difficultyValue
      };
      const button = document.getElementById("task-submit");
      UI.loadingButton(button, true);
      let saved = false;
      try {
        if (state.editingId) {
          await API.request("/tasks/" + state.editingId, { method: "PUT", body: payload });
          UI.toast("Užduotis atnaujinta", "success");
        } else {
          await API.request("/topics/" + state.topicId + "/tasks", { method: "POST", body: payload });
          UI.toast("Užduotis sukurta", "success");
        }
        saved = true;
      } catch (error) {
        const message = UI.applyApiError(form, error);
        UI.toast(message, "error");
      } finally {
        UI.loadingButton(button, false);
        if (saved) {
          resetForm();
          loadTasks();
        }
      }
    });

    loadTopics();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
