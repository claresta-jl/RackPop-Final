const jwt = require("jsonwebtoken");
const { AppError } = require("../models/Errors");

function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw new AppError("Token autentikasi diperlukan.", 401);

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    next(new AppError("Sesi tidak valid atau sudah kedaluwarsa.", 401));
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError("Anda tidak memiliki akses untuk fitur ini.", 403));
    }
    next();
  };
}

module.exports = { authenticate, authorize };
