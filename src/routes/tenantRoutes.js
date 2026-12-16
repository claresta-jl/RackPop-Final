const express=require("express");
const router=express.Router();
const c=require("../controllers/tenantController");
const {authenticate,authorize}=require("../middlewares/auth");

router.use(authenticate,authorize("Tenant"));
router.get("/dashboard",c.dashboard);
router.get("/rentals/available-racks",c.availableRacks);
router.get("/groups",c.groups);
router.get("/rentals",c.rentals);
router.post("/rentals",c.requestRental);
router.put("/rentals/:id/cancel",c.cancelRental);
router.put("/rentals/:id",c.updateRental);
router.get("/items",c.items);
router.post("/items",c.upsertItem);
router.put("/items/:id",c.upsertItem);
router.delete("/items/:id",c.deleteItem);
router.post("/items/:id/return",c.recallItem);
router.post("/estimate",c.estimate);
router.get("/sales/unpaid",c.unpaidSales);
router.get("/payouts",c.payouts);
router.post("/payouts",c.requestPayout);
router.get("/report",c.report);

module.exports=router;
