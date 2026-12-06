(function () {
  const FONT_HREF = "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap";

  const NAV_ITEMS = [
    { href: "index.html", label: "Pradžia", icon: "home" },
    { href: "topics.html", label: "Temos", icon: "book", active: ["topic.html", "task.html"] },
    { href: "dashboard.html", label: "Panelė", icon: "chart", roles: ["student"] },
    { href: "review.html", label: "Peržiūra", icon: "attempt", roles: ["teacher", "admin"] },
    { href: "admin-tasks.html", label: "Užduotys", icon: "task", roles: ["teacher", "admin"] },
    { href: "admin-topics.html", label: "Temų valdymas", icon: "edit", roles: ["admin"] },
    { href: "admin-users.html", label: "Naudotojai", icon: "users", roles: ["admin"] }
  ];

  function ensureFonts() {
    if (document.querySelector('link[data-mt-fonts]')) return;
    const preconnect = document.createElement("link");
    preconnect.rel = "preconnect";
    preconnect.href = "https://fonts.googleapis.com";
    const preconnect2 = document.createElement("link");
    preconnect2.rel = "preconnect";
    preconnect2.href = "https://fonts.gstatic.com";
    preconnect2.crossOrigin = "anonymous";
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = FONT_HREF;
    stylesheet.dataset.mtFonts = "true";
    document.head.appendChild(preconnect);
    document.head.appendChild(preconnect2);
    document.head.appendChild(stylesheet);
  }

  function ensureSkipLink() {
    if (document.querySelector(".skip-link")) return;
    const link = document.createElement("a");
    link.className = "skip-link";
    link.href = "#main";
    link.textContent = "Pereiti prie turinio";
    document.body.insertBefore(link, document.body.firstChild);
    link.addEventListener("click", function () {
      const main = document.getElementById("main");
      if (main) {
        main.setAttribute("tabindex", "-1");
        window.setTimeout(function () { main.focus(); }, 0);
      }
    });
  }

  function currentFile() {
    const file = window.location.pathname.split("/").pop();
    return file || "index.html";
  }

  function isActive(item, file) {
    if (item.href === file) return true;
    return Boolean(item.active && item.active.indexOf(file) !== -1);
  }

  function visibleItems() {
    const role = Auth.getRole();
    const logged = Auth.isLoggedIn();
    return NAV_ITEMS.filter(function (item) {
      if (item.auth && !logged) return false;
      if (item.roles && (!role || item.roles.indexOf(role) === -1)) return false;
      return true;
    });
  }

  function renderHeader() {
    const header = document.getElementById("site-header");
    if (!header) return;
    const file = currentFile();
    const logged = Auth.isLoggedIn();
    const username = API.getUsername() || (logged ? "Paskyra" : "");

    const nav = visibleItems().map(function (item) {
      const active = isActive(item, file);
      return '<li><a class="nav-link" href="' + item.href + '"' +
        (active ? ' aria-current="page"' : "") + ">" + UI.icon(item.icon, "icon-sm") +
        "<span>" + UI.escapeHtml(item.label) + "</span></a></li>";
    }).join("");

    let actions;
    if (logged) {
      actions = '<a class="header-user" href="profile.html" title="Mano profilis">' +
        '<span class="avatar">' + UI.initials(username) + "</span>" +
        '<span class="user-name">' + UI.escapeHtml(username) + "</span>" +
        "</a>" +
        '<button type="button" class="btn btn-ghost btn-icon" data-action="logout" aria-label="Atsijungti" title="Atsijungti">' +
        UI.icon("logout") + "</button>";
    } else {
      actions = '<a class="btn btn-outline btn-sm btn-login" href="login.html" aria-label="Prisijungti" title="Prisijungti">' +
        UI.icon("login", "icon-sm") + "<span>Prisijungti</span></a>" +
        '<a class="btn btn-sm btn-register" href="register.html">Registruotis</a>';
    }

    header.innerHTML = '<div class="container header-inner">' +
      '<a class="brand" href="index.html" aria-label="MatematikaLab – pradžia">' +
      '<span class="brand-mark" aria-hidden="true">∑</span>' +
      '<span class="brand-text">Matematika<span>Lab</span></span></a>' +
      '<button type="button" class="hamburger" aria-expanded="false" aria-controls="site-nav" aria-label="Atidaryti meniu">' +
      '<span class="hamburger-box"><span class="hamburger-line"></span></span></button>' +
      '<nav class="site-nav" id="site-nav" aria-label="Pagrindinė navigacija">' +
      '<ul class="nav-list">' + nav + "</ul></nav>" +
      '<div class="header-actions">' + actions + "</div>" +
      "</div>";

    const logoutBtn = header.querySelector('[data-action="logout"]');
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () { Auth.logout(); });
    }
    bindMenu();
  }

  function renderFooter() {
    const footer = document.getElementById("site-footer");
    if (!footer) return;
    const logged = Auth.isLoggedIn();
    const role = Auth.getRole();
    const learning = ['<li><a href="topics.html">Temos</a></li>'];
    if (logged && role === "student") learning.push('<li><a href="dashboard.html">Mano panelė</a></li>');
    if (role === "teacher" || role === "admin") learning.push('<li><a href="admin-tasks.html">Užduočių valdymas</a></li>');
    if (role === "admin") learning.push('<li><a href="admin-topics.html">Temų valdymas</a></li>');

    const account = logged
      ? '<li><a href="profile.html">Mano profilis</a></li><li><button type="button" class="footer-link" data-action="logout">Atsijungti</button></li>'
      : '<li><a href="login.html">Prisijungti</a></li><li><a href="register.html">Registruotis</a></li>';

    const about = '<li><a href="index.html">Apie projektą</a></li>' +
      '<li><a href="/docs">API dokumentacija</a></li>' +
      '<li><a href="/openapi.json">OpenAPI specifikacija</a></li>';

    footer.innerHTML = '<div class="container footer-grid">' +
      '<div class="footer-brand"><a class="brand" href="index.html">' +
      '<span class="brand-mark" aria-hidden="true">∑</span><span class="brand-text">Matematika<span>Lab</span></span></a>' +
      '<p class="footer-tagline">Matematikos uždavinių mokymosi sistema: temos, užduotys, bandymai ir pažangos stebėjimas.</p></div>' +
      '<div class="footer-col"><h2>Mokymasis</h2><ul>' + learning.join("") + "</ul></div>" +
      '<div class="footer-col"><h2>Paskyra</h2><ul>' + account + "</ul></div>" +
      '<div class="footer-col"><h2>Apie</h2><ul>' + about + "</ul></div>" +
      "</div>" +
      '<div class="container footer-bottom"><span>© ' + new Date().getFullYear() +
      " MatematikaLab · 3 laboratorinis darbas</span>" +
      '<span>REST API + Vanilla JS · Azure</span></div>';

    footer.querySelectorAll('[data-action="logout"]').forEach(function (btn) {
      btn.addEventListener("click", function () { Auth.logout(); });
    });
  }

  function closeMenu() {
    const nav = document.getElementById("site-nav");
    const burger = document.querySelector(".hamburger");
    const overlay = document.querySelector(".nav-overlay");
    if (!nav || !burger) return;
    nav.classList.remove("is-open");
    burger.setAttribute("aria-expanded", "false");
    burger.setAttribute("aria-label", "Atidaryti meniu");
    document.body.classList.remove("nav-open");
    if (overlay) overlay.classList.remove("is-open");
  }

  function bindMenu() {
    const burger = document.querySelector(".hamburger");
    const nav = document.getElementById("site-nav");
    if (!burger || !nav) return;
    let overlay = document.querySelector(".nav-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = "nav-overlay";
      overlay.setAttribute("aria-hidden", "true");
      document.body.appendChild(overlay);
    }
    const toggle = function () {
      const open = nav.classList.toggle("is-open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
      burger.setAttribute("aria-label", open ? "Uždaryti meniu" : "Atidaryti meniu");
      document.body.classList.toggle("nav-open", open);
      overlay.classList.toggle("is-open", open);
    };
    burger.addEventListener("click", toggle);
    overlay.addEventListener("click", closeMenu);
    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeMenu);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeMenu();
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth >= 768) closeMenu();
    });
  }

  function init() {
    ensureFonts();
    ensureSkipLink();
    renderHeader();
    renderFooter();
    if (Auth.isLoggedIn() && !API.getUsername()) {
      Auth.fetchMe().then(renderHeader).catch(function () { /* sesija pasibaigusi – apdoros API sluoksnis */ });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.Layout = { init, refreshHeader: renderHeader, refreshFooter: renderFooter, closeMenu };
})();
