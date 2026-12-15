require("dotenv").config();

const bcrypt = require("bcryptjs");
const { getPool, sql, closePool } = require("./src/config/db");

const groups = ["SEVENTEEN", "TWS", "BOYNEXTDOOR", "aespa", "Stray Kids", "TWICE", "BLACKPINK", "izna"];
const demoItems = [
  { item_name: "Photocard Mingyu", member_name: "Mingyu", group_name: "SEVENTEEN", category: "Photocard", base_price: 150000, status: "Available" },
  { item_name: "Photocard Hoshi", member_name: "Hoshi", group_name: "SEVENTEEN", category: "Photocard", base_price: 125000, status: "Available" },
  { item_name: "Photocard Shinyu", member_name: "Shinyu", group_name: "TWS", category: "Photocard", base_price: 90000, status: "Pending" },
  { item_name: "Photocard Jaehyun", member_name: "Jaehyun", group_name: "BOYNEXTDOOR", category: "Photocard", base_price: 110000, status: "Pending" },
];

async function seed() {
  const pool = await getPool();
  const passwordHash = await bcrypt.hash("123456", 12);
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const accounts = [
      { name: "Administrator RackPop", email: "admin@rackpop.com", role: "Admin" },
      { name: "Kasir RackPop", email: "kasir@rackpop.com", role: "Kasir" },
      { name: "Arin", email: "arin@gmail.com", role: "Tenant" },
    ];
    for (const account of accounts) {
      await new sql.Request(transaction)
        .input("name", sql.NVarChar, account.name)
        .input("email", sql.VarChar, account.email)
        .input("password", sql.VarChar, passwordHash)
        .input("role", sql.VarChar, account.role)
        .query(`
          IF EXISTS (SELECT 1 FROM tbUsers WHERE email=@email)
            UPDATE tbUsers SET name=@name,password=@password,role=@role WHERE email=@email;
          ELSE
            INSERT INTO tbUsers(name,email,password,role) VALUES(@name,@email,@password,@role);
        `);
    }

    await new sql.Request(transaction).query(`
      MERGE tbRacks AS target
      USING (VALUES
        ('R-A01',N'Zona A','Photocard',150000),
        ('R-A02',N'Zona A','Album',150000),
        ('R-B01',N'Zona B','Merch',150000),
        ('R-B02',N'Zona B','General',150000)
      ) AS source(rack_code,zone_location,allowed_category,monthly_fee)
      ON target.rack_code=source.rack_code
      WHEN MATCHED THEN UPDATE SET
        zone_location=source.zone_location,allowed_category=source.allowed_category,monthly_fee=source.monthly_fee
      WHEN NOT MATCHED THEN INSERT(rack_code,zone_location,allowed_category,monthly_fee)
        VALUES(source.rack_code,source.zone_location,source.allowed_category,source.monthly_fee);
    `);

    for (const group of groups) {
      await new sql.Request(transaction).input("group_name", sql.NVarChar, group)
        .query("IF NOT EXISTS (SELECT 1 FROM tbGroups WHERE group_name=@group_name) INSERT INTO tbGroups(group_name) VALUES(@group_name)");
    }

    const userResult = await new sql.Request(transaction)
      .input("email", sql.VarChar, "arin@gmail.com")
      .query("SELECT user_id FROM tbUsers WHERE email=@email");
    const userId = userResult.recordset[0]?.user_id;
    if (!userId) throw new Error("Akun tenant Arin gagal dibuat.");

    await new sql.Request(transaction)
      .input("user_id", sql.Int, userId)
      .query(`
        IF NOT EXISTS (SELECT 1 FROM tbTenants WHERE user_id=@user_id)
          INSERT INTO tbTenants(user_id,store_name,bank_name,bank_account,total_balance)
          VALUES(@user_id,N'Arin Store',N'Bank Central Asia','7752572007',0);
        ELSE
          UPDATE tbTenants SET store_name=N'Arin Store' WHERE user_id=@user_id;
      `);

    const tenantResult = await new sql.Request(transaction)
      .input("user_id", sql.Int, userId)
      .query("SELECT tenant_id FROM tbTenants WHERE user_id=@user_id");
    const tenantId = tenantResult.recordset[0].tenant_id;
    const rackResult = await new sql.Request(transaction)
      .query("SELECT rack_id,monthly_fee FROM tbRacks WHERE rack_code='R-A01'");
    const rack = rackResult.recordset[0];
    if (!rack) throw new Error("Rak R-A01 tidak ditemukan.");

    const currentActive = await new sql.Request(transaction)
      .input("rack_id", sql.Int, rack.rack_id)
      .query("SELECT tenant_id FROM tbRackRentals WHERE rack_id=@rack_id AND status='Active'");
    if (currentActive.recordset.some(row => row.tenant_id !== tenantId)) {
      throw new Error("Rak R-A01 sudah disewa tenant lain; data demo tidak mengubah kontrak aktif tersebut.");
    }

    let rentalResult = await new sql.Request(transaction)
      .input("tenant_id", sql.Int, tenantId)
      .input("rack_id", sql.Int, rack.rack_id)
      .query("SELECT TOP 1 rental_id FROM tbRackRentals WHERE tenant_id=@tenant_id AND rack_id=@rack_id AND status='Active' ORDER BY rental_id DESC");
    let rentalId = rentalResult.recordset[0]?.rental_id;
    if (rentalId) {
      await new sql.Request(transaction)
        .input("rental_id", sql.Int, rentalId)
        .input("rental_fee", sql.Decimal(12, 2), Number(rack.monthly_fee) * 2)
        .query(`UPDATE tbRackRentals SET commission_rate=10,rental_fee=@rental_fee,
                start_date=CAST(DATEADD(day,-1,GETDATE()) AS DATE),
                end_date=CAST(DATEADD(month,2,GETDATE()) AS DATE)
                WHERE rental_id=@rental_id`);
    }
    if (!rentalId) {
      const pending = await new sql.Request(transaction)
        .input("tenant_id", sql.Int, tenantId)
        .input("rack_id", sql.Int, rack.rack_id)
        .query("SELECT TOP 1 rental_id FROM tbRackRentals WHERE tenant_id=@tenant_id AND rack_id=@rack_id AND status='Pending' ORDER BY rental_id DESC");
      rentalId = pending.recordset[0]?.rental_id;
      if (rentalId) {
        await new sql.Request(transaction)
          .input("rental_id", sql.Int, rentalId)
          .input("rental_fee", sql.Decimal(12, 2), Number(rack.monthly_fee) * 2)
          .query(`UPDATE tbRackRentals SET status='Active',commission_rate=10,rental_fee=@rental_fee,
                  start_date=CAST(DATEADD(day,-1,GETDATE()) AS DATE),
                  end_date=CAST(DATEADD(month,2,GETDATE()) AS DATE)
                  WHERE rental_id=@rental_id`);
      } else {
        const inserted = await new sql.Request(transaction)
          .input("tenant_id", sql.Int, tenantId)
          .input("rack_id", sql.Int, rack.rack_id)
          .input("rental_fee", sql.Decimal(12, 2), Number(rack.monthly_fee) * 2)
          .query(`
            INSERT INTO tbRackRentals(tenant_id,rack_id,commission_rate,rental_fee,start_date,end_date,status)
            OUTPUT INSERTED.rental_id
            VALUES(@tenant_id,@rack_id,10,@rental_fee,CAST(DATEADD(day,-1,GETDATE()) AS DATE),
                   CAST(DATEADD(month,2,GETDATE()) AS DATE),'Active')
          `);
        rentalId = inserted.recordset[0].rental_id;
      }
    }

    for (const item of demoItems) {
      await new sql.Request(transaction)
        .input("rental_id", sql.Int, rentalId)
        .input("item_name", sql.NVarChar, item.item_name)
        .input("member_name", sql.NVarChar, item.member_name)
        .input("group_name", sql.NVarChar, item.group_name)
        .input("category", sql.VarChar, item.category)
        .input("base_price", sql.Decimal(12, 2), item.base_price)
        .input("selling_price", sql.Decimal(12, 2), Math.ceil(item.base_price / 0.9 * 100) / 100)
        .input("status", sql.VarChar, item.status)
        .query(`
          IF EXISTS (SELECT 1 FROM tbItems WHERE rental_id=@rental_id AND item_name=@item_name)
            UPDATE tbItems SET status=@status,member_name=@member_name,
              group_id=(SELECT TOP 1 group_id FROM tbGroups WHERE group_name=@group_name),
              category=@category,base_price=@base_price,selling_price=@selling_price
            WHERE rental_id=@rental_id AND item_name=@item_name;
          ELSE
            INSERT INTO tbItems(rental_id,group_id,item_name,member_name,category,condition_grade,base_price,selling_price,status)
            SELECT @rental_id,g.group_id,@item_name,@member_name,@category,N'Like New',@base_price,@selling_price,@status
            FROM tbGroups g WHERE g.group_name=@group_name;
        `);
    }

    await transaction.commit();
    console.log("Seed demo RackPop selesai. Semua akun demo menggunakan password 123456.");
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

seed()
  .catch(error => {
    console.error("Seed demo gagal:", error.message);
    process.exitCode = 1;
  })
  .finally(closePool);
