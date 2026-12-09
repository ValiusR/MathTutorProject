(function () {
  const state = { topics: [] };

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
    document.getElementById("topic-count").textContent = state.topics.length + " " + UI.plural(state.topics.length, ["tema", "temos", "temų"]);
    if (!state.topics.length) {
      list.innerHTML = "";
      empty.hidden = false;
      empty.innerHTML = UI.emptyState({
        icon: "book",
        title: "Temų dar nėra",
        text: "Sukurkite pirmą temą paspaudę mygtuką „Nauja tema“."
      });
      return;
    }
    empty.hidden = true;
    list.innerHTML = state.topics.map(item).join("");
    list.querySelectorAll('[data-action="edit"]').forEach(function (btn) {
      const topic = state.topics.find(function (t) { return String(t.id) === btn.dataset.id; });
      btn.addEventListener("click", function () { openForm(topic); });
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

  function openForm(topic) {
    const editing = Boolean(topic);
    const form = document.createElement("form");
    form.className = "form";
    form.noValidate = true;
    form.innerHTML =
      '<div class="field">' +
        '<label class="label" for="topic-title-input">Pavadinimas <span class="optional">privalomas</span></label>' +
        '<input class="input" id="topic-title-input" name="title" type="text" maxlength="100" placeholder="Pvz., Trupmenos" required>' +
        '<p class="hint">1–100 simbolių, unikalus pavadinimas.</p>' +
      "</div>" +
      '<div class="field">' +
        '<label class="label" for="topic-description-input">Aprašymas <span class="optional">neprivalomas</span></label>' +
        '<textarea class="textarea" id="topic-description-input" name="description" maxlength="2000" placeholder="Trumpas temos aprašymas mokiniams"></textarea>' +
        '<p class="hint">Iki 2000 simbolių.</p>' +
      "</div>";

    const titleInput = form.elements.namedItem("title");
    const descriptionInput = form.elements.namedItem("description");
    if (editing) {
      titleInput.value = topic.title;
      descriptionInput.value = topic.description || "";
    }

    form.addEventListener("submit", function (event) { event.preventDefault(); });

    UI.openModal({
      title: editing ? "Redaguoti temą #" + topic.id : "Nauja tema",
      body: form,
      actions: [
        { label: "Atšaukti", variant: "outline" },
        {
          label: editing ? "Atnaujinti" : "Sukurti",
          variant: "primary",
          onClick: async function () {
            UI.clearFormErrors(form);
            const title = titleInput.value.trim();
            const description = descriptionInput.value.trim();

            if (!title) {
              UI.setFieldError(titleInput, "Įveskite temos pavadinimą.");
              titleInput.focus();
              return false;
            }
            if (description.length > 2000) {
              UI.setFieldError(descriptionInput, "Aprašymas per ilgas (iki 2000).");
              descriptionInput.focus();
              return false;
            }

            try {
              if (editing) {
                await API.request("/topics/" + topic.id, { method: "PUT", body: { title: title, description: description } });
                UI.toast("Tema atnaujinta", "success");
              } else {
                await API.request("/topics", { method: "POST", body: { title: title, description: description } });
                UI.toast("Tema sukurta", "success");
              }
              await load();
              return true;
            } catch (error) {
              const message = UI.applyApiError(form, error);
              UI.toast(message, "error");
              if (error && error.status === 409) UI.setFieldError(titleInput, "Toks pavadinimas jau egzistuoja.");
              return false;
            }
          }
        }
      ],
      onOpen: function () { titleInput.focus(); }
    });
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
      load();
    } catch (error) {
      UI.toast(API.errorMessage(error), "error");
    }
  }

  function init() {
    if (!Auth.requireAuth(["admin"])) return;
    document.getElementById("topic-new").addEventListener("click", function () { openForm(null); });
    load();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
