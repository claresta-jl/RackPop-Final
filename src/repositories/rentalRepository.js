const { getPool, sql } = require("../config/db");
const { AppError } = require("../models/Errors");

async function cancelActiveRental(rentalId, tenantId) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    const request = new sql.Request(transaction)
      .input("rental_id", sql.Int, rentalId);
    const tenantFilter = tenantId == null ? "" : " AND tenant_id=@tenant_id";
    if (tenantId != null) request.input("tenant_id", sql.Int, tenantId);

    const rental = await request.query(`
      SELECT status FROM tbRackRentals WITH (UPDLOCK,HOLDLOCK)
      WHERE rental_id=@rental_id${tenantFilter}
    `);
    if (!rental.recordset[0]) throw new AppError("Kontrak sewa tidak ditemukan.", 404);
    if (rental.recordset[0].status !== "Active") {
      throw new AppError("Hanya kontrak sewa Active yang dapat dibatalkan.", 409);
    }

    await new sql.Request(transaction)
      .input("rental_id", sql.Int, rentalId)
      .query(`
        UPDATE tbItems
        SET status='Returned',returned_at=GETDATE()
        WHERE rental_id=@rental_id AND status IN ('Active','Available','Pending')
      `);

    await new sql.Request(transaction)
      .input("rental_id", sql.Int, rentalId)
      .query(`
        UPDATE tbRackRentals
        SET status='Cancelled',end_date=GETDATE()
        WHERE rental_id=@rental_id AND status='Active'
      `);

    await transaction.commit();
    return { rental_id: rentalId, status: "Cancelled" };
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

module.exports = { cancelActiveRental };
