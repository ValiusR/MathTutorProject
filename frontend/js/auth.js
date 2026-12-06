(function () {
  function decodeJwt(token) {
    if (!token) return null;
    const parts = token.split(".");
    if (parts.length < 2) return null;
    try {
      const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
      const binary = atob(padded);
      const bytes = Array.from(binary).map(function (ch) {
        return "%" + ("00" + ch.charCodeAt(0).toString(16)).slice(-2);
      }).join("");
      return JSON.parse(decodeURIComponent(bytes));
    } catch (_) {
      return null;
    }
  }

  function payload() {
    return decodeJwt(API.getAccess());
  }

  function getRole() {
    const data = payload();
    return data && data.role ? data.role : null;
  }

  function getUserId() {
    const data = payload();
    if (!data || data.sub == null) return null;
    const id = parseInt(data.sub, 10);
    return Number.isNaN(id) ? null : id;
  }

  function loggedIn() {
    return API.isLoggedIn();
  }

  function currentPath() {
    return window.location.pathname + window.location.search;
  }

  function redirectToLogin() {
    const target = "login.html?next=" + encodeURIComponent(currentPath());
    if (window.location.pathname.endsWith("/login.html")) return;
    window.location.replace(target);
  }

  function renderDenied(main, roles) {
    const labels = (roles || []).map(UI.roleLabel).join(", ");
    main.innerHTML = '<div class="container"><div class="empty-state" style="margin-top:48px">' +
      '<span class="empty-icon">' + UI.icon("shield", "icon-lg") + "</span>" +
      "<h3>Nepakanka teisių</h3>" +
      "<p>Ši peržiūra skirta: " + UI.escapeHtml(labels || "prisijungusiems naudotojams") +
      ". Prisijunkite su tinkama role arba grįžkite į pradžią.</p>" +
      '<div class="btn-group"><a class="btn" href="index.html">Į pradžią</a>' +
      '<a class="btn btn-outline" href="profile.html">Mano profilis</a></div></div></div>';
  }

  function requireAuth(roles) {
    const main = document.getElementById("main");
    if (!loggedIn()) {
      redirectToLogin();
      return false;
    }
    const role = getRole();
    if (roles && roles.length && roles.indexOf(role) === -1) {
      if (main) renderDenied(main, roles);
      else window.location.replace("index.html");
      return false;
    }
    return true;
  }

  async function logout() {
    await API.logout();
    window.location.href = "index.html";
  }

  async function fetchMe() {
    const user = await API.request("/users/me");
    if (user && user.username) API.saveSession(null, user.username);
    return user;
  }

  window.addEventListener("mt:auth-lost", function () {
    const path = window.location.pathname;
    if (path.endsWith("/login.html") || path.endsWith("/register.html")) return;
    redirectToLogin();
  });

  window.Auth = {
    decodeJwt,
    payload,
    getRole,
    getUserId,
    isLoggedIn: loggedIn,
    requireAuth,
    logout,
    fetchMe,
    redirectToLogin,
    currentPath
  };
})();
