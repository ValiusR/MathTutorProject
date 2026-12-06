(function () {
  function setBanner(element, message, type) {
    if (!element) return;
    if (!message) {
      element.hidden = true;
      element.innerHTML = "";
      return;
    }
    element.hidden = false;
    element.innerHTML = '<div class="alert alert-' + (type || "error") + '">' +
      UI.icon("alert", "icon-sm") + "<span>" + UI.escapeHtml(message) + "</span></div>";
  }

  function toggleVisibility(button) {
    const target = document.getElementById(button.dataset.toggle);
    if (!target) return;
    const show = target.type === "password";
    target.type = show ? "text" : "password";
    button.setAttribute("aria-pressed", show ? "true" : "false");
    button.setAttribute("aria-label", show ? "Slėpti slaptažodį" : "Rodyti slaptažodį");
    const use = button.querySelector("use");
    if (use) use.setAttribute("href", "assets/icons.svg#icon-" + (show ? "eye-off" : "eye"));
  }

  function bindToggles() {
    document.querySelectorAll(".toggle-visibility").forEach(function (btn) {
      btn.addEventListener("click", function () { toggleVisibility(btn); });
    });
  }

  function bindInputCleanup(form) {
    form.querySelectorAll("input").forEach(function (input) {
      input.addEventListener("input", function () { UI.clearFieldError(input); });
    });
  }

  function safeNext() {
    const next = new URLSearchParams(window.location.search).get("next");
    if (!next) return null;
    if (next.indexOf("//") === 0) return null;
    if (next.charAt(0) === "/") return next;
    if (/^[A-Za-z0-9._-]+\.html(\?.*)?$/.test(next)) return next;
    return null;
  }

  function initLogin() {
    const form = document.getElementById("login-form");
    if (!form) return;
    const banner = document.getElementById("login-error");
    const username = document.getElementById("username");
    const password = document.getElementById("password");
    const remember = document.getElementById("remember");
    bindInputCleanup(form);
    bindToggles();

    document.querySelectorAll("[data-demo]").forEach(function (button) {
      button.addEventListener("click", function () {
        username.value = button.dataset.demo;
        password.value = button.dataset.password;
        UI.clearFieldError(username);
        UI.clearFieldError(password);
        password.focus();
      });
    });

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      setBanner(banner, "", "error");
      UI.clearFormErrors(form);
      let valid = true;
      if (!username.value.trim()) {
        UI.setFieldError(username, "Įveskite naudotojo vardą.");
        valid = false;
      }
      if (!password.value) {
        UI.setFieldError(password, "Įveskite slaptažodį.");
        valid = false;
      }
      if (!valid) return;

      const button = document.getElementById("login-submit");
      UI.loadingButton(button, true);
      try {
        await API.login(username.value.trim(), password.value, remember.checked);
        UI.toast("Sveiki, " + username.value.trim() + "!", "success", 2500);
        const next = safeNext();
        window.location.href = next || "dashboard.html";
      } catch (error) {
        const message = UI.applyApiError(form, error);
        setBanner(banner, message, error && error.status === 429 ? "warning" : "error");
        if (error && error.status === 401) {
          UI.setFieldError(username, "Patikrinkite vartotojo vardą.");
          UI.setFieldError(password, "Patikrinkite slaptažodį.");
        }
      } finally {
        UI.loadingButton(button, false);
      }
    });
  }

  function initRegister() {
    const form = document.getElementById("register-form");
    if (!form) return;
    const banner = document.getElementById("register-error");
    const username = document.getElementById("username");
    const password = document.getElementById("password");
    const confirm = document.getElementById("password-confirm");
    const terms = document.getElementById("terms");
    const remember = document.getElementById("remember");
    bindInputCleanup(form);
    bindToggles();

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      setBanner(banner, "", "error");
      UI.clearFormErrors(form);
      let valid = true;
      if (username.value.trim().length < 3) {
        UI.setFieldError(username, "Vardas turi būti bent 3 simbolių.");
        valid = false;
      }
      if (password.value.length < 6) {
        UI.setFieldError(password, "Slaptažodis turi būti bent 6 simbolių.");
        valid = false;
      }
      if (password.value !== confirm.value) {
        UI.setFieldError(confirm, "Slaptažodžiai nesutampa.");
        valid = false;
      }
      if (!terms.checked) {
        setBanner(banner, "Patvirtinkite, kad sutinkate su mokymosi taisyklėmis.", "warning");
        valid = false;
      }
      if (!valid) return;

      const button = document.getElementById("register-submit");
      UI.loadingButton(button, true);
      try {
        await API.register(username.value.trim(), password.value);
        try {
          await API.login(username.value.trim(), password.value, remember.checked);
          UI.toast("Paskyra sukurta. Sveiki!", "success");
          window.location.href = "dashboard.html";
        } catch (loginError) {
          UI.toast("Paskyra sukurta. Prisijunkite.", "success");
          window.location.href = "login.html?next=dashboard.html";
        }
      } catch (error) {
        const message = UI.applyApiError(form, error);
        setBanner(banner, message, "error");
        if (error && error.status === 409) {
          UI.setFieldError(username, "Toks naudotojo vardas jau užimtas.");
        }
      } finally {
        UI.loadingButton(button, false);
      }
    });
  }

  function init() {
    initLogin();
    initRegister();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
