(function () {
  const ACCESS_KEY = "mt_access";
  const REFRESH_KEY = "mt_refresh";
  const USERNAME_KEY = "mt_username";

  class ApiError extends Error {
    constructor(status, message, fields) {
      super(message || "Įvyko netikėta klaida");
      this.name = "ApiError";
      this.status = status;
      this.fields = fields || null;
    }
  }

  let refreshPromise = null;

  function readKey(key) {
    const local = localStorage.getItem(key);
    if (local !== null) return local;
    return sessionStorage.getItem(key);
  }

  function isPersistent() {
    return localStorage.getItem(ACCESS_KEY) !== null || localStorage.getItem(REFRESH_KEY) !== null;
  }

  function getAccess() {
    return readKey(ACCESS_KEY);
  }

  function getRefreshToken() {
    return readKey(REFRESH_KEY);
  }

  function getUsername() {
    return readKey(USERNAME_KEY) || "";
  }

  function purge(store) {
    store.removeItem(ACCESS_KEY);
    store.removeItem(REFRESH_KEY);
    store.removeItem(USERNAME_KEY);
  }

  function saveSession(pair, username, persistent) {
    if (!pair && !username) return;
    const keep = persistent === undefined ? isPersistent() : Boolean(persistent);
    const store = keep ? localStorage : sessionStorage;
    const other = keep ? sessionStorage : localStorage;
    purge(other);
    if (pair && pair.access_token) store.setItem(ACCESS_KEY, pair.access_token);
    if (pair && pair.refresh_token) store.setItem(REFRESH_KEY, pair.refresh_token);
    if (username) store.setItem(USERNAME_KEY, username);
  }

  function clearSession() {
    purge(localStorage);
    purge(sessionStorage);
  }

  function isLoggedIn() {
    return Boolean(getAccess());
  }

  function contentIsJson(value) {
    return value && typeof value === "object" &&
      !(value instanceof FormData) && !(value instanceof URLSearchParams) &&
      !(value instanceof Blob);
  }

  async function parseBody(res) {
    if (res.status === 204) return null;
    const type = res.headers.get("content-type") || "";
    if (type.includes("application/json")) {
      try {
        return await res.json();
      } catch (_) {
        return null;
      }
    }
    const text = await res.text();
    return text || null;
  }

  function normalizeError(status, payload) {
    let message = "";
    let fields = null;
    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      if (typeof payload.detail === "string") message = payload.detail;
      if (Array.isArray(payload.detail)) {
        fields = {};
        payload.detail.forEach((item) => {
          const loc = Array.isArray(item.loc) ? item.loc.filter((p) => p !== "body") : [];
          const key = loc[loc.length - 1] || "field";
          if (!fields[key]) fields[key] = item.msg || "Neteisinga reikšmė";
        });
        message = "Patikrinkite įvestus duomenis.";
      }
    } else if (typeof payload === "string" && payload) {
      message = payload;
    }
    if (!message) {
      message = {
        400: "Netinkama užklausa.",
        401: "Reikalingas prisijungimas.",
        403: "Nepakanka teisių šiam veiksmui.",
        404: "Resursas nerastas.",
        409: "Konfliktas: tokia reikšmė jau egzistuoja.",
        422: "Patikrinkite įvestus duomenis.",
        429: "Per daug bandymų. Bandykite vėliau.",
        500: "Serverio klaida. Bandykite dar kartą."
      }[status] || "Įvyko netikėta klaida.";
    }
    return new ApiError(status, message, fields);
  }

  async function rawFetch(path, init) {
    try {
      return await fetch(path, init);
    } catch (err) {
      throw new ApiError(0, "Nepavyko prisijungti prie serverio. Patikrinkite ryšį.");
    }
  }

  async function refreshTokens() {
    if (refreshPromise) return refreshPromise;
    const refreshToken = getRefreshToken();
    if (!refreshToken) {
      throw new ApiError(401, "Sesija baigėsi. Prisijunkite iš naujo.");
    }
    refreshPromise = (async () => {
      const persistent = isPersistent();
      const res = await rawFetch("/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken })
      });
      if (!res.ok) {
        clearSession();
        throw await normalizeError(res.status, await parseBody(res));
      }
      const pair = await res.json();
      saveSession(pair, null, persistent);
      return pair;
    })();
    try {
      return await refreshPromise;
    } finally {
      refreshPromise = null;
    }
  }

  async function request(path, options) {
    const opts = Object.assign({ method: "GET", auth: true, retry: true }, options || {});
    const headers = new Headers(opts.headers || {});
    let body = opts.body;
    if (contentIsJson(body)) {
      headers.set("Content-Type", "application/json");
      body = JSON.stringify(body);
    }
    if (opts.auth) {
      const access = getAccess();
      if (access) headers.set("Authorization", "Bearer " + access);
    }

    const res = await rawFetch(path, {
      method: opts.method,
      headers,
      body: body === undefined ? undefined : body
    });

    if (res.status === 401 && opts.auth && opts.retry && getRefreshToken()) {
      try {
        await refreshTokens();
      } catch (err) {
        window.dispatchEvent(new CustomEvent("mt:auth-lost", { detail: { error: err } }));
        throw err;
      }
      return request(path, Object.assign({}, opts, { retry: false }));
    }

    const payload = await parseBody(res);
    if (!res.ok) {
      const error = normalizeError(res.status, payload);
      if (res.status === 429) {
        const retryAfter = res.headers.get("Retry-After");
        if (retryAfter) error.retryAfter = Number(retryAfter);
      }
      if (res.status === 401 && opts.auth) {
        clearSession();
        window.dispatchEvent(new CustomEvent("mt:auth-lost", { detail: { error } }));
      }
      throw error;
    }
    return payload;
  }

  async function login(username, password, remember) {
    const body = new URLSearchParams();
    body.set("username", username);
    body.set("password", password);
    const res = await rawFetch("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });
    const payload = await parseBody(res);
    if (!res.ok) {
      const error = normalizeError(res.status, payload);
      if (res.status === 429) {
        const retryAfter = res.headers.get("Retry-After");
        if (retryAfter) error.retryAfter = Number(retryAfter);
      }
      throw error;
    }
    saveSession(payload, username, remember !== false);
    return payload;
  }

  function register(username, password) {
    return request("/auth/register", {
      method: "POST",
      auth: false,
      retry: false,
      body: { username, password }
    });
  }

  async function logout() {
    const refreshToken = getRefreshToken();
    try {
      if (refreshToken) {
        await rawFetch("/auth/logout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refreshToken })
        });
      }
    } catch (_) {
      /* tinklo klaida neturi trukdyti išvalyti sesiją */
    } finally {
      clearSession();
    }
  }

  function errorMessage(error) {
    if (!error) return "Įvyko netikėta klaida.";
    if (error.retryAfter) {
      const min = Math.max(1, Math.ceil(error.retryAfter / 60));
      return error.message + " (bandykite po " + min + " min.)";
    }
    return error.message || "Įvyko netikėta klaida.";
  }

  window.ApiError = ApiError;
  window.API = {
    request,
    login,
    register,
    logout,
    refreshTokens,
    getAccess,
    getRefreshToken,
    getUsername,
    saveSession,
    clearSession,
    isLoggedIn,
    errorMessage,
    normalizeError
  };
})();
