const authService = require("../services/authService");

async function login(req, res) {
  res.json({ success: true, data: await authService.login(req.body.email, req.body.password) });
}
async function register(req, res) {
  res.status(201).json({ success: true, data: await authService.register(req.body) });
}
async function me(req, res) {
  const authRepository = require("../repositories/authRepository");
  res.json({ success: true, data: await authRepository.findUserById(req.user.user_id) });
}
async function updateProfile(req, res) {
  res.json({ success: true, data: await authService.updateProfile(req.user.user_id, req.body) });
}

module.exports = { login, register, me, updateProfile };
