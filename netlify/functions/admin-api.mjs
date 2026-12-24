import crypto from 'node:crypto';

const REPO = process.env.GITHUB_REPOSITORY || 'vbf1/sonho-kids-site';
const BRANCH = process.env.GITHUB_BRANCH || 'migration/static-site-content';
const CONTENT_PATH = 'public/site-content.json';
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const json = (statusCode, body, extra = {}) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  body: JSON.stringify(body),
});

function sign(value) {
  return crypto.createHmac('sha256', process.env.SESSION_SECRET).update(value).digest('base64url');
}
function issueToken() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 8 * 60 * 60 * 1000, sub: 'site-admin' })).toString('base64url');
  return payload + '.' + sign(payload);
}
function validToken(event) {
  const auth = event.headers.authorization || event.headers.Authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return false;
  const expected = sign(payload);
  const a = Buffer.from(signature), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.sub === 'site-admin' && data.exp > Date.now();
  } catch { return false; }
}
function githubHeaders() {
  if (!process.env.GITHUB_TOKEN) throw new Error('Falta configurar GITHUB_TOKEN no Netlify.');
  return {
    Authorization: 'Bearer ' + process.env.GITHUB_TOKEN,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
}
async function githubGet(path) {
  const url = 'https://api.github.com/repos/' + REPO + '/contents/' + path.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(BRANCH);
  const response = await fetch(url, { headers: githubHeaders() });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('GitHub: ' + response.status + ' ' + await response.text());
  const data = await response.json();
  return { sha: data.sha, content: Buffer.from(data.content.replace(/\\n/g, ''), 'base64') };
}
async function githubPut(path, bytes, message, sha) {
  const url = 'https://api.github.com/repos/' + REPO + '/contents/' + path.split('/').map(encodeURIComponent).join('/');
  const response = await fetch(url, {
    method: 'PUT',
    headers: githubHeaders(),
    body: JSON.stringify({
      message,
      content: Buffer.from(bytes).toString('base64'),
      branch: BRANCH,
      ...(sha ? { sha } : {}),
    }),
  });
  if (!response.ok) throw new Error('Não foi possível salvar no GitHub: ' + response.status + ' ' + await response.text());
}
async function githubDelete(path, message) {
  const file = await githubGet(path);
  if (!file) return;
  const url = 'https://api.github.com/repos/' + REPO + '/contents/' + path.split('/').map(encodeURIComponent).join('/');
  const response = await fetch(url, {
    method: 'DELETE',
    headers: githubHeaders(),
    body: JSON.stringify({ message, sha: file.sha, branch: BRANCH }),
  });
  if (!response.ok && response.status !== 404) throw new Error('Não foi possível remover arquivo do GitHub: ' + response.status + ' ' + await response.text());
}
async function readContent() {
  const file = await githubGet(CONTENT_PATH);
  if (!file) throw new Error('Arquivo de conteúdo estático não encontrado no repositório.');
  return JSON.parse(file.content.toString('utf8'));
}
async function writeContent(data, message) {
  const current = await githubGet(CONTENT_PATH);
  await githubPut(CONTENT_PATH, Buffer.from(JSON.stringify(data, null, 2) + '\n'), message, current?.sha);
}
function clientContent(data) {
  const settings = { ...(data.settings || {}) };
  if (Array.isArray(settings.catalog_items)) settings.catalog_items = JSON.stringify(settings.catalog_items);
  return { settings, images: data.images || [] };
}
function cleanName(value) {
  return String(value || 'foto').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 50) || 'foto';
}
function decodeImage(body) {
  const raw = String(body.imageBase64 || '').replace(/^data:[^;]+;base64,/, '');
  const bytes = Buffer.from(raw, 'base64');
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) throw new Error('Cada imagem deve ter até 4 MB após a otimização.');
  return bytes;
}
async function uploadImage(body, data, mode) {
  const bytes = decodeImage(body);
  const mime = String(body.mimeType || 'image/webp');
  if (!mime.startsWith('image/')) throw new Error('Arquivo de imagem inválido.');
  const category = cleanName(body.category || 'eventos');
  const ext = (String(body.extension || (mime === 'image/png' ? 'png' : mime === 'image/jpeg' ? 'jpg' : 'webp')).toLowerCase().match(/^[a-z0-9]{1,8}$/) || ['webp'])[0];
  const path = category + '/' + Date.now() + '-' + crypto.randomBytes(3).toString('hex') + '.' + ext;
  await githubPut('public/site-media/' + path, bytes, 'assets: add ' + path);
  const images = data.images || [];
  if (mode === 'replace') {
    const item = images.find((entry) => String(entry.id) === String(body.id));
    if (!item) throw new Error('A foto que você deseja substituir não foi encontrada.');
    const oldPath = item.path;
    item.path = path;
    await writeContent(data, 'content: replace image ' + item.title);
    await githubDelete('public/site-media/' + oldPath, 'assets: remove replaced image ' + oldPath);
    return { path, images };
  }
  const item = {
    id: 'img_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex'),
    category,
    title: String(body.title || 'Foto').slice(0, 120),
    path,
    sort_order: Number(body.sort_order || 0),
  };
  images.push(item);
  data.images = images;
  await writeContent(data, 'content: add image ' + item.title);
  return { path, item, images };
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }, body: '' };
  try {
    const body = event.body ? JSON.parse(event.body) : {};
    const action = body.action || event.queryStringParameters?.action || '';
    if (event.httpMethod === 'GET' && action === 'public-content') {
      return json(200, clientContent(await readContent()), { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' });
    }
    if (action === 'login') {
      if (!process.env.SESSION_SECRET) return json(503, { error: 'Painel ainda não configurado: falta SESSION_SECRET no Netlify.' });
      const expected = process.env.ADMIN_PASSWORD;
      if (!expected) return json(503, { error: 'Painel ainda não configurado: falta ADMIN_PASSWORD no Netlify.' });
      const supplied = String(body.password || '');
      const a = Buffer.from(supplied), b = Buffer.from(expected);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return json(401, { error: 'Senha incorreta.' });
      return json(200, { token: issueToken() });
    }
    if (!validToken(event)) return json(401, { error: 'Sessão expirada. Entre novamente.' });
    if (action === 'get-content') return json(200, clientContent(await readContent()));
    const data = await readContent();

    if (action === 'save-settings') {
      const incoming = body.settings || {};
      data.settings = { ...(data.settings || {}), ...incoming };
      if (typeof data.settings.catalog_items === 'string') {
        try { data.settings.catalog_items = JSON.parse(data.settings.catalog_items); } catch { throw new Error('Lista de produtos inválida.'); }
      }
      await writeContent(data, 'content: update site settings');
      return json(200, { ok: true });
    }
    if (action === 'store-image') {
      const path = String(body.path || '');
      if (!path || path.startsWith('/') || path.includes('..') || !/^[a-zA-Z0-9_/-]+\.[a-zA-Z0-9]{2,8}$/.test(path)) throw new Error('Caminho de imagem inválido.');
      const bytes = decodeImage(body);
      await githubPut('public/site-media/' + path, bytes, 'assets: upload ' + path);
      return json(200, { data: { path } });
    }
    if (action === 'register-image') {
      const item = body.item || {};
      if (!item.path || !item.category) throw new Error('Dados da imagem incompletos.');
      if (String(item.path).startsWith('/') || String(item.path).includes('..') || !/^[a-zA-Z0-9_/-]+\\.[a-zA-Z0-9]{2,8}$/.test(String(item.path))) {
        throw new Error('Caminho de imagem inválido.');
      }
      item.category = cleanName(item.category);
      if (item.category === 'hero') {
        const existingHero = data.images.find((entry) => entry.category === 'hero');
        if (existingHero) {
          const oldPath = existingHero.path;
          existingHero.path = item.path;
          existingHero.title = String(item.title || 'Imagem principal').slice(0, 120);
          existingHero.sort_order = Number(item.sort_order ?? -1);
          await writeContent(data, 'content: replace hero image');
          if (oldPath && oldPath !== item.path) {
            try { await githubDelete('public/site-media/' + oldPath, 'assets: remove previous hero image'); }
            catch (error) { console.warn('Não foi possível remover a imagem principal anterior:', error); }
          }
          return json(200, { data: { id: existingHero.id }, error: null });
        }
      }
      if (!data.images.some((entry) => entry.path === item.path)) {
        item.id = item.id || 'img_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');
        data.images.push(item);
        await writeContent(data, 'content: register image ' + (item.title || 'photo'));
      }
      return json(200, { data: { id: item.id }, error: null });
    }
    if (action === 'remove-image-records') {
      const ids = new Set((body.ids || []).map(String));
      data.images = (data.images || []).filter((entry) => !ids.has(String(entry.id)));
      await writeContent(data, 'content: remove image records');
      return json(200, { data: null, error: null });
    }
    if (action === 'delete-files') {
      for (const path of (body.paths || [])) {
        if (String(path).includes('..') || String(path).startsWith('/')) throw new Error('Caminho de arquivo inválido.');
        await githubDelete('public/site-media/' + path, 'assets: delete ' + path);
      }
      return json(200, { data: null, error: null });
    }
    if (action === 'upload-image') {
      const result = await uploadImage(body, data, 'add');
      return json(200, { ok: true, ...result });
    }
    if (action === 'replace-image') {
      const result = await uploadImage(body, data, 'replace');
      return json(200, { ok: true, ...result });
    }
    if (action === 'delete-image') {
      const index = data.images.findIndex((item) => String(item.id) === String(body.id));
      if (index < 0) throw new Error('Imagem não encontrada.');
      const [item] = data.images.splice(index, 1);
      await writeContent(data, 'content: delete image ' + item.title);
      await githubDelete('public/site-media/' + item.path, 'assets: delete image ' + item.path);
      return json(200, { ok: true });
    }
    if (action === 'upload-logo') {
      const bytes = decodeImage(body);
      const mime = String(body.mimeType || 'image/png');
      if (!mime.startsWith('image/')) throw new Error('Logo inválida.');
      const ext = (String(body.extension || 'png').toLowerCase().match(/^[a-z0-9]{1,8}$/) || ['png'])[0];
      const path = 'branding/logo-' + Date.now() + '.' + ext;
      await githubPut('public/site-media/' + path, bytes, 'assets: update brand logo');
      const old = data.settings.logo_path;
      data.settings.logo_path = path;
      await writeContent(data, 'content: update brand logo');
      if (old) await githubDelete('public/site-media/' + old, 'assets: remove previous logo');
      return json(200, { ok: true, path });
    }
    if (action === 'upload-hero') {
      const result = await uploadImage({ ...body, category: 'hero', title: 'Imagem principal', sort_order: -1 }, data, 'add');
      return json(200, { ok: true, ...result });
    }
    if (action === 'update-image') {
      const item = data.images.find((entry) => String(entry.id) === String(body.id));
      if (!item) throw new Error('Imagem não encontrada.');
      if (body.title !== undefined) item.title = String(body.title).slice(0, 120);
      if (body.path !== undefined) {
        const path = String(body.path);
        if (path.startsWith('/') || path.includes('..') || !/^[a-zA-Z0-9_/-]+\\.[a-zA-Z0-9]{2,8}$/.test(path)) throw new Error('Caminho de imagem inválido.');
        item.path = path;
      }
      if (body.category !== undefined) item.category = cleanName(body.category);
      if (body.sort_order !== undefined) item.sort_order = Number(body.sort_order) || 0;
      await writeContent(data, 'content: update image details');
      return json(200, { ok: true, images: data.images });
    }
    return json(400, { error: 'Ação não reconhecida.' });
  } catch (error) {
    return json(500, { error: error.message || 'Erro interno ao salvar o conteúdo.' });
  }
};
