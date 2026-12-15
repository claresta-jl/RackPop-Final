function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  const status = err.statusCode || (err.number >= 50001 && err.number <= 50999 ? 422 : 500);
  const message = err.originalError?.info?.message
    || err.message
    || "Terjadi kesalahan pada server.";

  res.status(status).json({
    success: false,
    message,
    code: err.number || err.code || null,
  });
}

module.exports = { errorHandler };
