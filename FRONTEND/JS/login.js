const passwordInput = document.getElementById("password");
const passwordToggle = document.getElementById("password-toggle");

passwordToggle.addEventListener("click", () => {
  const nowShowing = passwordInput.type === "password";
  passwordInput.type = nowShowing ? "text" : "password";
  passwordToggle.classList.toggle("password-toggle-visible", nowShowing);
  passwordToggle.title = nowShowing ? "Hide password" : "Show password";
  passwordToggle.setAttribute("aria-label", nowShowing ? "Hide password" : "Show password");
});

// ?next=/PID-HIGHLIGHTING.HTML (set by JS/session.js when a page sent you here) — SIMS pages only
function nextPage() {
  const n = new URLSearchParams(location.search).get("next") || "";
  if (!n.startsWith("/") || n.startsWith("//") || n.includes("\\")) return "";
  if (/^\/(index\.html)?(\?|$)/i.test(n)) return "";
  return n;
}

function openSims(data) {
  simsSetAuth(data.token, data.user);
  window.location.replace(nextPage() || "JOB-FORM.HTML");
}

// Already signed in to the gateway or any module on this server (shared eil_sso cookie)?
// Then open SIMS straight away; otherwise the form below is used.
(async function trySingleSignOn() {
  try {
    const response = await fetch("/api/auth/sso", { method: "POST", credentials: "same-origin" });
    const payload = await response.json().catch(() => null);
    if (response.ok && payload && payload.success) {
      openSims(payload.data);
      return;
    }
    simsClearAuth();   // nobody signed in: a session left in this browser must not be used
    if (response.status === 403 && payload && payload.message) {
      const errorMessage = document.getElementById("error-message");
      errorMessage.textContent = payload.message;
      errorMessage.hidden = false;
    }
  } catch (error) {
    /* not signed in elsewhere — use the form */
  }
})();

// The 409 message with a "Sign out …" button (signs that person out of every module)
function showSignedInAs(text, who) {
  const errorMessage = document.getElementById("error-message");
  errorMessage.textContent = text || "";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "login-button";
  btn.style.marginTop = "10px";
  btn.textContent = "Sign out " + (who || "");
  btn.addEventListener("click", async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
    simsClearAuth();
    errorMessage.textContent = "Signed out. Now sign in with your own Employee ID.";
  });
  errorMessage.appendChild(document.createElement("br"));
  errorMessage.appendChild(btn);
  errorMessage.hidden = false;
}

document.getElementById("login-form").addEventListener("submit", async function (event) {
  event.preventDefault();

  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;
  const errorMessage = document.getElementById("error-message");
  const submitButton = event.target.querySelector(".login-button");

  if (!username || !password) {
    errorMessage.textContent = "Please enter both username and password.";
    errorMessage.hidden = false;
    return;
  }

  errorMessage.hidden = true;
  submitButton.disabled = true;

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ username, password }),
    });
    const payload = await response.json().catch(() => null);

    // Another person is signed in on this browser: never replaced silently — they sign out first
    if (response.status === 409 && payload) {
      showSignedInAs(payload.message, payload.signedInAs);
      return;
    }
    if (!response.ok || !payload || !payload.success) {
      throw new Error((payload && payload.message) || "Invalid username or password.");
    }

    openSims(payload.data);
  } catch (error) {
    errorMessage.textContent =
      error.message === "Failed to fetch"
        ? "Could not reach the server. Make sure the backend is running."
        : error.message || "Could not log in. Please try again.";
    errorMessage.hidden = false;
  } finally {
    submitButton.disabled = false;
  }
});
