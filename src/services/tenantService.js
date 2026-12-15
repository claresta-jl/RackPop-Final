const repository = require("../repositories/tenantRepository");
const { AppError } = require("../models/Errors");

function parseDateOnly(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!match) throw new AppError("Tanggal sewa tidak valid.");
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (date.getFullYear() !== Number(match[1])
    || date.getMonth() !== Number(match[2]) - 1
    || date.getDate() !== Number(match[3])) {
    throw new AppError("Tanggal sewa tidak valid.");
  }
  return date;
}

function rentalDurationMonths(startDate, endDate) {
  const monthDifference = (endDate.getFullYear() - startDate.getFullYear()) * 12
    + endDate.getMonth() - startDate.getMonth();
  return Math.max(1, monthDifference + (endDate.getDate() > startDate.getDate() ? 1 : 0));
}

async function requestRental(userId, data) {
  if (!data.rack_id || !data.start_date || !data.end_date) {
    throw new AppError("Rak dan tanggal sewa wajib diisi.");
  }
  const startDate = parseDateOnly(data.start_date);
  const endDate = parseDateOnly(data.end_date);
  if (endDate <= startDate) throw new AppError("Tanggal akhir sewa harus setelah tanggal mulai.");
  const durationMonths = rentalDurationMonths(startDate, endDate);
  return repository.requestRental(userId, { ...data, start_date: startDate, end_date: endDate }, durationMonths);
}

async function saveItem(userId, data, itemId) {
  if (!data.rental_id || !String(data.item_name || "").trim() || !data.category || data.base_price == null) {
    throw new AppError("Data barang belum lengkap.");
  }
  return repository.upsertItem(userId, data, itemId);
}

async function requestPayout(userId, detailId) {
  const id = Number(detailId);
  if (!Number.isInteger(id) || id < 1) throw new AppError("Detail transaksi wajib dipilih.");
  return repository.requestPayout(userId, id);
}

module.exports = {
  requestRental,
  rentalDurationMonths,
  saveItem,
  deletePendingItem: repository.deletePendingItem,
  recallItem: repository.recallItem,
  requestPayout,
};
