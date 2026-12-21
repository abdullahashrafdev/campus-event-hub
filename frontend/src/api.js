import { useEffect, useState } from 'react';

export async function api(path, { method = 'GET', body, signal } = {}) {
  const response = await fetch('/api' + path, {
    method,
    signal,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = Array.isArray(data?.detail)
      ? data.detail.map(({ loc, msg }) => {
        const field = String(loc.at(-1));
        return field === 'body' ? msg.replace(/^Value error, /, '') : `${field.replaceAll('_', ' ')}: ${msg}`;
      }).join(' ')
      : data?.detail;
    throw new Error(message || 'Could not reach Campus Event Hub. Please try again.');
  }
  return data;
}

export function useResource(path, revision = 0) {
  const [result, setResult] = useState({ path: null, pending: true, data: null, error: '' });

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setResult(previous => ({
      path, pending: true, data: previous.path === path ? previous.data : null, error: '',
    }));
    async function load() {
      try {
        const data = await api(path, { signal: controller.signal });
        if (!controller.signal.aborted) setResult({ path, pending: false, data, error: '' });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult(previous => ({ ...previous, pending: false, error: error.message }));
        }
      }
    }
    load();
    return () => controller.abort();
  }, [path, revision]);

  if (!path) return { pending: false, data: null, error: '' };
  return result.path === path ? result : { pending: true, data: null, error: '' };
}
