// Who is using this SIMS page — loaded in <head> of every page except INDEX.HTML (sign-in).
// The shared single sign-on cookie (eil_sso, set by the gateway or any module) is the only
// proof of who is signed in. The SIMS session stored in this browser (localStorage
// "sims_auth") is used only while it belongs to that same person:
//   - nobody signed in (signed out anywhere, or expired)  → the sign-in page
//   - another person signed in on this browser             → the stored session is dropped and
//                                                            the sign-in page opens SIMS for them
//   - no stored session yet (opened from a link)           → the sign-in page, then back here
//   - same person                                          → the page is shown; name and admin
//                                                            rights are refreshed from the server
// Checked when the page loads, whenever the tab is shown again, when another tab changes the
// stored session, and after any API call is refused as signed out. The page stays hidden
// until the first check is done.
(function () {
  "use strict";

  const KEY = "sims_auth";
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } };
  const clear = () => { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } };
  const mine = () => { const a = read(); return a && a.token && a.user && a.user.id ? String(a.user.id).toUpperCase() : null; };

  const hide = document.createElement("style");
  hide.textContent = "body{visibility:hidden!important}";
  document.head.appendChild(hide);
  const show = () => hide.remove();
  setTimeout(show, 6000);   // never leave a blank page if the server is slow

  let leaving = false;
  function toSignIn() {
    if (leaving) return;
    leaving = true;
    clear();
    // the sign-in page signs in again from the cookie (or shows the form), then comes back here
    location.replace("INDEX.HTML?next=" + encodeURIComponent(location.pathname + location.search));
  }

  const realFetch = window.fetch.bind(window);

  async function whoami() {
    const res = await realFetch("/api/auth/whoami", { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) throw new Error("whoami " + res.status);
    const { employeeId } = await res.json();
    return employeeId ? String(employeeId).toUpperCase() : null;
  }

  // Same person: name, department and admin rights as the server sees them now. If the
  // admin rights changed, the page is reloaded so it shows the right buttons.
  async function refresh() {
    try {
      const auth = read();
      const res = await realFetch("/api/auth/me", { cache: "no-store", headers: { Authorization: "Bearer " + auth.token } });
      if (!res.ok) return;
      const { data } = await res.json();
      if (!data || String(data.id).toUpperCase() !== mine()) return;
      const before = !!auth.user.isAdmin;
      const next = JSON.stringify({ token: auth.token, user: data });
      // write only when something changed — every write wakes the other SIMS tabs (storage event)
      if (next !== localStorage.getItem(KEY)) localStorage.setItem(KEY, next);
      const nameEl = document.getElementById("page-header-user-name");
      if (nameEl) nameEl.textContent = data.name || data.username || "";
      if (before !== !!data.isAdmin) location.reload();
    } catch (e) { /* keep what is stored */ }
  }

  let checking = null;
  function check() {
    if (checking || leaving) return checking;
    checking = (async () => {
      try {
        const now = await whoami();
        if (!now || now !== mine()) return toSignIn();
        show();
        refresh();
      } catch (e) {
        show();   // server unreachable: the page's own calls show the error
      } finally {
        checking = null;
      }
    })();
    return checking;
  }

  // Any API call refused as signed out (401) → the sign-in page sorts it out
  window.fetch = async function (input, init) {
    const res = await realFetch(input, init);
    const url = typeof input === "string" ? input : (input && input.url) || "";
    const path = url.startsWith("http") ? new URL(url).pathname : url;
    if (res.status === 401 && path.startsWith("/api/") && !path.startsWith("/api/auth/")) toSignIn();
    return res;
  };

  window.SIMS_SESSION = { check, clear };
  check();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) check(); });   // back / forward cache
  window.addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) check(); });   // other tabs
})();
