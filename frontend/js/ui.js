(function () {
  let toastSeq = 0;
  let activeModal = null;

  function icon(name, cls) {
    return '<svg class="icon ' + (cls || "") + '" aria-hidden="true" focusable="false"><use href="assets/icons.svg#icon-' +
      name + '"></use></svg>';
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDate(value) {
    if (!value) return "–";
    let normalized = String(value);
    if (!/[zZ]$/.test(normalized) && !/[+-]\d\d:?\d\d$/.test(normalized)) normalized += "Z";
    const date = new Date(normalized);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString("lt-LT", { dateStyle: "medium", timeStyle: "short" });
  }

  function roleLabel(role) {
    return { student: "Mokinys", teacher: "Mokytojas", admin: "Administratorius" }[role] || role || "–";
  }

  function plural(count, forms) {
    const n = Math.abs(Number(count) || 0);
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return forms[0];
    if (mod10 >= 2 && mod10 <= 9 && (mod100 < 11 || mod100 > 19)) return forms[1];
    return forms[2];
  }

  function difficultyLabel(level) {
    return { 1: "Lengva", 2: "Vidutinė", 3: "Sunki" }[level] || "Lygis " + level;
  }

  function difficultyDots(level) {
    let dots = "";
    for (let i = 1; i <= 3; i += 1) {
      dots += '<span class="difficulty-dot' + (i <= level ? " is-on" : "") + '"></span>';
    }
    return '<span class="difficulty difficulty-' + level + '" title="' + escapeHtml(difficultyLabel(level)) +
      '" aria-label="Sudėtingumas: ' + escapeHtml(difficultyLabel(level)) + '">' + dots + "</span>";
  }

  function initials(name) {
    const value = String(name || "?").trim();
    return escapeHtml(value.slice(0, 1).toUpperCase());
  }

  function skeletonLine(widthClass) {
    return '<div class="skeleton skeleton-line ' + (widthClass || "") + '"></div>';
  }

  function skeletonCard() {
    return '<div class="skeleton skeleton-card" aria-hidden="true"></div>';
  }

  function skeletonCards(count) {
    return Array.from({ length: count || 3 }, skeletonCard).join("");
  }

  function emptyState(options) {
    const opts = options || {};
    return '<div class="empty-state">' +
      '<span class="empty-icon">' + icon(opts.icon || "info", "icon-lg") + "</span>" +
      "<h3>" + escapeHtml(opts.title || "Nieko nerasta") + "</h3>" +
      "<p>" + escapeHtml(opts.text || "Čia kol kas nėra duomenų.") + "</p>" +
      (opts.action || "") +
      "</div>";
  }

  /* ---------- Toast ---------- */
  function toast(message, type, timeout) {
    let stack = document.getElementById("toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "toast-stack";
      stack.className = "toast-stack";
      stack.setAttribute("role", "status");
      stack.setAttribute("aria-live", "polite");
      document.body.appendChild(stack);
    }
    const kind = type || "info";
    const iconName = { success: "check-circle", error: "alert", warning: "alert", info: "info" }[kind] || "info";
    const el = document.createElement("div");
    el.className = "toast toast-" + kind;
    el.id = "toast-" + (toastSeq += 1);
    el.innerHTML = '<span class="toast-icon">' + icon(iconName) + "</span>" +
      '<div class="toast-text">' + escapeHtml(message) + "</div>";
    stack.appendChild(el);
    const remove = function () {
      el.classList.add("is-leaving");
      window.setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 220);
    };
    window.setTimeout(remove, timeout || 4500);
    return el;
  }

  /* ---------- Modal ---------- */
  function getFocusable(container) {
    return Array.from(container.querySelectorAll(
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
    )).filter(function (el) {
      return el.offsetParent !== null;
    });
  }

  function closeModal() {
    if (!activeModal) return;
    const current = activeModal;
    activeModal = null;
    current.backdrop.classList.remove("is-open");
    document.removeEventListener("keydown", current.onKeydown);
    if (current.previousFocus && current.previousFocus.focus) {
      current.previousFocus.focus();
    }
    window.setTimeout(function () {
      if (current.backdrop.parentNode) current.backdrop.parentNode.removeChild(current.backdrop);
    }, 260);
  }

  function openModal(options) {
    const opts = options || {};
    closeModal();
    const titleId = "modal-title-" + Date.now();
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.setAttribute("role", "presentation");

    const modal = document.createElement("div");
    modal.className = "modal " + (opts.size === "lg" ? "modal-lg" : "");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", titleId);

    const head = document.createElement("div");
    head.className = "modal-head";
    head.innerHTML = '<h2 id="' + titleId + '">' + escapeHtml(opts.title || "") + "</h2>" +
      '<button type="button" class="modal-close" aria-label="Uždaryti">' + icon("close") + "</button>";

    const body = document.createElement("div");
    body.className = "modal-body";
    if (opts.body instanceof Node) body.appendChild(opts.body);
    else body.innerHTML = opts.body || "";

    const foot = document.createElement("div");
    foot.className = "modal-foot";

    modal.appendChild(head);
    modal.appendChild(body);
    if (opts.actions && opts.actions.length) modal.appendChild(foot);
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);

    const previousFocus = document.activeElement;
    head.querySelector(".modal-close").addEventListener("click", function () {
      closeModal();
      if (typeof opts.onClose === "function") opts.onClose();
    });

    (opts.actions || []).forEach(function (action) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn " + (action.variant ? "btn-" + action.variant : "btn-outline");
      btn.textContent = action.label;
      btn.addEventListener("click", async function () {
        if (typeof action.onClick === "function") {
          const original = action.label;
          btn.disabled = true;
          try {
            const result = await action.onClick(closeModal, modal);
            if (result === false) return;
          } catch (err) {
            toast(API.errorMessage(err), "error");
            return;
          } finally {
            btn.disabled = false;
            if (document.body.contains(btn)) btn.textContent = original;
          }
        }
        closeModal();
      });
      foot.appendChild(btn);
    });

    const onKeydown = function (event) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeModal();
        if (typeof opts.onClose === "function") opts.onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusable(modal);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    activeModal = { backdrop, onKeydown, previousFocus };
    document.addEventListener("keydown", onKeydown);
    window.requestAnimationFrame(function () {
      backdrop.classList.add("is-open");
      const focusable = getFocusable(modal);
      (focusable[0] || modal).focus();
    });
    if (typeof opts.onOpen === "function") opts.onOpen(modal);

    return { element: modal, close: closeModal };
  }

  function confirmDialog(options) {
    const opts = options || {};
    return new Promise(function (resolve) {
      let settled = false;
      const finish = function (value) {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      openModal({
        title: opts.title || "Patvirtinkite veiksmą",
        body: "<p>" + escapeHtml(opts.message || "Ar tikrai norite tęsti?") + "</p>",
        actions: [
          { label: opts.cancelLabel || "Atšaukti", variant: "outline", onClick: function () { finish(false); } },
          {
            label: opts.confirmLabel || "Patvirtinti",
            variant: opts.danger === false ? "primary" : "danger",
            onClick: function () { finish(true); }
          }
        ],
        onClose: function () { finish(false); }
      });
    });
  }

  /* ---------- Pagination ---------- */
  function pagination(container, options) {
    if (!container) return;
    const opts = Object.assign({ page: 1, hasPrev: false, hasNext: false }, options || {});
    container.innerHTML = "";
    const prev = document.createElement("button");
    prev.type = "button";
    prev.className = "page-btn";
    prev.innerHTML = icon("chevron-left", "icon-sm");
    prev.setAttribute("aria-label", "Ankstesnis puslapis");
    prev.disabled = !opts.hasPrev;
    const current = document.createElement("span");
    current.className = "pagination-info";
    current.textContent = "Puslapis " + opts.page;
    current.setAttribute("aria-current", "page");
    const next = document.createElement("button");
    next.type = "button";
    next.className = "page-btn";
    next.innerHTML = icon("chevron-right", "icon-sm");
    next.setAttribute("aria-label", "Kitas puslapis");
    next.disabled = !opts.hasNext;
    prev.addEventListener("click", function () { if (opts.onPrev) opts.onPrev(); });
    next.addEventListener("click", function () { if (opts.onNext) opts.onNext(); });
    container.appendChild(prev);
    container.appendChild(current);
    container.appendChild(next);
  }

  /* ---------- Formos ---------- */
  function setFieldError(input, message) {
    if (!input) return;
    input.setAttribute("aria-invalid", "true");
    const field = input.closest(".field");
    if (!field) return;
    let error = field.querySelector(".field-error");
    if (!error) {
      error = document.createElement("p");
      error.className = "field-error";
      error.id = (input.id || input.name || "field") + "-error";
      field.appendChild(error);
    }
    error.textContent = message;
    error.classList.add("is-visible");
    const described = input.getAttribute("aria-describedby") || "";
    if (described.split(/\s+/).indexOf(error.id) === -1) {
      input.setAttribute("aria-describedby", (described + " " + error.id).trim());
    }
  }

  function clearFieldError(input) {
    if (!input) return;
    input.removeAttribute("aria-invalid");
    const field = input.closest(".field");
    if (!field) return;
    const error = field.querySelector(".field-error");
    if (error) {
      error.textContent = "";
      error.classList.remove("is-visible");
    }
  }

  function clearFormErrors(form) {
    if (!form) return;
    form.querySelectorAll("[aria-invalid='true']").forEach(function (el) { clearFieldError(el); });
  }

  function applyApiError(form, error) {
    clearFormErrors(form);
    if (error && error.fields && form) {
      Object.keys(error.fields).forEach(function (name) {
        const input = form.elements.namedItem(name);
        if (input) setFieldError(input, error.fields[name]);
      });
    }
    return API.errorMessage(error);
  }

  function loadingButton(button, loading) {
    if (!button) return;
    if (loading) {
      if (!button.dataset.originalLabel) button.dataset.originalLabel = button.innerHTML;
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      button.innerHTML = '<span class="spinner" aria-hidden="true"></span>' +
        '<span>' + escapeHtml(button.dataset.loadingLabel || "Siunčiama…") + "</span>";
    } else {
      button.disabled = false;
      button.removeAttribute("aria-busy");
      if (button.dataset.originalLabel) {
        button.innerHTML = button.dataset.originalLabel;
        delete button.dataset.originalLabel;
      }
    }
  }

  window.UI = {
    icon,
    escapeHtml,
    formatDate,
    roleLabel,
    plural,
    difficultyLabel,
    difficultyDots,
    initials,
    skeletonLine,
    skeletonCard,
    skeletonCards,
    emptyState,
    toast,
    openModal,
    closeModal,
    confirm: confirmDialog,
    pagination,
    setFieldError,
    clearFieldError,
    clearFormErrors,
    applyApiError,
    loadingButton
  };
})();
