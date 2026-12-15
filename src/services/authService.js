const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const authRepository = require("../repositories/authRepository");
const { AppError } = require("../models/Errors");

async function login(email, password) {
  if (!email || !password) throw new AppError("Email dan password wajib diisi.");
  const user = await authRepository.findUserByEmail(email);
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new AppError("Email atau password salah.", 401);
  }
  const token = jwt.sign(
    { user_id: user.user_id, name: user.name, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "8h" }
  );
  return { token, user: { user_id: user.user_id, name: user.name, email: user.email, role: user.role } };
}

async function register(data) {
  if (!data.name || !data.email || !data.password || !data.store_name) {
    throw new AppError("Nama, email, password, dan nama toko wajib diisi.");
  }
  if (data.password.length < 8) throw new AppError("Password minimal 8 karakter.");
  const existing = await authRepository.findUserByEmail(data.email);
  if (existing) throw new AppError("Email sudah terdaftar.");
  return authRepository.registerTenant(data);
}

async function updateProfile(userId, data) {
  if (data.password && data.password.length < 6) {
    throw new AppError("Password baru minimal 6 karakter.");
  }
  return authRepository.updateProfile(userId, data);
}

module.exports = { login, register, updateProfile };
