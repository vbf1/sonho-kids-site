import { adminApi, fileToPayload, mediaUrl } from './adminApi';

const TOKEN_KEY = 'sonho-kids-admin-token';
const OWNER = 'victor.vbf99@gmail.com';

function sessionFromToken(token) {
  return token ? { access_token: token, user: { email: OWNER } } : null;
}

class QueryBuilder {
  constructor(table) {
    this.table = table;
    this.operation = 'select';
    this.filters = [];
    this.orders = [];
    this.payload = null;
    this.singleResult = false;
  }
  select() { return this; }
  order(column, options = {}) { this.orders.push({ column, ascending: options.ascending !== false }); return this; }
  eq(column, value) { this.filters.push({ type: 'eq', column, value }); return this; }
  in(column, values) { this.filters.push({ type: 'in', column, values }); return this; }
  update(changes) { this.operation = 'update'; this.payload = changes; return this; }
  insert(values) { this.operation = 'insert'; this.payload = values; return this; }
  delete() { this.operation = 'delete'; return this; }
  upsert(values) { this.operation = 'upsert'; this.payload = values; return this; }
  maybeSingle() { this.singleResult = true; return this.execute(); }
  single() { this.singleResult = true; return this.execute(); }
  then(resolve, reject) { return this.execute().then(resolve, reject); }
  async execute() {
    const token = sessionStorage.getItem(TOKEN_KEY) || '';
    try {
      if (this.operation === 'select') {
        const result = await adminApi('get-content', {}, token);
        let rows = this.table === 'site_images'
          ? (result.images || [])
          : Object.entries(result.settings || {}).map(([key, value]) => ({ key, value }));
        for (const filter of this.filters) {
          rows = rows.filter((row) => filter.type === 'eq'
            ? String(row[filter.column]) === String(filter.value)
            : filter.values.map(String).includes(String(row[filter.column])));
        }
        for (const order of [...this.orders].reverse()) {
          rows = [...rows].sort((a, b) => {
            const cmp = String(a[order.column] ?? '').localeCompare(String(b[order.column] ?? ''), 'pt-BR', { numeric: true });
            return order.ascending ? cmp : -cmp;
          });
        }
        return { data: this.singleResult ? (rows[0] || null) : rows, error: null };
      }
      if (this.operation === 'update') {
        const idFilter = this.filters.find((item) => item.column === 'id');
        if (!idFilter) throw new Error('Registro sem identificador para atualizar.');
        await adminApi('update-image', { id: idFilter.value, changes: this.payload, ...this.payload }, token);
        return { data: null, error: null };
      }
      if (this.operation === 'insert') {
        const items = Array.isArray(this.payload) ? this.payload : [this.payload];
        const inserted = [];
        for (const item of items) {
          const result = await adminApi('register-image', { item }, token);
          inserted.push({ id: result.data?.id });
        }
        return { data: this.singleResult ? (inserted[0] || null) : inserted, error: null };
      }
      if (this.operation === 'delete') {
        const filter = this.filters.find((item) => item.column === 'id');
        const ids = filter?.type === 'in' ? filter.values : filter ? [filter.value] : [];
        await adminApi('remove-image-records', { ids }, token);
        return { data: null, error: null };
      }
      if (this.operation === 'upsert') {
        const rows = Array.isArray(this.payload) ? this.payload : [this.payload];
        const settings = Object.fromEntries(rows.map((row) => [row.key, row.value]));
        await adminApi('save-settings', { settings }, token);
        return { data: null, error: null };
      }
      throw new Error('Operação administrativa não suportada.');
    } catch (error) {
      return { data: null, error: { message: error.message || 'Falha ao acessar o conteúdo.' } };
    }
  }
}

export const supabase = {
  from(table) { return new QueryBuilder(table); },
  auth: {
    async getSession() {
      return { data: { session: sessionFromToken(sessionStorage.getItem(TOKEN_KEY)) }, error: null };
    },
    async signInWithPassword({ email, password }) {
      if (String(email).toLowerCase() !== OWNER) return { data: { session: null }, error: { message: 'Este painel é restrito ao e-mail autorizado.' } };
      try {
        const result = await adminApi('login', { password });
        sessionStorage.setItem(TOKEN_KEY, result.token);
        return { data: { session: sessionFromToken(result.token) }, error: null };
      } catch (error) {
        return { data: { session: null }, error: { message: error.message } };
      }
    },
    async signOut() {
      sessionStorage.removeItem(TOKEN_KEY);
      return { error: null };
    },
    onAuthStateChange() {
      return { data: { subscription: { unsubscribe() {} } } };
    },
  },
  storage: {
    from() {
      return {
        async upload(path, file) {
          try {
            const payload = await fileToPayload(file, { path });
            await adminApi('store-image', payload, sessionStorage.getItem(TOKEN_KEY) || '');
            return { data: { path }, error: null };
          } catch (error) {
            return { data: null, error: { message: error.message } };
          }
        },
        async remove(paths) {
          try {
            await adminApi('delete-files', { paths }, sessionStorage.getItem(TOKEN_KEY) || '');
            return { data: paths.map((name) => ({ name })), error: null };
          } catch (error) {
            return { data: null, error: { message: error.message } };
          }
        },
      };
    },
  },
};

export { mediaUrl };
