(function () {
  const state = { topics: [], tasks: [], topicId: null };

  function item(task) {
    return '<li class="admin-item">' +
      '<div style="min-width:0">' +
      '<div class="row" style="gap:8px"><span class="badge badge-outline">#' + task.id + "</span>" +
      UI.difficultyDots(task.difficulty) +
      "</div>" +
      '<h3 style="margin-top:8px">' + UI.escapeHtml(task.question) + "</h3>" +
      "</div>" +
      '<div class="item-actions">' +
      '<button type="button" class="btn btn-sm btn-outline" data-action="edit" data-id="' + task.id + '">' +
      UI.icon("edit", "icon-sm") + " Redaguoti</button>" +
      '<button type="button" class="btn btn-sm btn-danger-outline" data-action="delete" data-id="' + task.id + '">' +
      UI.icon("trash", "icon-sm") + " Šalinti</button>" +
      "</div></li>";
  }

  function setNewEnabled() {
    const button = document.getElementById("task-new");
    if (button) button.disabled = !state.topicId;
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
        text: "Šioje temoje dar nėra užduočių. Sukurkite pirmą paspaudę mygtuką „Nauja užduotis“."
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
    setNewEnabled();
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
        state.topicId = null;
        select.innerHTML = '<option value="">Nėra temų</option>';
        document.getElementById("task-list").innerHTML = "";
        document.getElementById("task-empty").hidden = false;
        document.getElementById("task-empty").innerHTML = UI.emptyState({
          icon: "book",
          title: "Pirmiausia sukurkite temą",
          text: "Užduotys kuriamos temų viduje. Eikite į temų valdymą ir sukurkite bent vieną temą.",
          action: '<a class="btn btn-outline" href="admin-topics.html">Temų valdymas</a>'
        });
        setNewEnabled();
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
      setNewEnabled();
      await loadTasks();
    } catch (error) {
      errorBox.hidden = false;
      errorBox.innerHTML = '<div class="alert alert-error">' + UI.icon("alert", "icon-sm") +
        "<span>" + UI.escapeHtml(API.errorMessage(error)) + "</span></div>";
    }
  }

  function openForm(task, correctAnswer) {
    const editing = Boolean(task);
    const form = document.createElement("form");
    form.className = "form";
    form.noValidate = true;
    form.innerHTML =
      '<div class="field">' +
        '<label class="label" for="task-question-input">Klausimas <span class="optional">privalomas</span></label>' +
        '<textarea class="textarea" id="task-question-input" name="question" rows="4" placeholder="Pvz., Išspręskite: 2x + 6 = 14. x = ?" required></textarea>' +
      "</div>" +
      '<div class="field">' +
        '<label class="label" for="task-answer-input">Teisingas atsakymas <span class="optional">privalomas</span></label>' +
        '<input class="input" id="task-answer-input" name="correct_answer" type="text" maxlength="100" placeholder="Pvz., 4" required>' +
        '<p class="hint">Matomas tik mokytojui ir administratoriui. Lyginant priimamas kablelis ir taškas.</p>' +
      "</div>" +
      '<div class="field">' +
        '<label class="label" for="task-difficulty-input">Sudėtingumas (1–3)</label>' +
        '<input class="input" id="task-difficulty-input" name="difficulty" type="number" min="1" max="3" step="1" value="1" required>' +
        '<p class="hint">Įveskite skaičių nuo 1 iki 3.</p>' +
      "</div>";

    const questionInput = form.elements.namedItem("question");
    const answerInput = form.elements.namedItem("correct_answer");
    const difficultyInput = form.elements.namedItem("difficulty");

    if (editing) {
      questionInput.value = task.question;
      answerInput.value = correctAnswer || "";
      difficultyInput.value = String(task.difficulty);
    }

    form.addEventListener("submit", function (event) { event.preventDefault(); });

    UI.openModal({
      title: editing ? "Redaguoti užduotį #" + task.id : "Nauja užduotis",
      body: form,
      actions: [
        { label: "Atšaukti", variant: "outline" },
        {
          label: editing ? "Atnaujinti" : "Sukurti",
          variant: "primary",
          onClick: async function () {
            UI.clearFormErrors(form);
            if (!state.topicId) {
              UI.toast("Pirmiausia pasirinkite temą.", "warning");
              return false;
            }

            const question = questionInput.value.trim();
            const answer = answerInput.value.trim();
            const difficulty = parseInt(difficultyInput.value, 10);

            if (!question) {
              UI.setFieldError(questionInput, "Įveskite klausimą.");
              questionInput.focus();
              return false;
            }
            if (!answer) {
              UI.setFieldError(answerInput, "Įveskite teisingą atsakymą.");
              answerInput.focus();
              return false;
            }
            if ([1, 2, 3].indexOf(difficulty) === -1) {
              UI.setFieldError(difficultyInput, "Pasirinkite sudėtingumą nuo 1 iki 3.");
              difficultyInput.focus();
              return false;
            }

            const payload = { question: question, correct_answer: answer, difficulty: difficulty };
            try {
              if (editing) {
                await API.request("/tasks/" + task.id, { method: "PUT", body: payload });
                UI.toast("Užduotis atnaujinta", "success");
              } else {
                await API.request("/topics/" + state.topicId + "/tasks", { method: "POST", body: payload });
                UI.toast("Užduotis sukurta", "success");
              }
              await loadTasks();
              return true;
            } catch (error) {
              const message = UI.applyApiError(form, error);
              UI.toast(message, "error");
              return false;
            }
          }
        }
      ],
      onOpen: function () { questionInput.focus(); }
    });
  }

  async function startEdit(task, trigger) {
    if (trigger) trigger.disabled = true;
    let answer = "";
    try {
      const data = await API.request("/tasks/" + task.id + "/answer");
      answer = data.correct_answer;
    } catch (error) {
      UI.toast("Nepavyko įkelti teisingo atsakymo: " + API.errorMessage(error), "warning");
    } finally {
      if (trigger) trigger.disabled = false;
    }
    openForm(task, answer);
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
      loadTasks();
    } catch (error) {
      UI.toast(API.errorMessage(error), "error");
    }
  }

  function init() {
    if (!Auth.requireAuth(["teacher", "admin"])) return;
    const topicSelect = document.getElementById("topic-select");

    topicSelect.addEventListener("change", function () {
      state.topicId = parseInt(topicSelect.value, 10) || null;
      setNewEnabled();
      loadTasks();
    });

    document.getElementById("task-new").addEventListener("click", function () {
      if (!state.topicId) {
        UI.toast("Pirmiausia pasirinkite temą.", "warning");
        return;
      }
      openForm(null, "");
    });

    loadTopics();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
