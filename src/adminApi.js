const API_URL = '/.netlify/functions/admin-api';

export const mediaUrl = (path) => path ? '/site-media/' + String(path).split('/').map(encodeURIComponent).join('/') : '';

export async function adminApi(action, payload = {}, token = '') {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a operação.');
  return data;
}

export async function fileToPayload(file, extra = {}) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return {
    ...extra,
    imageBase64: btoa(binary),
    mimeType: file.type || 'image/webp',
    extension: (file.name.split('.').pop() || 'webp').toLowerCase(),
  };
}
