const express=require("express");
const router=express.Router();
const c=require("../controllers/cashierController");
const {authenticate,authorize}=require("../middlewares/auth");

router.use(authenticate,authorize("Kasir"));
router.get("/dashboard",c.dashboard);
router.get("/dashboard/overview",c.dashboardOverview);
router.get("/catalog",c.catalog);
router.post("/checkout",c.checkout);
router.get("/transactions",c.transactions);
router.get("/transactions/:id/receipt",c.receipt);

module.exports=router;
