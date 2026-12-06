(function () {
  function topicCard(topic) {
    return '<a class="card card-hover card-link topic-card" href="topic.html?id=' + topic.id + '">' +
      '<div class="card-body">' +
      '<h3 class="card-title">' + UI.escapeHtml(topic.title) + "</h3>" +
      '<p class="card-text">' + UI.escapeHtml(topic.description || "Tema be aprašymo.") + "</p>" +
      "</div>" +
      "</a>";
  }

  async function loadTopics() {
    const container = document.getElementById("topics-preview");
    const errorBox = document.getElementById("topics-error");
    try {
      const topics = await API.request("/topics?limit=6", { auth: false });
      container.removeAttribute("aria-busy");
      if (!topics.length) {
        container.innerHTML = UI.emptyState({
          icon: "book",
          title: "Temų dar nėra",
          text: "Administratorius dar nesukūrė nė vienos temos. Užsukite vėliau.",
          action: '<a class="btn btn-outline" href="topics.html">Atidaryti temų sąrašą</a>'
        });
        return;
      }
      container.innerHTML = topics.map(topicCard).join("");
    } catch (error) {
      container.removeAttribute("aria-busy");
      container.innerHTML = "";
      errorBox.hidden = false;
      errorBox.innerHTML = '<div class="alert alert-error">' + UI.icon("alert", "icon-sm") +
        "<span>" + UI.escapeHtml(API.errorMessage(error)) + "</span></div>";
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadTopics);
  } else {
    loadTopics();
  }
})();
