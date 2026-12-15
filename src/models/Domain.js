const UserRole = Object.freeze({ ADMIN: "Admin", CASHIER: "Kasir", TENANT: "Tenant" });
const RentalStatus = Object.freeze({ PENDING: "Pending", ACTIVE: "Active", EXPIRED: "Expired", CANCELLED: "Cancelled" });
const ItemStatus = Object.freeze({ PENDING: "Pending", AVAILABLE: "Available", SOLD: "Sold", RETURNED: "Returned" });
const PaymentMethod = Object.freeze({ CASH: "Cash", QRIS: "QRIS", TRANSFER: "Transfer", DEBIT: "Debit" });
const PayoutStatus = Object.freeze({ PENDING: "Pending", COMPLETED: "Completed", REJECTED: "Rejected" });

class User {
  constructor({ user_id, name, email, role, created_at }) {
    Object.assign(this, { user_id, name, email, role, created_at });
  }
}

class Tenant {
  constructor(data) { Object.assign(this, data); }
}

class Rack {
  constructor(data) { Object.assign(this, data); }
}

class RackRental {
  constructor(data) { Object.assign(this, data); }
}

class Group {
  constructor(data) { Object.assign(this, data); }
}

class Item {
  constructor(data) { Object.assign(this, data); }
}

class SalesTransaction {
  constructor(data) { Object.assign(this, data); }
}

class TransactionDetail {
  constructor(data) { Object.assign(this, data); }
}

class Payout {
  constructor(data) { Object.assign(this, data); }
}

module.exports = {
  UserRole, RentalStatus, ItemStatus, PaymentMethod, PayoutStatus,
  User, Tenant, Rack, RackRental, Group, Item, SalesTransaction, TransactionDetail, Payout,
};
