import type { ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const statusCode = err.status || err.statusCode || 500;
  
  if (req.log) {
    req.log.error({ err }, "Unhandled error encountered");
  } else {
    console.error("Unhandled error:", err);
  }

  res.status(statusCode).json({
    error: err.message || "Internal server error",
    ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
  });
};
