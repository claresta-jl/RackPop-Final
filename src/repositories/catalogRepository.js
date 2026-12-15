const { getPool, sql } = require("../config/db");

async function availableRacks() {
  const pool = await getPool();
  return (await pool.request().query(`
    SELECT available.rack_id,r.rack_code,r.zone_location,r.allowed_category,r.monthly_fee
    FROM vw_AvailableRacks available
    JOIN tbRacks r ON r.rack_id=available.rack_id
    ORDER BY r.rack_code
  `)).recordset;
}

async function availableItems() {
  const pool = await getPool();
  return (await pool.request().query("SELECT * FROM vw_AvailableItemsPOS")).recordset;
}

async function activeRentals() {
  const pool = await getPool();
  return (await pool.request().query("SELECT * FROM vw_ActiveRackRentals")).recordset;
}

async function expiringRentals() {
  const pool = await getPool();
  return (await pool.request().query("SELECT * FROM vw_ExpiringRackRentals")).recordset;
}

async function slowMovingItems() {
  const pool = await getPool();
  return (await pool.request().query("SELECT * FROM vw_SlowMovingItems")).recordset;
}

async function tenantUnpaidSales(tenantId) {
  const pool = await getPool();
  return (await pool.request()
    .input("tenant_id", sql.Int, tenantId)
    .query("SELECT * FROM vw_TenantUnpaidSales WHERE tenant_id = @tenant_id")
  ).recordset;
}

async function calculateCommission(sellingPrice, commissionRate) {
  const pool = await getPool();
  const result = await pool.request()
    .input("selling_price", sql.Decimal(12, 2), sellingPrice)
    .input("commission_rate", sql.Decimal(5, 2), commissionRate)
    .query("SELECT dbo.fn_CalculateStoreCommission(@selling_price, @commission_rate) AS commission");
  return result.recordset[0].commission;
}

async function tenantUnclaimedBalance(tenantId) {
  const pool = await getPool();
  const result = await pool.request()
    .input("tenant_id", sql.Int, tenantId)
    .query("SELECT dbo.fn_GetTenantUnclaimedBalance(@tenant_id) AS unclaimed_balance");
  return result.recordset[0].unclaimed_balance;
}

module.exports = {
  availableRacks, availableItems, activeRentals, expiringRentals, slowMovingItems,
  tenantUnpaidSales, calculateCommission, tenantUnclaimedBalance,
};
