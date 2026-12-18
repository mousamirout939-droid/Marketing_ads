import { ApiError } from '../utils/ApiError.js';

/** Validate req.body/query/params against a zod schema. Parsed values replace raw input. */
export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      return next(new ApiError(422, 'Please check the highlighted fields', details));
    }
    if (source === 'body') req.body = result.data;
    else if (source === 'query') req.validatedQuery = result.data;
    else req.params = { ...req.params, ...result.data };
    next();
  };
}

/** Parse a comma separated ObjectId list safely. */
export function parseIds(value) {
  if (!value) return [];
  const ids = String(value)
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  return ids.filter((id) => /^[a-f\d]{24}$/i.test(id));
}
