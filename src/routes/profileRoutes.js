const express = require("express");
const router = express.Router();
const controller = require("../controllers/authController");
const { authenticate } = require("../middlewares/auth");

router.put("/", authenticate, (req, res, next) => controller.updateProfile(req, res).catch(next));

module.exports = router;
