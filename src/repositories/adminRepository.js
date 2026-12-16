const { getPool, sql } = require("../config/db");
const { AppError } = require("../models/Errors");

async function dashboard() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT
      (SELECT COUNT(*) FROM tbRacks) AS total_racks,
      (SELECT COUNT(*) FROM tbRacks r WHERE EXISTS (
        SELECT 1 FROM tbRackRentals rr WHERE rr.rack_id=r.rack_id AND rr.status='Active')) AS occupied_racks,
      (SELECT COUNT(*) FROM tbItems WHERE status='Pending') AS pending_items,
      (SELECT COUNT(*) FROM tbPayouts WHERE status='Pending') AS pending_payouts,
      (SELECT COALESCE(SUM(store_commission),0) FROM tbTransactionDetails) AS commission_income
  `);
  return result.recordset[0];
}

async function listUsers() {
  const pool = await getPool();
  return (await pool.request().query(`
    SELECT u.user_id,u.name,u.email,u.role,u.created_at,t.tenant_id,t.store_name,t.bank_name,t.bank_account,t.total_balance
    FROM tbUsers u LEFT JOIN tbTenants t ON t.user_id=u.user_id ORDER BY u.user_id DESC
  `)).recordset;
}

async function userExists(email) {
  const pool = await getPool();
  const result = await pool.request()
    .input("email", sql.VarChar, email)
    .query("SELECT 1 AS found FROM tbUsers WHERE email=@email");
  return result.recordset.length > 0;
}

async function createUser(data) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const userResult = await new sql.Request(transaction)
      .input("name", sql.NVarChar, data.name)
      .input("email", sql.VarChar, data.email)
      .input("password", sql.VarChar, data.passwordHash)
      .input("role", sql.VarChar, data.role)
      .query(`INSERT INTO tbUsers(name,email,password,role)
              OUTPUT INSERTED.user_id
              VALUES(@name,@email,@password,@role)`);
    const userId = userResult.recordset[0].user_id;
    await transaction.commit();
    return { user_id: userId, name: data.name, email: data.email, role: data.role };
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function updateUser(userId, data) {
  const pool = await getPool();
  const request = pool.request()
    .input("user_id", sql.Int, userId)
    .input("name", sql.NVarChar, data.name ?? null)
    .input("role", sql.VarChar, data.role ?? null)
    .input("store_name", sql.NVarChar, data.store_name ?? null)
    .input("bank_name", sql.NVarChar, data.bank_name ?? null)
    .input("bank_account", sql.VarChar, data.bank_account ?? null);

  const result = await request.query(`
    IF NOT EXISTS (SELECT 1 FROM tbUsers WHERE user_id=@user_id)
      THROW 50004, 'Pengguna tidak ditemukan.', 1;
    IF @role IS NOT NULL AND EXISTS (
      SELECT 1 FROM tbUsers WHERE user_id=@user_id AND role='Tenant'
    )
      THROW 50005, 'Peran akun Tenant tidak dapat diubah dari pengelolaan staf.', 1;
    UPDATE tbUsers SET
      name=COALESCE(@name,name),
      role=COALESCE(@role,role)
    WHERE user_id=@user_id;
    UPDATE t SET
      store_name=COALESCE(@store_name,t.store_name),
      bank_name=COALESCE(@bank_name,t.bank_name),
      bank_account=COALESCE(@bank_account,t.bank_account)
    FROM tbTenants t JOIN tbUsers u ON u.user_id=t.user_id
    WHERE u.user_id=@user_id;
  `);
  if (!result.rowsAffected.some(rows => rows > 0)) throw new AppError("Pengguna tidak ditemukan.", 404);
  return (await pool.request().input("user_id", sql.Int, userId)
    .query("SELECT u.*,t.store_name,t.bank_name,t.bank_account,t.total_balance FROM tbUsers u LEFT JOIN tbTenants t ON t.user_id=u.user_id WHERE u.user_id=@user_id"))
    .recordset[0];
}

async function resetUserPassword(userId, passwordHash) {
  const pool = await getPool();
  const result = await pool.request()
    .input("user_id", sql.Int, userId)
    .input("password", sql.VarChar, passwordHash)
    .query("UPDATE tbUsers SET password=@password WHERE user_id=@user_id");
  if (!result.rowsAffected.some(rows => rows > 0)) throw new AppError("Pengguna tidak ditemukan.", 404);
  return { user_id: userId, password_reset: true };
}

async function deleteUser(userId) {
  const pool = await getPool();
  const result = await pool.request().input("user_id", sql.Int, userId)
    .query("DELETE FROM tbUsers WHERE user_id=@user_id");
  if (!result.rowsAffected.some(rows => rows > 0)) throw new AppError("Pengguna tidak ditemukan.", 404);
  return { deleted: true };
}

async function listRacks() {
  const pool = await getPool();
  return (await pool.request().query("SELECT * FROM tbRacks ORDER BY rack_code")).recordset;
}

async function upsertRack(data, rackId) {
  const pool = await getPool();
  const request = pool.request()
    .input("rack_id", sql.Int, rackId || null)
    .input("rack_code", sql.VarChar, data.rack_code)
    .input("zone_location", sql.NVarChar, data.zone_location)
    .input("allowed_category", sql.VarChar, data.allowed_category)
    .input("monthly_fee", sql.Decimal(12, 2), data.monthly_fee);
  if (rackId) {
    const result = await request.query(`UPDATE tbRacks SET rack_code=@rack_code,zone_location=@zone_location,
      allowed_category=@allowed_category,monthly_fee=@monthly_fee WHERE rack_id=@rack_id`);
    if (!result.rowsAffected.some(rows => rows > 0)) throw new AppError("Rak tidak ditemukan.", 404);
  } else {
    await request.query(`INSERT INTO tbRacks(rack_code,zone_location,allowed_category,monthly_fee)
      VALUES(@rack_code,@zone_location,@allowed_category,@monthly_fee)`);
  }
  return rackId ? { rack_id: rackId } : { created: true };
}

async function deleteRack(rackId) {
  const pool = await getPool();
  const result = await pool.request().input("rack_id", sql.Int, rackId).query(`
    IF EXISTS (SELECT 1 FROM tbRackRentals WHERE rack_id=@rack_id)
      THROW 50001, 'Rak tidak dapat dihapus karena sudah memiliki riwayat/pengajuan sewa.', 1;
    DELETE FROM tbRacks WHERE rack_id=@rack_id;
  `);
  if (!result.rowsAffected.some(rows => rows > 0)) throw new AppError("Rak tidak ditemukan.", 404);
  return { deleted: true };
}

async function listGroups() {
  const pool = await getPool();
  return (await pool.request().query("SELECT * FROM tbGroups ORDER BY group_name")).recordset;
}

async function upsertGroup(data, groupId) {
  const pool = await getPool();
  const request = pool.request().input("group_name", sql.NVarChar, data.group_name).input("group_id", sql.Int, groupId || null);
  if (groupId) {
    const result = await request.query("UPDATE tbGroups SET group_name=@group_name WHERE group_id=@group_id");
    if (!result.rowsAffected.some(rows => rows > 0)) throw new AppError("Grup tidak ditemukan.", 404);
  }
  else await request.query("INSERT INTO tbGroups(group_name) VALUES(@group_name)");
  return { ok: true };
}

async function deleteGroup(groupId) {
  const pool = await getPool();
  const result = await pool.request().input("group_id", sql.Int, groupId).query(`
    IF EXISTS (SELECT 1 FROM tbItems WHERE group_id=@group_id)
      THROW 50001, 'Grup tidak dapat dihapus karena masih digunakan oleh barang titipan.', 1;
    DELETE FROM tbGroups WHERE group_id=@group_id;
  `);
  if (!result.rowsAffected.some(rows => rows > 0)) throw new AppError("Grup tidak ditemukan.", 404);
  return { deleted: true };
}

async function updateRentalStatus(rentalId, status) {
  if (!["Active", "Cancelled"].includes(status)) throw new AppError("Status sewa tidak valid.");
  const pool = await getPool();
  const result = await pool.request().input("rental_id", sql.Int, rentalId).input("status", sql.VarChar, status)
    .query(`
      IF NOT EXISTS (SELECT 1 FROM tbRackRentals WHERE rental_id=@rental_id AND status='Pending')
        THROW 50002, 'Pengajuan sewa tidak ditemukan atau sudah diproses.', 1;
      IF @status='Active' AND EXISTS (
        SELECT 1 FROM tbRackRentals target
        JOIN tbRackRentals activeRental ON activeRental.rack_id=target.rack_id
        WHERE target.rental_id=@rental_id AND activeRental.status='Active'
      )
        THROW 50003, 'Rak sudah memiliki sewa aktif.', 1;
      UPDATE tbRackRentals SET status=@status WHERE rental_id=@rental_id;
    `);
  if (!result.rowsAffected.some(rows => rows > 0)) throw new AppError("Pengajuan sewa tidak dapat diperbarui.", 409);
  return { rental_id: rentalId, status };
}

async function listRentals() {
  const pool = await getPool();
  return (await pool.request().query(`
    SELECT rr.*,r.rack_code,r.zone_location,r.allowed_category,r.monthly_fee,
           t.store_name,u.name AS tenant_name
    FROM tbRackRentals rr
    JOIN tbRacks r ON r.rack_id=rr.rack_id
    JOIN tbTenants t ON t.tenant_id=rr.tenant_id
    JOIN tbUsers u ON u.user_id=t.user_id
    ORDER BY CASE WHEN rr.status='Pending' THEN 0 ELSE 1 END,rr.rental_id DESC
  `)).recordset;
}

async function listItems(status) {
  const pool = await getPool();
  const request = pool.request();
  let filter = "";
  if (status && ["Pending", "Available"].includes(status)) {
    request.input("status", sql.VarChar, status);
    filter = "WHERE i.status=@status";
  }
  return (await request.query(`
    SELECT i.*,r.rack_code,g.group_name FROM tbItems i
    JOIN tbRackRentals rr ON rr.rental_id=i.rental_id
    JOIN tbRacks r ON r.rack_id=rr.rack_id
    LEFT JOIN tbGroups g ON g.group_id=i.group_id
    ${filter} ORDER BY i.item_id DESC
  `)).recordset;
}

async function pendingItems() {
  return listItems("Pending");
}

async function approveItem(itemId, adminId) {
  const pool = await getPool();
  await pool.request()
    .input("item_id", sql.Int, itemId)
    .input("admin_user_id", sql.Int, adminId)
    .execute("sp_ApproveConsignmentItem");
  return { item_id: itemId, status: "Available" };
}

async function returnItem(itemId, adminId, reason) {
  if (!["Lease Expired", "Tenant Recall", "Rejected"].includes(reason)) throw new AppError("Alasan pengembalian tidak valid.");
  const pool = await getPool();
  const item = await pool.request().input("item_id", sql.Int, itemId)
    .query("SELECT status FROM tbItems WHERE item_id=@item_id");
  const expectedStatus = reason === "Rejected" ? "Pending" : "Available";
  if (!item.recordset[0] || item.recordset[0].status !== expectedStatus) {
    throw new AppError(reason === "Rejected"
      ? "Hanya barang Pending yang dapat ditolak."
      : "Hanya barang Available yang dapat dikembalikan.", 409);
  }
  await pool.request()
    .input("item_id", sql.Int, itemId)
    .input("admin_user_id", sql.Int, adminId)
    .input("return_reason", sql.VarChar, reason)
    .execute("sp_ReturnConsignmentItem");
  return { item_id: itemId, status: "Returned", return_reason: reason };
}

async function payouts(status) {
  const pool = await getPool();
  const request = pool.request();
  let query = `SELECT p.*,u.name AS tenant_name,t.store_name,t.bank_name,t.bank_account,
                      d.detail_id,d.item_id,i.item_name,d.selling_price,d.tenant_earning
               FROM tbPayouts p JOIN tbTenants t ON t.tenant_id=p.tenant_id
               LEFT JOIN tbUsers u ON u.user_id=t.user_id
               JOIN tbTransactionDetails d ON d.detail_id=p.detail_id
               JOIN tbItems i ON i.item_id=d.item_id`;
  if (status) {
    request.input("status", sql.VarChar, status);
    query += " WHERE p.status=@status";
  }
  query += " ORDER BY p.payout_id DESC";
  return (await request.query(query)).recordset;
}

async function completePayout(payoutId, adminId) {
  const pool = await getPool();
  await pool.request()
    .input("payout_id", sql.Int, payoutId)
    .input("admin_user_id", sql.Int, adminId)
    .execute("sp_CompletePayout");
  return { payout_id: payoutId, status: "Completed" };
}

async function rejectPayout(payoutId) {
  const pool = await getPool();
  await pool.request().input("payout_id", sql.Int, payoutId)
    .query("UPDATE tbPayouts SET status='Rejected' WHERE payout_id=@payout_id");
  return { payout_id: payoutId, status: "Rejected" };
}

async function listTenants() {
  const pool = await getPool();
  return (await pool.request().query(`
    SELECT t.tenant_id,t.store_name,u.name
    FROM tbTenants t JOIN tbUsers u ON u.user_id=t.user_id
    ORDER BY t.store_name,u.name
  `)).recordset;
}

async function salesReport(from, to, tenantId, search) {
  const pool = await getPool();
  const request = pool.request()
    .input("from_date", sql.Date, from ? new Date(`${from}T00:00:00.000Z`) : new Date("2000-01-01T00:00:00.000Z"))
    .input("to_date", sql.Date, to ? new Date(`${to}T00:00:00.000Z`) : new Date("2099-12-31T00:00:00.000Z"))
    .input("tenant_id", sql.Int, tenantId)
    .input("search", sql.NVarChar(100), search || null);
  return (await request.query(`
    SELECT st.transaction_id,st.transaction_date,st.payment_method,
           t.tenant_id,t.store_name,i.item_name,r.rack_code,
           td.selling_price AS gross_amount,td.store_commission AS commission_income,td.tenant_earning
    FROM tbSalesTransactions st
    JOIN tbTransactionDetails td ON td.transaction_id=st.transaction_id
    JOIN tbItems i ON i.item_id=td.item_id
    JOIN tbRackRentals rr ON rr.rental_id=i.rental_id
    JOIN tbRacks r ON r.rack_id=rr.rack_id
    JOIN tbTenants t ON t.tenant_id=rr.tenant_id
    WHERE st.transaction_date>=@from_date
      AND st.transaction_date<DATEADD(day,1,@to_date)
      AND (@tenant_id IS NULL OR t.tenant_id=@tenant_id)
      AND (@search IS NULL OR CHARINDEX(@search,i.item_name)>0
        OR CHARINDEX(@search,r.rack_code)>0
        OR CHARINDEX(@search,CONVERT(nvarchar(20),st.transaction_id))>0)
    ORDER BY st.transaction_date DESC,st.transaction_id DESC
  `)).recordset;
}

module.exports = {
  dashboard,listUsers,userExists,createUser,updateUser,resetUserPassword,deleteUser,listRacks,upsertRack,deleteRack,listGroups,upsertGroup,deleteGroup,
  updateRentalStatus,listRentals,listItems,pendingItems,approveItem,returnItem,payouts,completePayout,rejectPayout,listTenants,salesReport,
};
