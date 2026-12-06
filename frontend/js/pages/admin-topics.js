(function () {
  const state = { topics: [], editingId: null };

  function item(topic) {
    const description = topic.description || "Aprašymo nėra.";
    return '<li class="admin-item">' +
      "<div style=\"min-width:0\">" +
      '<div class="row" style="gap:8px"><span class="badge badge-outline">#' + topic.id + "</span>" +
      "<h3>" + UI.escapeHtml(topic.title) + "</h3></div>" +
      '<p class="text-muted" style="margin-top:4px">' + UI.escapeHtml(description) + "</p>" +
      "</div>" +
      '<div class="item-actions">' +
      '<button type="button" class="btn btn-sm btn-outline" data-action="edit" data-id="' + topic.id + '">' +
      UI.icon("edit", "icon-sm") + " Redaguoti</button>" +
      '<button type="button" class="btn btn-sm btn-danger-outline" data-action="delete" data-id="' + topic.id + '">' +
      UI.icon("trash", "icon-sm") + " Šalinti</button>" +
      "</div></li>";
  }

  function render() {
    const list = document.getElementById("topic-list");
    const empty = document.getElementById("topic-empty");
    document.getElementById("topic-count").textContent = state.topics.length + " " + UI.plural(state.topics.length, ["tema", "temos", "temu"]);
    if (!state.topics.length) {
      list.innerHTML = "";
      empty.hidden = false;
      empty.innerHTML = UI.emptyState({
        icon: "book",
        title: "Temų dar nėra",
        text: "Sukurkite pirmą temą dešinėje esančioje formoje."
      });
      return;
    }
    empty.hidden = true;
    list.innerHTML = state.topics.map(item).join("");
    list.querySelectorAll('[data-action="edit"]').forEach(function (btn) {
      const topic = state.topics.find(function (t) { return String(t.id) === btn.dataset.id; });
      btn.addEventListener("click", function () { startEdit(topic); });
    });
    list.querySelectorAll('[data-action="delete"]').forEach(function (btn) {
      const topic = state.topics.find(function (t) { return String(t.id) === btn.dataset.id; });
      btn.addEventListener("click", function () { remove(topic); });
    });
  }

  async function load() {
    const errorBox = document.getElementById("admin-error");
    try {
      state.topics = await API.request("/topics?skip=0&limit=100", { auth: false });
      errorBox.hidden = true;
      render();
    } catch (error) {
      errorBox.hidden = false;
      errorBox.innerHTML = '<div class="alert alert-error">' + UI.icon("alert", "icon-sm") +
        "<span>" + UI.escapeHtml(API.errorMessage(error)) + "</span></div>";
    }
  }

  function resetForm() {
    state.editingId = null;
    document.getElementById("topic-form").reset();
    document.getElementById("topic-id").value = "";
    document.getElementById("form-title").textContent = "Nauja tema";
    document.getElementById("form-mode").textContent = "Kūrimas";
    document.getElementById("topic-submit").textContent = "Sukurti temą";
    document.getElementById("topic-cancel").hidden = true;
    UI.clearFormErrors(document.getElementById("topic-form"));
  }

  function startEdit(topic) {
    state.editingId = topic.id;
    const form = document.getElementById("topic-form");
    document.getElementById("topic-id").value = String(topic.id);
    document.getElementById("topic-title-input").value = topic.title;
    document.getElementById("topic-description-input").value = topic.description || "";
    document.getElementById("form-title").textContent = "Redaguoti temą #" + topic.id;
    document.getElementById("form-mode").textContent = "Redagavimas";
    document.getElementById("topic-submit").textContent = "Atnaujinti temą";
    document.getElementById("topic-cancel").hidden = false;
    UI.clearFormErrors(form);
    document.getElementById("topic-form").scrollIntoView({ behavior: "smooth", block: "start" });
    document.getElementById("topic-title-input").focus();
  }

  async function remove(topic) {
    const ok = await UI.confirm({
      title: "Pašalinti temą?",
      message: "Tema „" + topic.title + "“ bus pašalinta kartu su visomis jos užduotimis ir bandymais.",
      confirmLabel: "Pašalinti"
    });
    if (!ok) return;
    try {
      await API.request("/topics/" + topic.id, { method: "DELETE" });
      UI.toast("Tema pašalinta", "success");
      if (state.editingId === topic.id) resetForm();
      load();
    } catch (error) {
      UI.toast(API.errorMessage(error), "error");
    }
  }

  function init() {
    if (!Auth.requireAuth(["admin"])) return;
    const form = document.getElementById("topic-form");
    const titleInput = document.getElementById("topic-title-input");
    document.getElementById("topic-cancel").addEventListener("click", resetForm);

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      UI.clearFormErrors(form);
      const title = titleInput.value.trim();
      const description = document.getElementById("topic-description-input").value.trim();
      if (!title) {
        UI.setFieldError(titleInput, "Įveskite temos pavadinimą.");
        titleInput.focus();
        return;
      }
      if (description.length > 2000) {
        UI.setFieldError(document.getElementById("topic-description-input"), "Aprašymas per ilgas (iki 2000).");
        return;
      }
      const button = document.getElementById("topic-submit");
      UI.loadingButton(button, true);
      let saved = false;
      try {
        if (state.editingId) {
          await API.request("/topics/" + state.editingId, { method: "PUT", body: { title: title, description: description } });
          UI.toast("Tema atnaujinta", "success");
        } else {
          await API.request("/topics", { method: "POST", body: { title: title, description: description } });
          UI.toast("Tema sukurta", "success");
        }
        saved = true;
      } catch (error) {
        const message = UI.applyApiError(form, error);
        UI.toast(message, "error");
        if (error && error.status === 409) UI.setFieldError(titleInput, "Toks pavadinimas jau egzistuoja.");
      } finally {
        UI.loadingButton(button, false);
        if (saved) {
          resetForm();
          load();
        }
      }
    });

    load();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
