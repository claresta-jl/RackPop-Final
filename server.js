require("dotenv").config();

const app = require("./src/app");
const { closePool } = require("./src/config/db");

const port = Number(process.env.PORT || 3000);
const server = app.listen(port, () => {
  console.log(`RackPop listening on http://localhost:${port}`);
});

async function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
