const express = require('express');
const fs = require('fs');
const crypto = require('crypto');
const app = express();
app.use(express.json());
app.use(express.static(__dirname + '/public'));

const FILE = __dirname + '/data.json';
const db = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE)) : {
  products: [
    { id: 1, name: 'Bros Kerang', origin: 'Lembah Baliem, Wamena, Kab. Jayawijaya', price: 35000, stock: 20 },
    { id: 2, name: 'Bunga Kerang', origin: 'Papua', price: 50000, stock: 15 },
    { id: 3, name: 'Lampion Kerang', origin: 'Papua', price: 120000, stock: 8 }
  ],
  orders: []
};
const save = () => fs.writeFileSync(FILE, JSON.stringify(db, null, 2));

// Akun contoh untuk tugas; jangan dipakai di server publik
const users = { pembeli: { password: 'pembeli123', role: 'buyer' }, admin: { password: 'admin123', role: 'admin' } };
const sessions = new Map();
const auth = role => (req, res, next) => {
  const user = sessions.get(req.headers.authorization);
  if (!user) return res.status(401).json({ error: 'Silakan login dulu' });
  if (role && user.role !== role) return res.status(403).json({ error: 'Akses ditolak' });
  req.user = user;
  next();
};

app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!Object.hasOwn(users, username) || users[username].password !== password)
    return res.status(401).json({ error: 'Username atau password salah' });
  const token = crypto.randomUUID();
  const user = { username, role: users[username].role };
  sessions.set(token, user);
  res.json({ token, ...user });
});

app.get('/api/products', (req, res) => res.json(db.products));

app.post('/api/checkout', auth('buyer'), (req, res) => {
  const { name, address, payment, items } = req.body || {};
  if (!name || !address || !payment || !Array.isArray(items) || !items.length)
    return res.status(400).json({ error: 'Data checkout belum lengkap' });
  const lines = [];
  const seen = new Set();
  for (const item of items) {
    const p = db.products.find(x => x.id === item?.id);
    if (!p || seen.has(p.id) || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > p.stock)
      return res.status(400).json({ error: 'Stok tidak cukup atau produk tidak valid' });
    seen.add(p.id);
    lines.push({ p, qty: item.qty });
  }
  lines.forEach(l => (l.p.stock -= l.qty));
  const order = {
    id: db.orders.length + 1, date: new Date().toISOString(), name, address, payment,
    items: lines.map(l => ({ name: l.p.name, qty: l.qty })),
    total: lines.reduce((s, l) => s + l.p.price * l.qty, 0)
  };
  db.orders.push(order);
  save();
  res.status(201).json(order);
});

const validProduct = b => b && b.name && b.origin && Number(b.price) > 0 && Number.isInteger(Number(b.stock)) && Number(b.stock) >= 0;
const clean = b => ({ name: String(b.name), origin: String(b.origin), price: Number(b.price), stock: Number(b.stock) });

app.get('/api/orders', auth('admin'), (req, res) => res.json(db.orders));
app.post('/api/products', auth('admin'), (req, res) => {
  if (!validProduct(req.body)) return res.status(400).json({ error: 'Data produk tidak valid' });
  const p = { id: Math.max(0, ...db.products.map(x => x.id)) + 1, ...clean(req.body) };
  db.products.push(p); save(); res.status(201).json(p);
});
app.delete('/api/products/:id', auth('admin'), (req, res) => {
  db.products = db.products.filter(p => p.id !== Number(req.params.id));
  save(); res.json({ ok: true });
});

app.listen(3000, () => console.log('Buka http://localhost:3000'));
