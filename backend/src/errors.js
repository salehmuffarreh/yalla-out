// One consistent error format for the whole API:
//   { "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }

class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;   // HTTP status code, e.g. 400, 401, 404
    this.code = code;       // short machine-readable code for the frontend
    this.details = details; // optional list of specific problems
  }
}

// Turns a Supabase/PostgREST error into an HttpError.
function fromSupabase(error) {
  // 23514 = a CHECK constraint failed, 23505 = duplicate, 22P02 = bad input syntax
  if (error.code === '23514' || error.code === '22P02') {
    return new HttpError(400, 'VALIDATION_ERROR', error.message);
  }
  return new HttpError(500, 'DATABASE_ERROR', error.message);
}

// Express "error handler" middleware: any error thrown in a route ends up here.
// (Express knows it's an error handler because it has 4 arguments.)
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // express.json() throws this when the body is not valid JSON.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' },
    });
  }

  if (err instanceof HttpError) {
    const body = { code: err.code, message: err.message };
    if (err.details) body.details = err.details;
    return res.status(err.status).json({ error: body });
  }

  console.error(err); // unexpected bug: log it so we can fix it
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
}

module.exports = { HttpError, fromSupabase, errorHandler };
