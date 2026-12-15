-- DML seed only. Jalankan hanya setelah objek database db_RackPop yang sudah ada tersedia.
-- Password default: admin123 / kasir123 / tenant123

SET NOCOUNT ON;

IF NOT EXISTS (SELECT 1 FROM tbUsers WHERE email='admin@rackpop.com')
  INSERT INTO tbUsers(name,email,password,role)
  VALUES(N'Administrator RackPop','admin@rackpop.com','$2b$12$wdq8V34iybi37OJP2hHGZuHl6XzxtgzFMM3E24HefMKM7sRv7TAxa','Admin');

IF NOT EXISTS (SELECT 1 FROM tbUsers WHERE email='kasir@rackpop.com')
  INSERT INTO tbUsers(name,email,password,role)
  VALUES(N'Kasir RackPop','kasir@rackpop.com','$2b$12$rGTcR8x8BdZk7etr4nt0huTi.GltOXujhvrOx5UzjZ9xTCD/ZDDe6','Kasir');

IF NOT EXISTS (SELECT 1 FROM tbUsers WHERE email='arin@gmail.com')
BEGIN
  INSERT INTO tbUsers(name,email,password,role)
  OUTPUT INSERTED.user_id
  VALUES(N'Arin','arin@gmail.com','$2b$12$83yJSwgTZkqo5qwb.Bb/buk53iWlfCKkjIiRE5nwauwDAr9FCs4Vu','Tenant');

  DECLARE @tenant_user_id INT = SCOPE_IDENTITY();
  INSERT INTO tbTenants(user_id,store_name,bank_name,bank_account,total_balance)
  VALUES(@tenant_user_id,N'Arin Store',N'Bank Central Asia','7752572007',0);
END;

INSERT INTO tbRacks(rack_code,zone_location,allowed_category,monthly_fee)
SELECT v.rack_code,v.zone_location,v.allowed_category,v.monthly_fee
FROM (VALUES
  ('R-A01',N'Zona A','Photocard',150000),
  ('R-A02',N'Zona A','Album',150000),
  ('R-B01',N'Zona B','Merch',150000),
  ('R-B02',N'Zona B','General',150000)
) v(rack_code,zone_location,allowed_category,monthly_fee)
WHERE NOT EXISTS (SELECT 1 FROM tbRacks r WHERE r.rack_code=v.rack_code);

INSERT INTO tbGroups(group_name)
SELECT v.group_name FROM (VALUES
  (N'SEVENTEEN'),(N'TWS'),(N'BOYNEXTDOOR'),(N'aespa'),(N'Stray Kids'),
  (N'TWICE'),(N'BLACKPINK'),(N'izna')
) v(group_name)
WHERE NOT EXISTS (SELECT 1 FROM tbGroups g WHERE g.group_name=v.group_name);
