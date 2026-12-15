const bcrypt = require("bcryptjs");
const repository = require("../repositories/adminRepository");
const { AppError } = require("../models/Errors");

const staffRoles = ["Admin", "Kasir"];
const rackCategories = ["Photocard", "Album", "Merch", "Accessory", "General"];

function saveRack(data, rackId) {
  const rack_code = String(data.rack_code || "").trim();
  const zone_location = String(data.zone_location || "").trim();
  const allowed_category = String(data.allowed_category || "");
  const monthly_fee = Number(data.monthly_fee);
  if (!rack_code || !zone_location || !rackCategories.includes(allowed_category)
    || data.monthly_fee == null || String(data.monthly_fee).trim() === ""
    || !Number.isFinite(monthly_fee) || monthly_fee < 0) {
    throw new AppError("Kode, zona, kategori rak, dan biaya bulanan yang valid wajib diisi.");
  }
  return repository.upsertRack({ rack_code, zone_location, allowed_category, monthly_fee }, rackId);
}

function saveGroup(data, groupId) {
  const group_name = String(data.group_name || "").trim();
  if (!group_name) throw new AppError("Nama grup wajib diisi.");
  return repository.upsertGroup({ group_name }, groupId);
}

async function createUser(data) {
  const name = String(data.name || "").trim();
  const email = String(data.email || "").trim().toLowerCase();
  const role = String(data.role || "");
  const password = String(data.password || "");
  if (!name || !email || !password || !staffRoles.includes(role)) {
    throw new AppError("Nama, email, password, dan peran Admin/Kasir wajib diisi.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError("Format email tidak valid.");
  if (password.length < 6) throw new AppError("Password minimal 6 karakter.");
  if (await repository.userExists(email)) throw new AppError("Email sudah terdaftar.", 409);
  return repository.createUser({
    name,
    email,
    role,
    passwordHash: await bcrypt.hash(password, 12),
  });
}

async function updateUser(userId, data) {
  if (data.role != null && !staffRoles.includes(data.role)) {
    throw new AppError("Peran pengguna tidak valid.");
  }
  if (data.name != null && !String(data.name).trim()) throw new AppError("Nama pengguna tidak boleh kosong.");
  return repository.updateUser(userId, data);
}

async function resetUserPassword(userId, password) {
  if (typeof password !== "string" || password.length < 6) {
    throw new AppError("Password baru minimal 6 karakter.");
  }
  return repository.resetUserPassword(userId, await bcrypt.hash(password, 12));
}

module.exports = { createUser, updateUser, resetUserPassword, saveRack, saveGroup };
