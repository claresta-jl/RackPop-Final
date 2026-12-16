const repository = require("../repositories/rentalRepository");

function cancelRental(rentalId, tenantId) {
  return repository.cancelActiveRental(rentalId, tenantId);
}

module.exports = { cancelRental };
