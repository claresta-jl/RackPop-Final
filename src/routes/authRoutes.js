const express = require("express");
const router = express.Router();
const controller = require("../controllers/authController");
const { authenticate } = require("../middlewares/auth");

router.post("/login", (req, res, next) => controller.login(req, res).catch(next));
router.post("/register", (req, res, next) => controller.register(req, res).catch(next));
router.get("/me", authenticate, (req, res, next) => controller.me(req, res).catch(next));

module.exports = router;
