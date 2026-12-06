(function () {
  const state = {
    taskId: null,
    task: null,
    role: null,
    userId: null
  };

  function canEditAttempt(attempt) {
    return state.userId === attempt.user_id || state.role === "admin";
  }

  function difficultyBadge(level) {
    return { 1: "badge-success", 2: "badge-warning", 3: "badge-danger" }[level] || "badge-primary";
  }

  function showFatal(title, text, notFound) {
    document.getElementById("task-layout").hidden = true;
    const box = document.getElementById("task-error");
    box.hidden = false;
    box.innerHTML = UI.emptyState({
      icon: notFound ? "search" : "alert",
      title: title,
      text: text,
      action: '<a class="btn btn-outline" href="topics.html">Grįžti į temų sąrašą</a>'
    });
  }

  function renderTask() {
    const task = state.task;
    document.title = "Užduotis #" + task.id + " · MatematikaLab";
    document.getElementById("crumb-task").textContent = "Užduotis #" + task.id;
    document.getElementById("question-title").textContent = task.question;
    document.getElementById("task-id").textContent = "#" + task.id;
    document.getElementById("side-id").textContent = "#" + task.id;
    document.getElementById("side-difficulty").innerHTML =
      '<span class="badge ' + difficultyBadge(task.difficulty) + '">' +
      UI.escapeHtml(UI.difficultyLabel(task.difficulty)) + "</span>";
    const diff = document.getElementById("task-difficulty");
    diff.className = "badge " + difficultyBadge(task.difficulty);
    diff.textContent = "Lygis " + task.difficulty + " · " + UI.difficultyLabel(task.difficulty);

    const sideTopic = document.getElementById("side-topic-link");
    sideTopic.href = "topic.html?id=" + task.topic_id;
    sideTopic.textContent = "Tema #" + task.topic_id;
    const crumb = document.getElementById("crumb-topic");
    crumb.href = "topic.html?id=" + task.topic_id;
    crumb.textContent = "Tema #" + task.topic_id;

    API.request("/topics/" + task.topic_id, { auth: false }).then(function (topic) {
      crumb.textContent = topic.title;
      sideTopic.textContent = topic.title;
      document.getElementById("crumb-topic").setAttribute("title", topic.title);
    }).catch(function () { /* breadcrumb lieka su ID */ });

    const revealArea = document.getElementById("reveal-area");
    if (state.role === "teacher" || state.role === "admin") {
      revealArea.hidden = false;
    }
  }

  function renderLoginPrompt() {
    document.getElementById("answer-area").innerHTML =
      '<div class="alert alert-info">' + UI.icon("lock", "icon-sm") +
      "<span>Norėdami pateikti atsakymą ir matyti savo bandymus, prisijunkite.</span>" +
      '<a class="btn btn-sm" href="login.html?next=' + encodeURIComponent(Auth.currentPath()) + '">Prisijungti</a></div>';
    document.getElementById("attempts-count").textContent = "0";
    document.getElementById("attempts-empty").hidden = false;
    document.getElementById("attempts-empty").innerHTML = UI.emptyState({
      icon: "lock",
      title: "Bandymai matomi prisijungus",
      text: "Prisijunkite, kad matytumėte savo sprendimų istoriją ir galėtumėte pridėti pastabas."
    });
  }

  function showResult(attempt) {
    const correct = attempt.is_correct;
    const mark = correct ? "check-circle" : "x-circle";
    const markClass = correct ? "is-correct" : "is-wrong";
    const title = correct ? "Teisingai!" : "Dar ne visai";
    const message = correct
      ? "Puiku, atsakymas teisingas. Galite spręsti kitą užduotį."
      : "Atsakymas neteisingas. Peržiūrėkite sprendimą ir bandykite dar kartą.";
    UI.openModal({
      title: title,
      body: '<div class="result-hero">' +
        '<span class="result-mark ' + markClass + '">' + UI.icon(mark, "icon-lg") + "</span>" +
        "<h3>" + UI.escapeHtml(title) + "</h3>" +
        "<p>" + UI.escapeHtml(message) + "</p>" +
        '<div class="result-answer">' + UI.escapeHtml(attempt.answer) + "</div>" +
        '<span class="badge ' + (correct ? "badge-success" : "badge-danger") + '">' +
        (correct ? "Teisingai" : "Neteisingai") + "</span>" +
        "</div>",
      actions: [
        {
          label: "Dar kartą",
          variant: "outline",
          onClick: function () {
            window.setTimeout(function () {
              const input = document.getElementById("answer-input");
              if (input) input.focus();
            }, 280);
          }
        },
        { label: "Uždaryti", variant: "primary" }
      ]
    });
  }

  function attemptItem(attempt) {
    const canEdit = canEditAttempt(attempt);
    const isMine = attempt.user_id === state.userId;
    const actions = [];
    if (canEdit) {
      actions.push('<button type="button" class="btn btn-sm btn-outline" data-action="note" data-id="' + attempt.id +
        '">' + UI.icon("edit", "icon-sm") + " Pastaba</button>");
      actions.push('<button type="button" class="btn btn-sm btn-danger-outline" data-action="delete" data-id="' + attempt.id +
        '">' + UI.icon("trash", "icon-sm") + " Šalinti</button>");
    }
    if (state.role === "teacher" || state.role === "admin") {
      actions.push('<a class="btn btn-sm btn-outline" href="review.html?topic=' + state.task.topic_id + "&task=" + attempt.task_id +
        '">' + UI.icon("attempt", "icon-sm") + " Vertinti</a>");
    }

    return '<li class="attempt-item">' +
      '<div class="attempt-top">' +
      '<div class="row">' +
      '<span class="attempt-answer">' + UI.escapeHtml(attempt.answer) + "</span>" +
      '<span class="badge ' + (attempt.is_correct ? "badge-success" : "badge-danger") + '">' +
      (attempt.is_correct ? "Teisingai" : "Neteisingai") + "</span>" +
      (isMine ? '<span class="badge badge-outline">Mano</span>' : "") +
      "</div>" +
      '<div class="meta-list"><span>' + UI.icon("clock", "icon-sm") + UI.escapeHtml(UI.formatDate(attempt.created_at)) + "</span>" +
      (state.role === "student" ? "" : "<span>" + UI.icon("user", "icon-sm") + "Naudotojas #" + attempt.user_id + "</span>") +
      "</div>" +
      "</div>" +
      (attempt.comment ? '<p class="attempt-note"><strong>Mokytojo komentaras:</strong> ' +
        UI.escapeHtml(attempt.comment) + "</p>" : "") +
      (attempt.student_note ? '<p class="attempt-note"><strong>Pastaba:</strong> ' +
        UI.escapeHtml(attempt.student_note) + "</p>" : "") +
      (actions.length ? '<div class="row" style="margin-top:12px">' + actions.join("") + "</div>" : "") +
      "</li>";
  }

  function openNoteModal(attempt) {
    const body = document.createElement("div");
    body.className = "field";
    body.innerHTML = '<label class="label" for="note-textarea">Asmeninė pastaba</label>' +
      '<textarea class="textarea" id="note-textarea" maxlength="500" placeholder="Pvz., reikia prisiminti bendrą vardiklį…">' +
      UI.escapeHtml(attempt.student_note || "") + "</textarea>" +
      '<p class="hint">Iki 500 simbolių. Pastaba matoma tik jums ir administratoriui.</p>';
    UI.openModal({
      title: "Redaguoti pastabą",
      body: body,
      actions: [
        { label: "Atšaukti", variant: "outline" },
        {
          label: "Išsaugoti",
          variant: "primary",
          onClick: async function () {
            const textarea = body.querySelector("textarea");
            const value = textarea.value.trim();
            await API.request("/attempts/" + attempt.id, {
              method: "PATCH",
              body: { student_note: value || null }
            });
            UI.toast("Pastaba išsaugota", "success");
            loadAttempts();
          }
        }
      ]
    });
  }

  async function deleteAttempt(attempt) {
    const ok = await UI.confirm({
      title: "Pašalinti bandymą?",
      message: "Bandymas bus pašalintas visam laikui. Šio veiksmo atšaukti negalima.",
      confirmLabel: "Pašalinti"
    });
    if (!ok) return;
    try {
      await API.request("/attempts/" + attempt.id, { method: "DELETE" });
      UI.toast("Bandymas pašalintas", "success");
      loadAttempts();
    } catch (error) {
      UI.toast(API.errorMessage(error), "error");
    }
  }

  function bindAttemptActions(attempts) {
    const list = document.getElementById("attempts-list");
    list.querySelectorAll('[data-action="note"]').forEach(function (btn) {
      const attempt = attempts.find(function (a) { return String(a.id) === btn.dataset.id; });
      btn.addEventListener("click", function () { openNoteModal(attempt); });
    });
    list.querySelectorAll('[data-action="delete"]').forEach(function (btn) {
      const attempt = attempts.find(function (a) { return String(a.id) === btn.dataset.id; });
      btn.addEventListener("click", function () { deleteAttempt(attempt); });
    });
  }

  async function loadAttempts() {
    const list = document.getElementById("attempts-list");
    const empty = document.getElementById("attempts-empty");
    const count = document.getElementById("attempts-count");
    const heading = document.getElementById("attempts-title");
    heading.textContent = state.role === "student" ? "Mano bandymai" : "Visi bandymai";
    list.innerHTML = '<li class="skeleton skeleton-line w-60"></li><li class="skeleton skeleton-line"></li>';
    try {
      const attempts = await API.request("/tasks/" + state.taskId + "/attempts?skip=0&limit=100");
      count.textContent = String(attempts.length);
      if (!attempts.length) {
        list.innerHTML = "";
        empty.hidden = false;
        empty.innerHTML = UI.emptyState({
          icon: "attempt",
          title: "Bandymų dar nėra",
          text: "Pateikite pirmą atsakymą – rezultatas pasirodys iškart.",
          action: '<a class="btn btn-outline" href="#answer-area">Pereiti prie atsakymo</a>'
        });
        return;
      }
      empty.hidden = true;
      list.innerHTML = attempts.map(attemptItem).join("");
      bindAttemptActions(attempts);
    } catch (error) {
      list.innerHTML = "";
      empty.hidden = false;
      empty.innerHTML = '<div class="alert alert-error">' + UI.icon("alert", "icon-sm") +
        "<span>" + UI.escapeHtml(API.errorMessage(error)) + "</span></div>";
    }
  }

  function setupAnswerForm() {
    const form = document.getElementById("answer-form");
    const input = document.getElementById("answer-input");
    const button = document.getElementById("submit-answer");
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      UI.clearFieldError(input);
      const answer = input.value.trim();
      if (!answer) {
        UI.setFieldError(input, "Įrašykite atsakymą.");
        input.focus();
        return;
      }
      UI.loadingButton(button, true);
      try {
        const attempt = await API.request(
          "/topics/" + state.task.topic_id + "/tasks/" + state.taskId + "/attempts",
          { method: "POST", body: { answer: answer } }
        );
        input.value = "";
        showResult(attempt);
        loadAttempts();
      } catch (error) {
        const message = UI.applyApiError(form, error);
        UI.toast(message, "error");
      } finally {
        UI.loadingButton(button, false);
      }
    });
    input.addEventListener("input", function () { UI.clearFieldError(input); });
  }

  function setupReveal() {
    const revealArea = document.getElementById("reveal-area");
    if (state.role !== "teacher" && state.role !== "admin") {
      revealArea.hidden = true;
      return;
    }
    revealArea.hidden = false;
    const button = document.getElementById("reveal-button");
    const value = document.getElementById("reveal-value");
    const hint = document.getElementById("reveal-hint");
    button.addEventListener("click", async function () {
      button.disabled = true;
      try {
        const data = await API.request("/tasks/" + state.taskId + "/answer");
        value.textContent = data.correct_answer;
        value.hidden = false;
        button.hidden = true;
        hint.textContent = "Teisingas atsakymas (matomas mokytojui / administratoriui).";
      } catch (error) {
        UI.toast(API.errorMessage(error), "error");
        button.disabled = false;
      }
    });
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    state.taskId = parseInt(params.get("task") || params.get("id"), 10);
    state.role = Auth.getRole();
    state.userId = Auth.getUserId();

    if (!state.taskId || state.taskId < 1) {
      showFatal("Užduotis nenurodyta", "Nuorodoje turi būti ?task=… arba ?id=….", true);
      return;
    }

    try {
      state.task = await API.request("/tasks/" + state.taskId, { auth: false });
    } catch (error) {
      showFatal("Užduotis nerasta", API.errorMessage(error), error && error.status === 404);
      return;
    }

    renderTask();
    setupReveal();

    if (!Auth.isLoggedIn()) {
      renderLoginPrompt();
      return;
    }

    setupAnswerForm();
    loadAttempts();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
