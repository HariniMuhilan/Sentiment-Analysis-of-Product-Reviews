export class ApiError extends Error {
  constructor(message, { status = 0, code = 'request_failed', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function queryString(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

async function request(path, params, signal) {
  let response;
  try {
    response = await fetch(`${path}${queryString(params)}`, {
      signal,
      headers: { Accept: 'application/json' },
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError('The server could not be reached. Check that it is running and try again.');
  }
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    const apiError = body?.error;
    throw new ApiError(
      apiError?.message || 'The request could not be completed. Please try again.',
      {
        status: response.status,
        code: apiError?.code || 'request_failed',
        details: apiError?.details || null,
      },
    );
  }
  return body;
}

export const api = {
  getMeta(signal) {
    return request('/api/meta', {}, signal);
  },
  getSearch(params, signal) {
    return request('/api/search', params, signal);
  },
  getSuggestions(params, signal) {
    return request('/api/suggest', params, signal);
  },
  getAnalysis(publicId, params, signal) {
    return request(`/api/products/${encodeURIComponent(publicId)}`, params, signal);
  },
  getReviews(publicId, params, signal) {
    return request(`/api/products/${encodeURIComponent(publicId)}/reviews`, params, signal);
  },
};
