const { AppError } = require("../models/Errors");

function parseDate(value, label) {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new AppError(`Tanggal ${label} tidak valid.`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new AppError(`Tanggal ${label} tidak valid.`);
  }
  return value;
}

function parseReportFilters(query, includeTenant = false) {
  const from = parseDate(query.from, "mulai");
  const to = parseDate(query.to, "akhir");
  if (from && to && from > to) throw new AppError("Tanggal mulai harus sebelum atau sama dengan tanggal akhir.");

  const search = typeof query.search === "string" ? query.search.trim() : "";
  if (search.length > 100) throw new AppError("Pencarian maksimal 100 karakter.");

  let tenantId = null;
  if (includeTenant && query.tenant_id != null && query.tenant_id !== "") {
    if (typeof query.tenant_id !== "string" || !/^\d+$/.test(query.tenant_id)) {
      throw new AppError("Tenant yang dipilih tidak valid.");
    }
    tenantId = Number(query.tenant_id);
    if (!Number.isSafeInteger(tenantId) || tenantId < 1) throw new AppError("Tenant yang dipilih tidak valid.");
  }

  return { from, to, search, tenantId };
}

module.exports = { parseReportFilters };
