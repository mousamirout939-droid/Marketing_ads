export class ConnectorError extends Error {
  constructor(message, code = 'CONNECTOR_ERROR') {
    super(message);
    this.name = 'ConnectorError';
    this.code = code;
    this.isOperational = true;
  }
}

/**
 * Small fetch wrapper for ad-platform APIs. Network failures and timeouts are
 * converted into ConnectorError with a message that is safe to show in the UI.
 */
export async function requestJson(url, { method = 'GET', headers = {}, body, timeoutMs = 8000, provider = 'Provider' } = {}) {
  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new ConnectorError(`${provider} did not respond within ${Math.round(timeoutMs / 1000)} seconds. Check the network and try again.`, 'TIMEOUT');
    }
    throw new ConnectorError(`Could not reach ${provider}: ${error?.cause?.code || error?.message || 'network error'}.`, 'NETWORK_ERROR');
  }

  const text = await response.text();
  let payload = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text.slice(0, 300) };
  }
  if (!response.ok) {
    const message =
      payload?.error?.message ||
      payload?.error_description ||
      payload?.error?.error_user_msg ||
      (typeof payload?.error === 'string' ? payload.error : '') ||
      `HTTP ${response.status}`;
    throw new ConnectorError(`${provider} rejected the request: ${String(message).slice(0, 280)}`, 'PROVIDER_ERROR');
  }
  return payload;
}

export function normalizeDateKey(value) {
  const text = String(value || '');
  // Google Ads returns YYYY-MM-DD; Meta returns YYYY-MM-DD too. Guard against ISO timestamps.
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

export function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}
