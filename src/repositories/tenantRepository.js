const { getPool, sql } = require("../config/db");
const { AppError } = require("../models/Errors");

async function getTenantId(userId) {
  const pool = await getPool();
  const result = await pool.request().input("user_id", sql.Int, userId)
    .query("SELECT tenant_id FROM tbTenants WHERE user_id=@user_id");
  if (!result.recordset[0]) throw new AppError("Profil tenant tidak ditemukan.", 404);
  return result.recordset[0].tenant_id;
}

async function dashboard(userId) {
  const tenantId = await getTenantId(userId);
  const pool = await getPool();
  const result = await pool.request()
    .input("tenant_id", sql.Int, tenantId)
    .query(`
      SELECT
        (SELECT COUNT(*) FROM tbRackRentals rr WHERE rr.tenant_id=@tenant_id AND rr.status='Active') AS active_rentals,
        (SELECT COUNT(*) FROM tbItems i JOIN tbRackRentals rr ON rr.rental_id=i.rental_id
         WHERE rr.tenant_id=@tenant_id AND i.status='Available') AS available_items,
        (SELECT COUNT(*) FROM tbItems i JOIN tbRackRentals rr ON rr.rental_id=i.rental_id
         WHERE rr.tenant_id=@tenant_id AND i.status='Sold') AS sold_items,
        (SELECT total_balance FROM tbTenants WHERE tenant_id=@tenant_id) AS total_balance
    `);
  return { tenant_id: tenantId, ...result.recordset[0] };
}

async function rentals(userId) {
  const tenantId = await getTenantId(userId);
  const pool = await getPool();
  return (await pool.request().input("tenant_id", sql.Int, tenantId).query(`
    SELECT rr.*,r.rack_code,r.zone_location,r.allowed_category,r.monthly_fee
    FROM tbRackRentals rr JOIN tbRacks r ON r.rack_id=rr.rack_id
    WHERE rr.tenant_id=@tenant_id ORDER BY rr.rental_id DESC
  `)).recordset;
}

async function requestRental(userId, data, durationMonths) {
  const startDate = data.start_date instanceof Date ? data.start_date : new Date(data.start_date);
  const endDate = data.end_date instanceof Date ? data.end_date : new Date(data.end_date);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
    throw new AppError("Tanggal akhir sewa harus setelah tanggal mulai.");
  }
  if (!Number.isInteger(durationMonths) || durationMonths < 1) {
    throw new AppError("Durasi sewa tidak valid.");
  }
  const tenantId = await getTenantId(userId);
  const pool = await getPool();
  const rackId = Number(data.rack_id);
  if (!Number.isInteger(rackId) || rackId < 1) throw new AppError("Rak yang dipilih tidak valid.");
  const rack = await pool.request()
    .input("rack_id", sql.Int, rackId)
    .query("SELECT rack_id,monthly_fee FROM vw_AvailableRacks WHERE rack_id=@rack_id");
  if (!rack.recordset[0]) throw new AppError("Rak tersebut sudah tidak tersedia untuk disewa.", 409);
  const estimatedFee = Number(rack.recordset[0].monthly_fee) * durationMonths;
  await pool.request()
    .input("tenant_id", sql.Int, tenantId)
    .input("rack_id", sql.Int, rackId)
    .input("commission_rate", sql.Decimal(5, 2), 10)
    .input("rental_fee", sql.Decimal(12, 2), estimatedFee)
    .input("start_date", sql.Date, startDate)
    .input("end_date", sql.Date, endDate)
    .query(`INSERT INTO tbRackRentals(tenant_id,rack_id,commission_rate,rental_fee,start_date,end_date,status)
            VALUES(@tenant_id,@rack_id,@commission_rate,@rental_fee,@start_date,@end_date,'Pending')`);
  return { status: "Pending", rental_fee: estimatedFee };
}

async function updateRental(userId, rentalId, data) {
  const tenantId = await getTenantId(userId);
  const pool = await getPool();
  if (data.action === "cancel") {
    const result = await pool.request().input("rental_id", sql.Int, rentalId).input("tenant_id", sql.Int, tenantId)
      .query("UPDATE tbRackRentals SET status='Cancelled' WHERE rental_id=@rental_id AND tenant_id=@tenant_id AND status='Pending'");
    if (!result.rowsAffected.some(rows => rows > 0)) throw new AppError("Pengajuan Pending tidak ditemukan.", 404);
  } else if (data.action === "extend") {
    const endDate = new Date(data.end_date);
    if (Number.isNaN(endDate.getTime())) throw new AppError("Tanggal akhir sewa tidak valid.");
    const result = await pool.request().input("rental_id", sql.Int, rentalId).input("tenant_id", sql.Int, tenantId)
      .input("end_date", sql.Date, endDate)
      .query("UPDATE tbRackRentals SET end_date=@end_date WHERE rental_id=@rental_id AND tenant_id=@tenant_id AND status='Active' AND end_date<@end_date");
    if (!result.rowsAffected.some(rows => rows > 0)) throw new AppError("Sewa aktif tidak ditemukan atau tanggal akhir harus diperpanjang.", 409);
  } else throw new AppError("Aksi sewa tidak valid.");
  return { rental_id: rentalId, ok: true };
}

async function items(userId) {
  const tenantId = await getTenantId(userId);
  const pool = await getPool();
  return (await pool.request().input("tenant_id", sql.Int, tenantId).query(`
    SELECT i.*,r.rack_code,g.group_name
    FROM tbItems i JOIN tbRackRentals rr ON rr.rental_id=i.rental_id
    JOIN tbRacks r ON r.rack_id=rr.rack_id
    LEFT JOIN tbGroups g ON g.group_id=i.group_id
    WHERE rr.tenant_id=@tenant_id ORDER BY i.item_id DESC
  `)).recordset;
}

async function getOrCreateDefaultGroupId(pool) {
  const result = await pool.request()
    .input("group_name", sql.NVarChar, "Umum / Non-Grup")
    .query(`
      SET XACT_ABORT ON;
      BEGIN TRANSACTION;
      DECLARE @group_id INT;
      SELECT TOP (1) @group_id=group_id
      FROM tbGroups WITH (UPDLOCK,HOLDLOCK)
      WHERE group_name=@group_name;
      IF @group_id IS NULL
      BEGIN
        INSERT INTO tbGroups(group_name) VALUES(@group_name);
        SET @group_id=CONVERT(INT,SCOPE_IDENTITY());
      END;
      COMMIT TRANSACTION;
      SELECT @group_id AS group_id;
    `);
  const groupId = result.recordset[0]?.group_id;
  if (!Number.isInteger(groupId)) throw new AppError("Grup default tidak dapat disiapkan.", 500);
  return groupId;
}

async function upsertItem(userId, data, itemId) {
  const tenantId = await getTenantId(userId);
  const pool = await getPool();
  const rentalId = Number(data.rental_id);
  const basePrice = Number(data.base_price);
  const requestedGroupId = data.group_id == null || String(data.group_id).trim() === ""
    ? 0
    : Number(data.group_id);
  const categories = ["Photocard", "Album", "Merch", "Accessory", "General"];
  if (!Number.isInteger(rentalId) || !Number.isFinite(basePrice) || basePrice <= 0
    || !String(data.item_name || "").trim() || !categories.includes(data.category)
    || !Number.isInteger(requestedGroupId) || requestedGroupId < 0) {
    throw new AppError("Rak sewa, kategori, dan harga dasar yang valid wajib diisi.");
  }
  const rentalResult = await pool.request()
    .input("rental_id", sql.Int, rentalId)
    .input("tenant_id", sql.Int, tenantId)
    .query(`
      SELECT rr.rental_id,rr.commission_rate,r.allowed_category
      FROM tbRackRentals rr JOIN tbRacks r ON r.rack_id=rr.rack_id
      WHERE rr.rental_id=@rental_id AND rr.tenant_id=@tenant_id AND rr.status='Active'
    `);
  const rental = rentalResult.recordset[0];
  if (!rental) throw new AppError("Barang hanya dapat didaftarkan pada rak sewa aktif milik Anda.", 403);
  if (rental.allowed_category !== "General" && rental.allowed_category !== data.category) {
    throw new AppError(`Kategori barang harus ${rental.allowed_category} sesuai kategori rak.`);
  }
  const rate = Number(rental.commission_rate);
  if (rate < 0 || rate >= 100) throw new AppError("Komisi rak tidak valid.", 422);
  const sellingPrice = Math.ceil((basePrice / (1 - rate / 100)) * 100) / 100;
  let groupId = requestedGroupId;
  if (groupId > 0) {
    const group = await pool.request().input("group_id", sql.Int, groupId)
      .query("SELECT 1 AS found FROM tbGroups WHERE group_id=@group_id");
    if (!group.recordset.length) throw new AppError("Grup tidak ditemukan.");
  } else groupId = await getOrCreateDefaultGroupId(pool);
  const request = pool.request()
    .input("tenant_id", sql.Int, tenantId)
    .input("item_id", sql.Int, itemId || null)
    .input("rental_id", sql.Int, rentalId)
    .input("group_id", sql.Int, groupId)
    .input("item_name", sql.NVarChar, data.item_name)
    .input("member_name", sql.NVarChar, data.member_name || null)
    .input("category", sql.VarChar, data.category)
    .input("condition_grade", sql.NVarChar, data.condition_grade || null)
    .input("base_price", sql.Decimal(12, 2), basePrice)
    .input("selling_price", sql.Decimal(12, 2), sellingPrice);

  if (itemId) {
    const result = await request.query(`UPDATE i SET rental_id=@rental_id,group_id=@group_id,item_name=@item_name,
      member_name=@member_name,category=@category,condition_grade=@condition_grade,base_price=@base_price,selling_price=@selling_price
      FROM tbItems i JOIN tbRackRentals rr ON rr.rental_id=i.rental_id
      WHERE i.item_id=@item_id AND rr.tenant_id=@tenant_id AND i.status IN ('Pending','Available')`);
    if (!result.rowsAffected.some(rows => rows > 0)) throw new AppError("Barang tidak ditemukan atau tidak dapat diubah.", 404);
  } else {
    await request.query(`INSERT INTO tbItems(rental_id,group_id,item_name,member_name,category,condition_grade,base_price,selling_price,status)
      VALUES(@rental_id,@group_id,@item_name,@member_name,@category,@condition_grade,@base_price,@selling_price,'Pending')`);
  }
  return { ok: true, selling_price: sellingPrice };
}

async function deletePendingItem(userId, itemId) {
  const tenantId = await getTenantId(userId);
  const pool = await getPool();
  const result = await pool.request()
    .input("tenant_id", sql.Int, tenantId)
    .input("item_id", sql.Int, itemId)
    .query(`DELETE i FROM tbItems i
            JOIN tbRackRentals rr ON rr.rental_id=i.rental_id
            WHERE i.item_id=@item_id AND rr.tenant_id=@tenant_id AND i.status='Pending'`);
  if (!result.rowsAffected.some(rows => rows > 0)) {
    throw new AppError("Hanya barang Pending milik Anda yang dapat dihapus.", 409);
  }
  return { deleted: true };
}

async function recallItem(userId, itemId) {
  const tenantId = await getTenantId(userId);
  const pool = await getPool();
  const owned = await pool.request()
    .input("tenant_id", sql.Int, tenantId)
    .input("item_id", sql.Int, itemId)
    .query(`SELECT i.item_id FROM tbItems i
            JOIN tbRackRentals rr ON rr.rental_id=i.rental_id
            WHERE i.item_id=@item_id AND rr.tenant_id=@tenant_id AND i.status='Available'`);
  if (!owned.recordset.length) throw new AppError("Barang Available milik Anda tidak ditemukan.", 404);
  await pool.request()
    .input("item_id", sql.Int, itemId)
    .input("admin_user_id", sql.Int, userId)
    .input("return_reason", sql.VarChar, "Tenant Recall")
    .execute("sp_ReturnConsignmentItem");
  return { item_id: itemId, status: "Returned", return_reason: "Tenant Recall" };
}

async function groups() {
  const pool = await getPool();
  return (await pool.request().query("SELECT group_id,group_name FROM tbGroups ORDER BY group_name")).recordset;
}

async function payouts(userId) {
  const tenantId = await getTenantId(userId);
  const pool = await getPool();
  return (await pool.request().input("tenant_id", sql.Int, tenantId).query(`
    SELECT p.*,d.detail_id,d.item_id,d.selling_price,d.store_commission,d.tenant_earning
    FROM tbPayouts p JOIN tbTransactionDetails d ON d.detail_id=p.detail_id
    WHERE p.tenant_id=@tenant_id ORDER BY p.payout_id DESC
  `)).recordset;
}

async function requestPayout(userId, detailId) {
  const tenantId = await getTenantId(userId);
  const pool = await getPool();
  await pool.request()
    .input("tenant_id", sql.Int, tenantId)
    .input("detail_id", sql.Int, detailId)
    .execute("sp_RequestPayout");
  return { tenant_id: tenantId, detail_id: detailId, status: "Pending" };
}

async function salesReport(userId, from, to, search) {
  const tenantId = await getTenantId(userId);
  const pool = await getPool();
  return (await pool.request()
    .input("tenant_id", sql.Int, tenantId)
    .input("from_date", sql.Date, from ? new Date(`${from}T00:00:00.000Z`) : new Date("2000-01-01T00:00:00.000Z"))
    .input("to_date", sql.Date, to ? new Date(`${to}T00:00:00.000Z`) : new Date("2099-12-31T00:00:00.000Z"))
    .input("search", sql.NVarChar(100), search || null)
    .query(`
      SELECT st.transaction_id,st.transaction_date,i.item_name,i.member_name,r.rack_code,
             td.selling_price,i.base_price,td.store_commission,td.tenant_earning
      FROM tbTransactionDetails td
      JOIN tbSalesTransactions st ON st.transaction_id=td.transaction_id
      JOIN tbItems i ON i.item_id=td.item_id
      JOIN tbRackRentals rr ON rr.rental_id=i.rental_id
      JOIN tbRacks r ON r.rack_id=rr.rack_id
      WHERE rr.tenant_id=@tenant_id
        AND st.transaction_date>=@from_date
        AND st.transaction_date<DATEADD(day,1,@to_date)
        AND (@search IS NULL OR CHARINDEX(@search,i.item_name)>0)
      ORDER BY st.transaction_date DESC,st.transaction_id DESC
    `)).recordset;
}

module.exports = {
  getTenantId,dashboard,rentals,requestRental,updateRental,items,upsertItem,deletePendingItem,recallItem,groups,payouts,requestPayout,salesReport,
};
