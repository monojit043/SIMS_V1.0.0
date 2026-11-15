const jwt = require("jsonwebtoken");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { findActiveEmployee, toSafeUser, NO_ACCESS } = require("../services/auth.service");
const access = require("../services/access.service");
const sso = require("../utils/sso");

// Every request: a valid SIMS token, an employee still active on PC-2, and a place on
// at least one IPMCS team — all read live, so removals take effect immediately.
// The token must also belong to the person of the shared eil_sso cookie — the only proof of
// who is signed in: signing out anywhere (gateway or any module), the cookie expiring, or
// another person signing in on this browser ends this SIMS session at once.
const requireAuth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    throw new ApiError(401, "Authentication required");
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    throw new ApiError(401, "Invalid or expired token");
  }

  const signedIn = sso.currentUserId(req);
  if (!signedIn || signedIn.toUpperCase() !== String(payload.sub).toUpperCase()) {
    throw new ApiError(401, "You were signed out, or another person signed in on this browser — sign in again");
  }

  const employee = await findActiveEmployee(payload.sub);
  if (!employee) {
    throw new ApiError(401, "User no longer exists or is inactive");
  }

  req.user = await toSafeUser(employee);
  if (!req.user.access.length) throw new ApiError(403, NO_ACCESS);
  next();
});

// Uploaded files (/uploads: P&ID copies, ST6 reports, licensor documents) are opened by plain
// links and file fetches, which carry no SIMS token — so the shared sign-in cookie decides:
// signed in, still active on PC-2 and on at least one IPMCS team. Never cached by the browser.
const requireSignedIn = asyncHandler(async (req, res, next) => {
  const id = sso.currentUserId(req);
  const employee = id ? await findActiveEmployee(id) : null;
  if (!employee) throw new ApiError(401, "Sign in to SIMS to open this file");
  const units = await access.getAccess(employee.id);
  if (!units.length) throw new ApiError(403, NO_ACCESS);
  res.set("Cache-Control", "private, no-store");
  next();
});

// The job + unit a request works on must be one of the user's IPMCS teams
function assertUnit(user, jobNo, unitNo) {
  if (!access.canOpen(user.access, jobNo, unitNo)) {
    throw new ApiError(403, `You are not on the IPMCS team of ${jobNo || "?"} / ${unitNo || "?"}`);
  }
}

module.exports = { requireAuth, requireSignedIn, assertUnit };
