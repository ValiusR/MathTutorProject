(function () {
  const PER_PAGE = 9;
  const ICONS = ["book", "task", "target", "award", "star", "sparkle"];
  const state = { topics: [], query: "", sort: "id", page: 1 };

  function card(topic, index) {
    return '<a class="card card-hover card-link topic-card" href="topic.html?id=' + topic.id + '">' +
      '<div class="card-body">' +
      '<span class="topic-icon">' + UI.icon(ICONS[index % ICONS.length], "icon-lg") + "</span>" +
      '<h3 class="card-title">' + UI.escapeHtml(topic.title) + "</h3>" +
      '<p class="card-text">' + UI.escapeHtml(topic.description || "Tema be aprašymo.") + "</p>" +
      "</div>" +
      '<div class="card-foot"><span>Peržiūrėti temą</span>' + UI.icon("arrow-right", "icon-sm") + "</div>" +
      "</a>";
  }

  function filtered() {
    const query = state.query.trim().toLowerCase();
    let list = state.topics.filter(function (topic) {
      if (!query) return true;
      return String(topic.title).toLowerCase().indexOf(query) !== -1 ||
        String(topic.description || "").toLowerCase().indexOf(query) !== -1;
    });
    list = list.slice().sort(function (a, b) {
      if (state.sort === "title") return String(a.title).localeCompare(String(b.title), "lt");
      return a.id - b.id;
    });
    return list;
  }

  function render() {
    const grid = document.getElementById("topics-grid");
    const empty = document.getElementById("topics-empty");
    const pagination = document.getElementById("topics-pagination");
    const count = document.getElementById("topics-count");
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    if (state.page > pages) state.page = pages;
    const start = (state.page - 1) * PER_PAGE;
    const pageItems = list.slice(start, start + PER_PAGE);

    grid.removeAttribute("aria-busy");
    if (!list.length) {
      grid.innerHTML = "";
      empty.hidden = false;
      empty.innerHTML = UI.emptyState({
        icon: "search",
        title: "Pagal paiešką temų nerasta",
        text: state.query ? 'Nerasta temų, atitinkančių „' + state.query + '“.' : "Temų sąrašas kol kas tuščias.",
        action: state.query ? '<button type="button" class="btn btn-outline" id="clear-search">Išvalyti paiešką</button>' : ""
      });
      const clear = document.getElementById("clear-search");
      if (clear) {
        clear.addEventListener("click", function () {
          state.query = "";
          document.getElementById("topic-search").value = "";
          state.page = 1;
          render();
        });
      }
      pagination.innerHTML = "";
    } else {
      empty.hidden = true;
      grid.innerHTML = pageItems.map(function (topic, i) { return card(topic, start + i); }).join("");
      UI.pagination(pagination, {
        page: state.page,
        hasPrev: state.page > 1,
        hasNext: state.page < pages,
        onPrev: function () { state.page -= 1; render(); window.scrollTo({ top: 0, behavior: "smooth" }); },
        onNext: function () { state.page += 1; render(); window.scrollTo({ top: 0, behavior: "smooth" }); }
      });
    }
    count.textContent = "Rodoma " + list.length + " iš " + state.topics.length;
  }

  async function load() {
    const errorBox = document.getElementById("topics-error");
    const grid = document.getElementById("topics-grid");
    try {
      state.topics = await API.request("/topics?skip=0&limit=100", { auth: false });
      errorBox.hidden = true;
      render();
    } catch (error) {
      grid.removeAttribute("aria-busy");
      grid.innerHTML = "";
      errorBox.hidden = false;
      errorBox.innerHTML = '<div class="alert alert-error">' + UI.icon("alert", "icon-sm") +
        "<span>" + UI.escapeHtml(API.errorMessage(error)) + "</span>" +
        '<button type="button" class="btn btn-sm btn-outline" id="topics-retry">Bandyti dar kartą</button></div>';
      const retry = document.getElementById("topics-retry");
      if (retry) retry.addEventListener("click", function () { load(); });
    }
  }

  function init() {
    const search = document.getElementById("topic-search");
    const sort = document.getElementById("topic-sort");
    search.addEventListener("input", function () {
      state.query = search.value;
      state.page = 1;
      render();
    });
    sort.addEventListener("change", function () {
      state.sort = sort.value;
      state.page = 1;
      render();
    });
    load();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
