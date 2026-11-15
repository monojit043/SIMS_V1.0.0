const express = require("express");
const authController = require("../controllers/auth.controller");
const { requireAuth } = require("../middleware/auth.middleware");

const router = express.Router();

router.post("/login", authController.login);
router.post("/sso", authController.ssoLogin);
router.post("/logout", authController.logout);
router.get("/me", requireAuth, authController.me);
router.get("/whoami", authController.whoami);

module.exports = router;
