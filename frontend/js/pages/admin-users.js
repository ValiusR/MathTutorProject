(function () {
  const state = { users: [], skip: 0, limit: 10, myId: null };

  function roleBadgeClass(role) {
    return { student: "badge-primary", teacher: "badge-accent", admin: "badge-warning" }[role] || "badge-outline";
  }

  function row(user) {
    const isSelf = user.id === state.myId;
    const options = ["student", "teacher", "admin"].map(function (role) {
      return '<option value="' + role + '"' + (user.role === role ? " selected" : "") + ">" +
        UI.escapeHtml(UI.roleLabel(role)) + "</option>";
    }).join("");
    return "<tr>" +
      "<td class=\"mono\">#" + user.id + "</td>" +
      '<td><div class="row" style="gap:10px;flex-wrap:nowrap">' +
      '<span class="avatar" style="width:32px;height:32px;font-size:.8rem">' + UI.initials(user.username) + "</span>" +
      "<div><strong>" + UI.escapeHtml(user.username) + "</strong>" +
      (isSelf ? ' <span class="badge badge-outline">Tu</span>' : "") +
      '<div class="text-subtle" style="font-size:.78rem">' + UI.escapeHtml(UI.roleLabel(user.role)) + "</div></div>" +
      "</div></td>" +
      "<td>" +
      '<div class="row" style="gap:8px;flex-wrap:nowrap">' +
      '<select class="select" id="role-' + user.id + '" aria-label="Rolė naudotojui ' + UI.escapeHtml(user.username) + '"' +
      (isSelf ? " disabled" : "") + ' style="min-width:150px">' + options + "</select>" +
      '<span class="badge ' + roleBadgeClass(user.role) + '">' + UI.escapeHtml(UI.roleLabel(user.role)) + "</span>" +
      "</div></td>" +
      "<td class=\"nowrap\">" + UI.escapeHtml(UI.formatDate(user.created_at)) + "</td>" +
      '<td><div class="cell-actions">' +
      '<button type="button" class="btn btn-sm btn-outline" data-action="save" data-id="' + user.id + '"' +
      (isSelf ? " disabled" : "") + ">Išsaugoti</button>" +
      '<button type="button" class="btn btn-sm btn-danger-outline" data-action="delete" data-id="' + user.id + '"' +
      (isSelf ? " disabled" : "") + ">Šalinti</button>" +
      "</div></td>" +
      "</tr>";
  }

  function render() {
    const body = document.getElementById("user-table-body");
    const empty = document.getElementById("user-empty");
    document.getElementById("user-count").textContent = "Rodoma " + state.users.length + " " +
      UI.plural(state.users.length, ["naudotojas", "naudotojai", "naudotojų"]);
    if (!state.users.length) {
      body.innerHTML = '<tr><td colspan="5"></td></tr>';
      empty.hidden = false;
      empty.innerHTML = UI.emptyState({
        icon: "users",
        title: "Naudotojų nerasta",
        text: state.skip > 0 ? "Šiame puslapyje naudotojų nėra. Grįžkite atgal." : "Naudotojų sąrašas tuščias."
      });
    } else {
      empty.hidden = true;
      body.innerHTML = state.users.map(row).join("");
      body.querySelectorAll('[data-action="save"]').forEach(function (btn) {
        btn.addEventListener("click", function () { saveRole(btn, btn.dataset.id); });
      });
      body.querySelectorAll('[data-action="delete"]').forEach(function (btn) {
        const user = state.users.find(function (u) { return String(u.id) === btn.dataset.id; });
        btn.addEventListener("click", function () { removeUser(user); });
      });
    }
    UI.pagination(document.getElementById("users-pagination"), {
      page: Math.floor(state.skip / state.limit) + 1,
      hasPrev: state.skip > 0,
      hasNext: state.users.length === state.limit,
      onPrev: function () {
        state.skip = Math.max(0, state.skip - state.limit);
        load();
      },
      onNext: function () {
        state.skip += state.limit;
        load();
      }
    });
  }

  async function load() {
    const errorBox = document.getElementById("admin-error");
    try {
      state.users = await API.request("/users?skip=" + state.skip + "&limit=" + state.limit);
      errorBox.hidden = true;
      render();
    } catch (error) {
      document.getElementById("user-table-body").innerHTML = "";
      errorBox.hidden = false;
      errorBox.innerHTML = '<div class="alert alert-error">' + UI.icon("alert", "icon-sm") +
        "<span>" + UI.escapeHtml(API.errorMessage(error)) + "</span></div>";
    }
  }

  async function saveRole(button, id) {
    const select = document.getElementById("role-" + id);
    const role = select.value;
    const user = state.users.find(function (u) { return String(u.id) === String(id); });
    button.disabled = true;
    try {
      await API.request("/users/" + id + "/role", { method: "PUT", body: { role: role } });
      user.role = role;
      UI.toast("Rolė atnaujinta: " + UI.roleLabel(role), "success");
      render();
    } catch (error) {
      select.value = user.role;
      UI.toast(API.errorMessage(error), "error");
    } finally {
      button.disabled = false;
    }
  }

  async function removeUser(user) {
    const ok = await UI.confirm({
      title: "Pašalinti naudotoją?",
      message: "Naudotojas „" + user.username + "“ ir visi jo bandymai bus pašalinti negrįžtamai.",
      confirmLabel: "Pašalinti"
    });
    if (!ok) return;
    try {
      await API.request("/users/" + user.id, { method: "DELETE" });
      UI.toast("Naudotojas pašalintas", "success");
      if (state.users.length === 1 && state.skip > 0) state.skip -= state.limit;
      load();
    } catch (error) {
      UI.toast(API.errorMessage(error), "error");
    }
  }

  function init() {
    if (!Auth.requireAuth(["admin"])) return;
    state.myId = Auth.getUserId();
    load();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
