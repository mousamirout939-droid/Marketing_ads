export function getPagination(query, defaults = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(defaults.max || 100, Math.max(1, parseInt(query.limit, 10) || defaults.limit || 12));
  return { page, limit, skip: (page - 1) * limit };
}

export function pagedResult(items, total, { page, limit }) {
  return {
    items,
    pagination: {
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
      hasNext: page * limit < total,
      hasPrev: page > 1,
    },
  };
}
