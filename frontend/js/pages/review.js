(function () {
  const state = { topics: [], tasks: [], topicId: null, taskId: null, attempts: [], onlyWrong: false };

  function attemptRow(attempt) {
    const comment = attempt.comment
      ? '<span title="' + UI.escapeHtml(attempt.comment) + '">' + UI.escapeHtml(attempt.comment) + "</span>"
      : '<span class="text-subtle">–</span>';
    const note = attempt.student_note
      ? '<div class="text-subtle" style="font-size:.78rem">Pastaba: ' + UI.escapeHtml(attempt.student_note) + "</div>"
      : "";
    return "<tr>" +
      '<td class="mono">#' + attempt.id + "</td>" +
      '<td class="nowrap">Naudotojas #' + attempt.user_id + "</td>" +
      '<td class="mono"><strong>' + UI.escapeHtml(attempt.answer) + "</strong></td>" +
      '<td><span class="badge ' + (attempt.is_correct ? "badge-success" : "badge-danger") + '">' +
      (attempt.is_correct ? "Teisingai" : "Neteisingai") + "</span></td>" +
      '<td class="comment-cell">' + comment + note + "</td>" +
      '<td class="nowrap">' + UI.escapeHtml(UI.formatDate(attempt.created_at)) + "</td>" +
      '<td><div class="cell-actions"><button type="button" class="btn btn-sm btn-outline" data-review="' +
      attempt.id + '">Vertinti</button></div></td>' +
      "</tr>";
  }

  function renderTaskInfo() {
    const task = state.tasks.find(function (t) { return t.id === state.taskId; });
    const container = document.getElementById("task-info");
    const label = document.getElementById("review-task-label");
    if (!task) {
      label.textContent = "–";
      container.innerHTML = '<p class="card-text">Užduotis nepasirinkta.</p>';
      return;
    }
    label.textContent = "Užduotis #" + task.id;
    container.innerHTML =
      '<div class="row"><span class="badge badge-outline">#' + task.id + "</span>" +
      UI.difficultyDots(task.difficulty) + "</div>" +
      '<p style="color:var(--text);font-weight:600">' + UI.escapeHtml(task.question) + "</p>" +
      '<div class="meta-list"><span>' + UI.icon("attempt", "icon-sm") + "Rodoma bandymų: " + state.attempts.length + "</span></div>" +
      '<a class="btn btn-sm btn-outline" href="task.html?topic=' + task.topic_id + "&task=" + task.id + '">Atidaryti užduotį</a>';
  }

  function renderAttempts() {
    const body = document.getElementById("review-table-body");
    const empty = document.getElementById("review-empty");
    document.getElementById("attempt-count").textContent = state.attempts.length + " " + UI.plural(state.attempts.length, ["bandymas", "bandymai", "bandymu"]);
    if (!state.attempts.length) {
      body.innerHTML = '<tr><td colspan="7"></td></tr>';
      empty.hidden = false;
      empty.innerHTML = UI.emptyState({
        icon: "attempt",
        title: "Bandymų nerasta",
        text: state.onlyWrong
          ? "Nėra neteisingų bandymų pagal pasirinktus filtrus."
          : "Šios užduoties dar niekas nespresdavo.",
        action: state.onlyWrong
          ? '<button type="button" class="btn btn-outline" id="clear-wrong-filter">Rodyti visus</button>'
          : ""
      });
      const clear = document.getElementById("clear-wrong-filter");
      if (clear) {
        clear.addEventListener("click", function () {
          document.getElementById("only-wrong").checked = false;
          state.onlyWrong = false;
          loadAttempts();
        });
      }
    } else {
      empty.hidden = true;
      body.innerHTML = state.attempts.map(attemptRow).join("");
      body.querySelectorAll("[data-review]").forEach(function (btn) {
        const attempt = state.attempts.find(function (a) { return String(a.id) === btn.dataset.review; });
        btn.addEventListener("click", function () { openReview(attempt); });
      });
    }
    renderTaskInfo();
  }

  function openReview(attempt) {
    const body = document.createElement("div");
    body.className = "stack";
    body.innerHTML =
      '<div class="attempt-note"><strong>Atsakymas:</strong> <span class="mono">' + UI.escapeHtml(attempt.answer) +
      "</span><br><strong>Mokinys:</strong> Naudotojas #" + attempt.user_id + "</div>" +
      '<div class="field"><span class="label">Įvertinimas</span>' +
      '<div class="radio-group">' +
      '<label class="radio-card"><input type="radio" name="review_correct" value="true"' +
      (attempt.is_correct ? " checked" : "") + "> Teisingai</label>" +
      '<label class="radio-card"><input type="radio" name="review_correct" value="false"' +
      (!attempt.is_correct ? " checked" : "") + "> Neteisingai</label>" +
      "</div></div>" +
      '<div class="field"><label class="label" for="review-comment">Komentaras <span class="optional">neprivalomas</span></label>' +
      '<textarea class="textarea" id="review-comment" maxlength="500" placeholder="Paaiškinimas mokiniui (iki 500 simbolių)">' +
      UI.escapeHtml(attempt.comment || "") + "</textarea>" +
      '<p class="hint">Komentarą matys mokinys savo bandymų sąraše.</p></div>';

    UI.openModal({
      title: "Vertinti bandymą #" + attempt.id,
      size: "lg",
      body: body,
      actions: [
        { label: "Atšaukti", variant: "outline" },
        {
          label: "Išsaugoti įvertinimą",
          variant: "primary",
          onClick: async function () {
            const checked = body.querySelector('input[name="review_correct"]:checked');
            const comment = body.querySelector("#review-comment").value.trim();
            await API.request("/attempts/" + attempt.id, {
              method: "PUT",
              body: {
                is_correct: checked ? checked.value === "true" : attempt.is_correct,
                comment: comment || null
              }
            });
            UI.toast("Įvertinimas išsaugotas", "success");
            loadAttempts();
          }
        }
      ]
    });
  }

  async function loadAttempts() {
    const body = document.getElementById("review-table-body");
    const errorBox = document.getElementById("review-error");
    if (!state.topicId || !state.taskId) {
      state.attempts = [];
      renderAttempts();
      return;
    }
    body.innerHTML = '<tr><td colspan="7"><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line w-60"></div></td></tr>';
    const params = new URLSearchParams();
    params.set("limit", "100");
    if (state.onlyWrong) params.set("is_correct", "false");
    try {
      state.attempts = await API.request(
        "/topics/" + state.topicId + "/tasks/" + state.taskId + "/attempts?" + params.toString()
      );
      errorBox.hidden = true;
      renderAttempts();
    } catch (error) {
      body.innerHTML = "";
      errorBox.hidden = false;
      errorBox.innerHTML = '<div class="alert alert-error">' + UI.icon("alert", "icon-sm") +
        "<span>" + UI.escapeHtml(API.errorMessage(error)) + "</span></div>";
    }
  }

  async function loadTasks(preferredTaskId) {
    const select = document.getElementById("review-task");
    select.disabled = true;
    select.innerHTML = '<option value="">Kraunama…</option>';
    state.tasks = [];
    state.taskId = null;
    try {
      state.tasks = await API.request("/topics/" + state.topicId + "/tasks?skip=0&limit=100", { auth: false });
      if (!state.tasks.length) {
        select.innerHTML = '<option value="">Užduočių nėra</option>';
        select.disabled = false;
        state.attempts = [];
        renderAttempts();
        return;
      }
      const chosen = state.tasks.find(function (t) { return t.id === preferredTaskId; }) || state.tasks[0];
      state.taskId = chosen.id;
      select.innerHTML = state.tasks.map(function (task) {
        return '<option value="' + task.id + '">#' + task.id + " · " + UI.escapeHtml(task.question.slice(0, 70)) +
          (task.question.length > 70 ? "…" : "") + "</option>";
      }).join("");
      select.value = String(state.taskId);
      select.disabled = false;
      syncUrl();
      await loadAttempts();
    } catch (error) {
      select.innerHTML = '<option value="">Klaida</option>';
      select.disabled = false;
      UI.toast(API.errorMessage(error), "error");
    }
  }

  function syncUrl() {
    if (!state.topicId) return;
    const params = new URLSearchParams();
    params.set("topic", String(state.topicId));
    if (state.taskId) params.set("task", String(state.taskId));
    history.replaceState(null, "", "review.html?" + params.toString());
  }

  async function loadTopics() {
    const errorBox = document.getElementById("review-error");
    const select = document.getElementById("review-topic");
    try {
      state.topics = await API.request("/topics?skip=0&limit=100", { auth: false });
      if (!state.topics.length) {
        select.innerHTML = '<option value="">Nėra temų</option>';
        state.attempts = [];
        renderAttempts();
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const requestedTopic = parseInt(params.get("topic"), 10);
      const requestedTask = parseInt(params.get("task"), 10);
      const chosen = state.topics.find(function (t) { return t.id === requestedTopic; }) || state.topics[0];
      state.topicId = chosen.id;
      select.innerHTML = state.topics.map(function (topic) {
        return '<option value="' + topic.id + '">' + UI.escapeHtml(topic.title) + "</option>";
      }).join("");
      select.value = String(state.topicId);
      errorBox.hidden = true;
      await loadTasks(requestedTask);
    } catch (error) {
      errorBox.hidden = false;
      errorBox.innerHTML = '<div class="alert alert-error">' + UI.icon("alert", "icon-sm") +
        "<span>" + UI.escapeHtml(API.errorMessage(error)) + "</span></div>";
    }
  }

  function init() {
    if (!Auth.requireAuth(["teacher", "admin"])) return;
    const topicSelect = document.getElementById("review-topic");
    const taskSelect = document.getElementById("review-task");
    const onlyWrong = document.getElementById("only-wrong");

    topicSelect.addEventListener("change", function () {
      state.topicId = parseInt(topicSelect.value, 10) || null;
      loadTasks(null);
    });
    taskSelect.addEventListener("change", function () {
      state.taskId = parseInt(taskSelect.value, 10) || null;
      syncUrl();
      loadAttempts();
    });
    onlyWrong.addEventListener("change", function () {
      state.onlyWrong = onlyWrong.checked;
      loadAttempts();
    });
    document.getElementById("review-refresh").addEventListener("click", loadAttempts);

    loadTopics();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
