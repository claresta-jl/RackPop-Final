const bcrypt = require("bcryptjs");
const { getPool, sql } = require("../config/db");

async function findUserByEmail(email) {
  const pool = await getPool();
  const result = await pool.request()
    .input("email", sql.VarChar, email)
    .query("SELECT * FROM tbUsers WHERE email = @email");
  return result.recordset[0];
}

async function findUserById(userId) {
  const pool = await getPool();
  const result = await pool.request()
    .input("user_id", sql.Int, userId)
    .query(`SELECT u.user_id, u.name, u.email, u.role, u.created_at,
                   t.tenant_id, t.store_name, t.bank_name, t.bank_account, t.total_balance
            FROM tbUsers u LEFT JOIN tbTenants t ON t.user_id = u.user_id
            WHERE u.user_id = @user_id`);
  return result.recordset[0];
}

async function registerTenant({ name, email, password, store_name, bank_name, bank_account }) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const hash = await bcrypt.hash(password, 12);
    const request = new sql.Request(transaction);
    const userResult = await request
      .input("name", sql.NVarChar, name)
      .input("email", sql.VarChar, email)
      .input("password", sql.VarChar, hash)
      .query(`INSERT INTO tbUsers (name, email, password, role)
              OUTPUT INSERTED.user_id
              VALUES (@name, @email, @password, 'Tenant')`);
    const userId = userResult.recordset[0].user_id;
    await new sql.Request(transaction)
      .input("user_id", sql.Int, userId)
      .input("store_name", sql.NVarChar, store_name)
      .input("bank_name", sql.NVarChar, bank_name)
      .input("bank_account", sql.VarChar, bank_account)
      .query(`INSERT INTO tbTenants (user_id, store_name, bank_name, bank_account)
              VALUES (@user_id, @store_name, @bank_name, @bank_account)`);
    await transaction.commit();
    return findUserById(userId);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function updateProfile(userId, { name, password, store_name, bank_name, bank_account }) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const request = new sql.Request(transaction);
    request.input("name", sql.NVarChar, name ?? null);
    request.input("password", sql.VarChar, password ? await bcrypt.hash(password, 12) : null);
    request.input("user_id", sql.Int, userId);
    if (name || password) {
      await request.query(
        `UPDATE tbUsers SET
           name = COALESCE(@name, name),
           password = COALESCE(@password, password)
         WHERE user_id = @user_id`
      );
    }
    const user = await findUserById(userId);
    if (user?.role === "Tenant" && (store_name || bank_name || bank_account)) {
      await new sql.Request(transaction)
        .input("tenant_id", sql.Int, user.tenant_id)
        .input("store_name", sql.NVarChar, store_name)
        .input("bank_name", sql.NVarChar, bank_name)
        .input("bank_account", sql.VarChar, bank_account)
        .query(`UPDATE tbTenants SET
                  store_name = COALESCE(@store_name, store_name),
                  bank_name = COALESCE(@bank_name, bank_name),
                  bank_account = COALESCE(@bank_account, bank_account)
                WHERE tenant_id = @tenant_id`);
    }
    await transaction.commit();
    return findUserById(userId);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

module.exports = { findUserByEmail, findUserById, registerTenant, updateProfile };
