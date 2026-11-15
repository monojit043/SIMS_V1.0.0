const asyncHandler = require("../utils/asyncHandler");
const authService = require("../services/auth.service");
const sso = require("../utils/sso");

// Sign-in also sets the shared eil_sso cookie, so ePULSE / MRCS / SSMS / IPMCS open signed in too
// Another person already signed in on this browser is never replaced silently: 409, they sign out first.
const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body);
  const current = sso.currentUserId(req);
  if (current && current.toUpperCase() !== String(result.user.id).toUpperCase()) {
    return res.status(409).json({
      success: false,
      signedInAs: current,
      message: `${current} is signed in on this browser. Sign out first, then sign in as ${String(result.user.id).toUpperCase()}.`,
    });
  }
  sso.setCookie(res, result.user.id);
  res.status(200).json({ success: true, data: result });
});

// Already signed in to another module (eil_sso cookie) → a SIMS session without a password
const ssoLogin = asyncHandler(async (req, res) => {
  const result = await authService.loginFromSso(sso.currentUserId(req));
  res.status(200).json({ success: true, data: result });
});

// Signing out of SIMS signs out of every module (one shared cookie)
const logout = (req, res) => {
  sso.clearCookie(res);
  res.status(200).json({ success: true });
};

const me = asyncHandler(async (req, res) => {
  res.status(200).json({ success: true, data: req.user });
});

// Who is signed in on this browser right now (shared cookie) — the pages compare it with
// their stored SIMS session on load and whenever the tab is shown again
const whoami = (req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).json({ success: true, employeeId: sso.currentUserId(req) || null });
};

module.exports = { login, ssoLogin, logout, me, whoami };
