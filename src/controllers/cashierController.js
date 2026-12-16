const repo = require("../repositories/cashierRepository");
const catalog = require("../repositories/catalogRepository");
const { AppError } = require("../models/Errors");
const wrap=(fn)=>(req,res,next)=>fn(req,res).catch(next);

module.exports={
 dashboard:wrap(async(req,res)=>res.json({success:true,data:await repo.dashboard(req.user.user_id)})),
 dashboardOverview:wrap(async(req,res)=>res.json({success:true,data:await repo.dashboardOverview(req.user.user_id)})),
 catalog:wrap(async(req,res)=>res.json({success:true,data:await catalog.availableItems()})),
 checkout:wrap(async(req,res)=>{
   if(!Array.isArray(req.body.item_ids)||req.body.item_ids.length===0) throw new AppError("Keranjang tidak boleh kosong.");
   if(req.body.item_ids.some(id=>!Number.isInteger(Number(id))||Number(id)<1)
     ||new Set(req.body.item_ids.map(Number)).size!==req.body.item_ids.length) throw new AppError("Daftar barang di keranjang tidak valid.");
   if(!["Cash","QRIS","Transfer","Debit"].includes(req.body.payment_method)) throw new AppError("Metode pembayaran tidak valid.");
   res.status(201).json({success:true,data:await repo.checkout(req.user.user_id,req.body.payment_method,req.body.item_ids.map(Number))});
 }),
 transactions:wrap(async(req,res)=>res.json({success:true,data:await repo.transactions(req.user.user_id)})),
 receipt:wrap(async(req,res)=>{
   const transactionId=Number(req.params.id);
   if(!Number.isInteger(transactionId)||transactionId<1) throw new AppError("ID transaksi tidak valid.");
   res.json({success:true,data:await repo.transactionReceipt(transactionId,req.user.user_id)});
 }),
};
