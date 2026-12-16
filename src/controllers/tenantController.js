const repo=require("../repositories/tenantRepository");
const service=require("../services/tenantService");
const rentalService=require("../services/rentalService");
const catalog=require("../repositories/catalogRepository");
const {parseReportFilters}=require("../services/reportFilterService");
const {AppError}=require("../models/Errors");
const wrap=(fn)=>(req,res,next)=>fn(req,res).catch(next);
const tenantId=(req)=>repo.getTenantId(req.user.user_id);
const id=(req)=>{
 const value=Number(req.params.id);
 if(!Number.isInteger(value)||value<1) throw new AppError("ID tidak valid.");
 return value;
};

module.exports={
 dashboard:wrap(async(req,res)=>{
  const data=await repo.dashboard(req.user.user_id);
  const tenantId=await repo.getTenantId(req.user.user_id);
  data.unclaimed_balance=await catalog.tenantUnclaimedBalance(tenantId);
  res.json({success:true,data});
 }),
 availableRacks:wrap(async(req,res)=>res.json({success:true,data:await catalog.availableRacks()})),
 groups:wrap(async(req,res)=>res.json({success:true,data:await repo.groups()})),
 rentals:wrap(async(req,res)=>res.json({success:true,data:await repo.rentals(req.user.user_id)})),
 requestRental:wrap(async(req,res)=>{
  res.status(201).json({success:true,data:await service.requestRental(req.user.user_id,req.body)});
 }),
 cancelRental:wrap(async(req,res)=>{
  const tenantId=await repo.getTenantId(req.user.user_id);
  res.json({success:true,data:await rentalService.cancelRental(id(req),tenantId)});
 }),
 updateRental:wrap(async(req,res)=>res.json({success:true,data:await repo.updateRental(req.user.user_id,id(req),req.body)})),
 items:wrap(async(req,res)=>res.json({success:true,data:await repo.items(req.user.user_id)})),
 upsertItem:wrap(async(req,res)=>{
  res.status(req.params.id?200:201).json({success:true,data:await service.saveItem(req.user.user_id,req.body,req.params.id?id(req):null)});
 }),
 deleteItem:wrap(async(req,res)=>res.json({success:true,data:await service.deletePendingItem(req.user.user_id,id(req))})),
 recallItem:wrap(async(req,res)=>res.json({success:true,data:await service.recallItem(req.user.user_id,id(req))})),
 estimate:wrap(async(req,res)=>{
  if(req.body.selling_price==null||req.body.commission_rate==null) throw new AppError("Harga jual dan komisi diperlukan.");
  const commission=await catalog.calculateCommission(req.body.selling_price,req.body.commission_rate);
  res.json({success:true,data:{commission,tenant_earning:Number(req.body.selling_price)-Number(commission)}});
 }),
 unpaidSales:wrap(async(req,res)=>{
  const id=await tenantId(req); res.json({success:true,data:await catalog.tenantUnpaidSales(id)});
 }),
 payouts:wrap(async(req,res)=>res.json({success:true,data:await repo.payouts(req.user.user_id)})),
 requestPayout:wrap(async(req,res)=>{
  res.status(201).json({success:true,data:await service.requestPayout(req.user.user_id,req.body.detail_id)});
 }),
 report:wrap(async(req,res)=>{
  const filters=parseReportFilters(req.query);
  res.json({success:true,data:await repo.salesReport(req.user.user_id,filters.from,filters.to,filters.search)});
 }),
};
