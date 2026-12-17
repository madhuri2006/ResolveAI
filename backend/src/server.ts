import app from "./app";
import { env } from "./config/env";

const server = app.listen(env.PORT, () => {
  console.log(`
  ==================================
       RESOLVEAI BACKEND STARTED
  ==================================

  Environment: ${env.NODE_ENV}
  Port:        ${env.PORT}
  URL:         http://localhost:${env.PORT}

  Health:      http://localhost:${env.PORT}/api/health

  ==================================
  `);
});

server.on("error", (error: NodeJS.ErrnoException) => {
  console.error("HTTP server startup error:", error);

  if (error.code === "EADDRINUSE") {
    console.error(`Port ${env.PORT} is already in use.`);
  }

  process.exit(1);
});

let isShuttingDown = false;

const shutdown = (signal: string, exitCode = 0) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`${signal} received. Shutting down gracefully...`);

  const forceShutdown = setTimeout(() => {
    console.error("Graceful shutdown timed out. Forcing exit.");
    process.exit(1);
  }, 10000);

  forceShutdown.unref();

  server.close((error) => {
    clearTimeout(forceShutdown);

    if (error) {
      console.error("Error while closing HTTP server:", error);
      process.exit(1);
      return;
    }

    console.log("HTTP server closed.");
    process.exit(exitCode);
  });

  // Close idle keep-alive connections when supported by the Node version.
  if (typeof server.closeIdleConnections === "function") {
    server.closeIdleConnections();
  }
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
  shutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (error) => {
  console.error("Uncaught exception:", error);
  shutdown("uncaughtException", 1);
});