class AppError extends Error {
  constructor(message, statusCode = 400, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

function notFoundHandler(req, res) {
  res.status(404).json({
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  // Handle PostgreSQL / Supabase error codes gracefully
  if (err && err.code === '23505') {
    return res.status(409).json({
      message: 'A record with this unique value already exists.',
    });
  }

  if (err && err.code === '23514') {
    return res.status(400).json({
      message: 'Room capacity or data check constraint violated.',
    });
  }

  if (err && err.code === '28P01') {
    return res.status(503).json({
      message:
        'Supabase PostgreSQL authentication failed. Please verify DATABASE_URL in server/.env.',
    });
  }

  if (err && (err.code === '42P01' || err.code === '3D000')) {
    return res.status(503).json({
      message: 'Supabase database tables are not initialized yet. Please run npm run init-db.',
    });
  }

  if (err && (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND')) {
    const missingUrl = !(process.env.DATABASE_URL || '').trim();
    return res.status(503).json({
      message: missingUrl
        ? 'DATABASE_URL is empty in server/.env. Paste your Supabase Session Pooler PostgreSQL URL into server/.env, run npm run init-db, and restart npm run dev.'
        : 'Cannot connect to Supabase PostgreSQL. Please verify DATABASE_URL in server/.env.',
    });
  }

  console.error('Unhandled server error:', err);
  return res.status(500).json({
    message: 'Internal server error. Please try again later.',
  });
}

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler,
};
