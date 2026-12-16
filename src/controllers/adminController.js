const repo = require("../repositories/adminRepository");
const catalog = require("../repositories/catalogRepository");
const adminService = require("../services/adminService");
const rentalService = require("../services/rentalService");
const { parseReportFilters } = require("../services/reportFilterService");
const { AppError } = require("../models/Errors");

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
async function send(res, data) { res.json({ success: true, data }); }
function id(req) {
  const value = Number(req.params.id);
  if (!Number.isInteger(value) || value < 1) throw new AppError("ID tidak valid.");
  return value;
}
function rentalId(req) {
  const value = Number(req.params.rentalId);
  if (!Number.isInteger(value) || value < 1) throw new AppError("ID sewa tidak valid.");
  return value;
}

module.exports = {
  dashboard: wrap(async (req,res) => send(res,{...await repo.dashboard(), expiring:await catalog.expiringRentals()})),
  users: wrap(async (req,res) => send(res,await repo.listUsers())),
  createUser: wrap(async (req,res) => res.status(201).json({success:true,data:await adminService.createUser(req.body)})),
  updateUser: wrap(async (req,res) => send(res,await adminService.updateUser(id(req),req.body))),
  resetUserPassword: wrap(async (req,res) => send(res,await adminService.resetUserPassword(id(req),req.body.password))),
  deleteUser: wrap(async (req,res) => {
    const userId=id(req);
    if (userId===req.user.user_id) throw new AppError("Akun yang sedang digunakan tidak dapat dihapus.");
    return send(res,await repo.deleteUser(userId));
  }),
  racks: wrap(async (req,res) => send(res,await repo.listRacks())),
  upsertRack: wrap(async (req,res) => send(res,await adminService.saveRack(req.body,req.params.id ? id(req):null))),
  deleteRack: wrap(async (req,res) => send(res,await repo.deleteRack(id(req)))),
  groups: wrap(async (req,res) => send(res,await repo.listGroups())),
  upsertGroup: wrap(async (req,res) => send(res,await adminService.saveGroup(req.body,req.params.id ? id(req):null))),
  deleteGroup: wrap(async (req,res) => send(res,await repo.deleteGroup(id(req)))),
  activeRentals: wrap(async (req,res) => send(res,await catalog.activeRentals())),
  rentals: wrap(async (req,res) => send(res,await repo.listRentals())),
  cancelRental: wrap(async (req,res) => send(res,await rentalService.cancelRental(rentalId(req)))),
  updateRental: wrap(async (req,res) => send(res,await repo.updateRentalStatus(id(req),req.body.status))),
  availableRacks: wrap(async (req,res) => send(res,await catalog.availableRacks())),
  pendingItems: wrap(async (req,res) => send(res,await repo.pendingItems())),
  items: wrap(async (req,res) => send(res,await repo.listItems(req.query.status))),
  approveItem: wrap(async (req,res) => send(res,await repo.approveItem(id(req),req.user.user_id))),
  returnItem: wrap(async (req,res) => send(res,await repo.returnItem(id(req),req.user.user_id,req.body.return_reason))),
  payouts: wrap(async (req,res) => send(res,await repo.payouts(req.query.status))),
  completePayout: wrap(async (req,res) => send(res,await repo.completePayout(id(req),req.user.user_id))),
  rejectPayout: wrap(async (req,res) => send(res,await repo.rejectPayout(id(req)))),
  report: wrap(async (req,res) => {
    const filters = parseReportFilters(req.query, true);
    const [sales,tenants,slowMoving] = await Promise.all([
      repo.salesReport(filters.from,filters.to,filters.tenantId,filters.search),
      repo.listTenants(),
      catalog.slowMovingItems()
    ]);
    return send(res,{sales,tenants,slow_moving:slowMoving});
  }),
};
