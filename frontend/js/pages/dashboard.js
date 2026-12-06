(function () {
  function greeting() {
    const hour = new Date().getHours();
    if (hour < 12) return "Labas rytas";
    if (hour < 18) return "Laba diena";
    return "Labas vakaras";
  }

  function progressItem(topicSummary) {
    const topic = topicSummary.topic;
    const attempts = topicSummary.attempts_count;
    const correct = topicSummary.correct_count;
    const percent = attempts ? Math.round((correct / attempts) * 100) : 0;
    const badge = attempts
      ? '<span class="badge ' + (percent >= 70 ? "badge-success" : percent >= 40 ? "badge-warning" : "badge-danger") + '">' +
        percent + "%</span>"
      : '<span class="badge badge-outline">Nepradėta</span>';
    return '<div class="topic-progress">' +
      '<div class="topic-progress-head">' +
      '<a href="topic.html?id=' + topic.id + '">' + UI.escapeHtml(topic.title) + "</a>" +
      badge +
      "</div>" +
      '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + percent +
      '" aria-label="' + UI.escapeHtml(topic.title) + ' tikslumas">' +
      '<div class="progress-bar" style="width:' + percent + '%"></div></div>' +
      '<div class="topic-progress-meta"><span>' + correct + " / " + attempts + " teisingi bandymai</span>" +
      "<span>" + topicSummary.tasks_count + " " +
      UI.plural(topicSummary.tasks_count, ["užduotis", "užduotys", "užduočių"]) + "</span></div>" +
      "</div>";
  }

  function render(data, me) {
    const user = data.user || me;
    const username = user.username || API.getUsername() || "Mokinys";
    document.title = username + " panelė · MatematikaLab";
    document.getElementById("dashboard-avatar").textContent = (username.charAt(0) || "?").toUpperCase();
    document.getElementById("dashboard-title").textContent = greeting() + ", " + username + "!";
    document.getElementById("dashboard-subtitle").textContent =
      "Prisijungta kaip " + UI.roleLabel(user.role) + " · " + UI.formatDate(user.created_at);
    const roleBadge = document.getElementById("dashboard-role");
    roleBadge.textContent = UI.roleLabel(user.role);

    document.getElementById("stat-attempts").textContent = data.attempts_total;
    document.getElementById("stat-correct").textContent = data.correct_total;
    document.getElementById("stat-accuracy").innerHTML =
      Math.round((data.accuracy || 0) * 1000) / 10 + "<small> %</small>";
    document.getElementById("stat-topics").innerHTML =
      data.topics.filter(function (t) { return t.attempts_count > 0; }).length +
      "<small> / " + data.topics.length + "</small>";

    const container = document.getElementById("topic-progress");
    if (!data.topics.length) {
      container.innerHTML = UI.emptyState({
        icon: "book",
        title: "Temų dar nėra",
        text: "Kai administratorius sukurs temų, čia matysite savo progresą."
      });
      return;
    }
    container.innerHTML = data.topics.map(progressItem).join("");
  }

  async function load() {
    const errorBox = document.getElementById("dashboard-error");
    try {
      const results = await Promise.all([
        API.request("/users/me/dashboard"),
        API.request("/users/me")
      ]);
      const data = results[0];
      const me = results[1];
      API.saveSession(null, me.username);
      errorBox.hidden = true;
      render(data, me);
      Layout.refreshHeader();
    } catch (error) {
      errorBox.hidden = false;
      errorBox.innerHTML = '<div class="alert alert-error">' + UI.icon("alert", "icon-sm") +
        "<span>" + UI.escapeHtml(API.errorMessage(error)) + "</span>" +
        '<button type="button" class="btn btn-sm btn-outline" id="dashboard-retry">Bandyti dar kartą</button></div>';
      const retry = document.getElementById("dashboard-retry");
      if (retry) retry.addEventListener("click", load);
    }
  }

  function init() {
    if (!Auth.requireAuth()) return;
    load();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
