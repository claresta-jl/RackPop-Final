const { getPool, sql } = require("../config/db");
const { AppError } = require("../models/Errors");

async function dashboard(cashierUserId) {
  const pool = await getPool();
  const request = pool.request().input("cashier_user_id", sql.Int, cashierUserId);
  const result = await request.query(`
    SELECT
      COUNT(*) AS total_transactions,
      COALESCE(SUM(total_amount),0) AS today_income,
      COALESCE(SUM(CASE WHEN payment_method='Cash' THEN total_amount ELSE 0 END),0) AS cash_income,
      COALESCE(SUM(CASE WHEN payment_method='QRIS' THEN total_amount ELSE 0 END),0) AS qris_income,
      COALESCE(SUM(CASE WHEN payment_method='Transfer' THEN total_amount ELSE 0 END),0) AS transfer_income,
      COALESCE(SUM(CASE WHEN payment_method='Debit' THEN total_amount ELSE 0 END),0) AS debit_income
    FROM tbSalesTransactions
    WHERE cashier_user_id=@cashier_user_id
      AND CAST(transaction_date AS DATE)=CAST(GETDATE() AS DATE)
  `);
  return result.recordset[0];
}

async function checkout(cashierUserId, paymentMethod, itemIds) {
  const pool = await getPool();
  const request = pool.request()
    .input("cashier_user_id", sql.Int, cashierUserId)
    .input("payment_method", sql.VarChar, paymentMethod)
    .input("item_ids", sql.NVarChar(sql.MAX), itemIds.join(","))
    .output("new_transaction_id", sql.Int);
  const result = await request.execute("sp_ProcessPOSCheckout");
  const transactionId = Number(result.output?.new_transaction_id);
  if (!Number.isSafeInteger(transactionId) || transactionId < 1) {
    throw new AppError("Checkout berhasil diproses, tetapi ID transaksi tidak diterima dari sp_ProcessPOSCheckout.", 500);
  }
  return { transaction_id: transactionId };
}

async function transactions(cashierUserId) {
  const pool = await getPool();
  const result = await pool.request().input("cashier_user_id", sql.Int, cashierUserId).query(`
    SELECT st.*,c.name AS cashier_name,
      COUNT(td.detail_id) AS item_count
    FROM tbSalesTransactions st
    JOIN tbUsers c ON c.user_id=st.cashier_user_id
    LEFT JOIN tbTransactionDetails td ON td.transaction_id=st.transaction_id
    WHERE st.cashier_user_id=@cashier_user_id
    GROUP BY st.transaction_id,st.cashier_user_id,st.total_amount,st.payment_method,st.transaction_date,c.name
    ORDER BY st.transaction_date DESC
  `);
  return result.recordset;
}

async function dashboardOverview(cashierUserId) {
  const pool = await getPool();
  const [transactions, limitedStock] = await Promise.all([
    pool.request().input("cashier_user_id", sql.Int, cashierUserId).query(`
      SELECT TOP (5) st.transaction_id,st.transaction_date,st.payment_method,st.total_amount
      FROM tbSalesTransactions st
      WHERE st.cashier_user_id=@cashier_user_id
        AND CAST(st.transaction_date AS DATE)=CAST(GETDATE() AS DATE)
      ORDER BY st.transaction_date DESC,st.transaction_id DESC
    `),
    pool.request().query(`
      SELECT item_name,group_name,member_name,category,rack_code,tenant_store,selling_price,
             COUNT(*) AS remaining_stock
      FROM vw_AvailableItemsPOS
      GROUP BY item_name,group_name,member_name,category,rack_code,tenant_store,selling_price
      HAVING COUNT(*) BETWEEN 1 AND 2
      ORDER BY remaining_stock,item_name
    `),
  ]);
  return {
    recent_transactions: transactions.recordset,
    limited_stock: limitedStock.recordset,
  };
}

async function transactionReceipt(transactionId, cashierUserId) {
  const pool = await getPool();
  const request = pool.request()
    .input("transaction_id", sql.Int, transactionId)
    .input("cashier_user_id", sql.Int, cashierUserId);
  const transaction = await request.query(`
    SELECT st.*,u.name AS cashier_name
    FROM tbSalesTransactions st JOIN tbUsers u ON u.user_id=st.cashier_user_id
    WHERE st.transaction_id=@transaction_id AND st.cashier_user_id=@cashier_user_id
  `);
  if (!transaction.recordset[0]) return { transaction: null, details: [] };
  const details = await pool.request().input("transaction_id", sql.Int, transactionId).query(`
    SELECT td.*,i.item_name,i.member_name,r.rack_code,t.store_name,g.group_name
    FROM tbTransactionDetails td JOIN tbItems i ON i.item_id=td.item_id
    JOIN tbRackRentals rr ON rr.rental_id=i.rental_id JOIN tbRacks r ON r.rack_id=rr.rack_id
    JOIN tbTenants t ON t.tenant_id=rr.tenant_id
    LEFT JOIN tbGroups g ON g.group_id=i.group_id
    WHERE td.transaction_id=@transaction_id
  `);
  return { transaction: transaction.recordset[0], details: details.recordset };
}

module.exports = { dashboard, checkout, transactions, dashboardOverview, transactionReceipt };
