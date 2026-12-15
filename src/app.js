const path = require("path");
const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const cashierRoutes = require("./routes/cashierRoutes");
const tenantRoutes = require("./routes/tenantRoutes");
const profileRoutes = require("./routes/profileRoutes");
const { errorHandler } = require("./middlewares/errorHandler");

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb"}));
app.use(express.urlencoded({ extended: true }));

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/cashier", cashierRoutes);
app.use("/api/tenant", tenantRoutes);
app.use("/api/profile", profileRoutes);

app.use(express.static(path.join(__dirname, "..", "public")));
app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});
app.use(errorHandler);

module.exports = app;
