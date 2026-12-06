(function () {
  const state = { targetId: null, user: null, myId: null, myRole: null, isSelf: false };

  function roleBadgeClass(role) {
    return { student: "badge-primary", teacher: "badge-accent", admin: "badge-warning" }[role] || "badge-outline";
  }

  function showError(title, text, actionHtml) {
    document.getElementById("profile-content").hidden = true;
    const box = document.getElementById("profile-error");
    box.hidden = false;
    box.innerHTML = UI.emptyState({
      icon: "shield",
      title: title,
      text: text,
      action: actionHtml || '<a class="btn btn-outline" href="index.html">Į pradžią</a>'
    });
  }

  function render() {
    const user = state.user;
    document.title = user.username + " · Profilis · MatematikaLab";
    document.getElementById("profile-avatar").textContent = (user.username.charAt(0) || "?").toUpperCase();
    document.getElementById("profile-name").textContent = user.username;
    document.getElementById("profile-id").textContent = "#" + user.id;
    document.getElementById("profile-created").textContent = "Prisijungta: " + UI.formatDate(user.created_at);
    const roleBadge = document.getElementById("profile-role");
    roleBadge.className = "badge " + roleBadgeClass(user.role);
    roleBadge.textContent = UI.roleLabel(user.role);

    document.getElementById("info-id").textContent = "#" + user.id;
    document.getElementById("info-username").textContent = user.username;
    document.getElementById("info-role").textContent = UI.roleLabel(user.role);
    document.getElementById("info-created").textContent = UI.formatDate(user.created_at);

    const isSelf = user.id === state.myId;
    document.getElementById("profile-eyebrow").textContent = isSelf
      ? "Mano paskyra"
      : "Administratoriaus peržiūra";
    document.getElementById("profile-title").textContent = isSelf ? "Mano profilis" : "Naudotojo profilis";

    if (state.myRole === "admin") {
      const controls = document.getElementById("admin-controls");
      controls.hidden = false;
      const select = document.getElementById("role-select");
      select.value = user.role;
      select.disabled = isSelf;
      document.getElementById("save-role").disabled = isSelf;
      document.getElementById("delete-user").disabled = isSelf;
      document.getElementById("admin-hint").textContent = isSelf
        ? "Negalima keisti savo rolės arba pašalinti savęs."
        : "Pakeitimai taikomi iš karto. Naudotojo pašalinimas negrįžtamas.";
      document.getElementById("back-to-users").hidden = isSelf;
    } else {
      document.getElementById("admin-controls").hidden = true;
    }
  }

  async function load() {
    try {
      state.user = await API.request("/users/" + state.targetId);
      render();
    } catch (error) {
      if (error && error.status === 403) {
        showError("Nepakanka teisių", "Galima peržiūrėti tik savo profilį.", '<a class="btn btn-outline" href="profile.html">Mano profilis</a>');
      } else if (error && error.status === 404) {
        showError("Naudotojas nerastas", "Šis naudotojas galėjo būti pašalintas.", '<a class="btn btn-outline" href="admin-users.html">Naudotojų sąrašas</a>');
      } else {
        showError("Nepavyko įkelti profilio", API.errorMessage(error), '<button type="button" class="btn btn-outline" id="profile-retry">Bandyti dar kartą</button>');
        const retry = document.getElementById("profile-retry");
        if (retry) retry.addEventListener("click", function () {
          document.getElementById("profile-error").hidden = true;
          document.getElementById("profile-content").hidden = false;
          load();
        });
      }
    }
  }

  function initAdminActions() {
    const save = document.getElementById("save-role");
    save.addEventListener("click", async function () {
      const select = document.getElementById("role-select");
      const role = select.value;
      if (role === state.user.role) {
        UI.toast("Rolė nepakeista.", "info");
        return;
      }
      save.disabled = true;
      try {
        state.user = await API.request("/users/" + state.user.id + "/role", {
          method: "PUT",
          body: { role: role }
        });
        render();
        UI.toast("Rolė atnaujinta: " + UI.roleLabel(role), "success");
      } catch (error) {
        UI.toast(API.errorMessage(error), "error");
        select.value = state.user.role;
      } finally {
        save.disabled = false;
      }
    });

    document.getElementById("delete-user").addEventListener("click", async function () {
      if (state.isSelf) return;
      const ok = await UI.confirm({
        title: "Pašalinti naudotoją?",
        message: "Naudotojas „" + state.user.username + "“ ir visi jo bandymai bus pašalinti negrįžtamai.",
        confirmLabel: "Pašalinti"
      });
      if (!ok) return;
      try {
        await API.request("/users/" + state.user.id, { method: "DELETE" });
        UI.toast("Naudotojas pašalintas", "success");
        window.location.href = "admin-users.html";
      } catch (error) {
        UI.toast(API.errorMessage(error), "error");
      }
    });
  }

  function init() {
    if (!Auth.requireAuth()) return;
    state.myId = Auth.getUserId();
    state.myRole = Auth.getRole();
    const params = new URLSearchParams(window.location.search);
    const requested = parseInt(params.get("id"), 10);
    state.targetId = requested && requested > 0 ? requested : state.myId;
    state.isSelf = state.targetId === state.myId;

    if (state.myRole !== "admin" && !state.isSelf) {
      showError("Nepakanka teisių", "Galima peržiūrėti tik savo profilį.", '<a class="btn btn-outline" href="profile.html">Mano profilis</a>');
      return;
    }

    initAdminActions();
    load();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
