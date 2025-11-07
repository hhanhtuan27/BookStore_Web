const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const path = require('path'); // Dùng path để định vị file chính xác

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve toàn bộ file static từ thư mục public
app.use(express.static(path.join(__dirname, 'public')));

// Kết nối MySQL
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',           // đổi nếu cần
  password: '123456',     // đổi theo password MySQL của bạn
  database: 'bookstore'   // phải trùng với database vừa tạo
});

db.connect(err => {
  if(err){
    console.error('Kết nối thất bại:', err);
  } else {
    console.log('Đã kết nối MySQL thành công!');
  }
});

// ===== Auth (JWT) đơn giản =====
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-this';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'admin123';

app.post('/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USER && password === ADMIN_PASS) {
    const token = jwt.sign({ username, role: 'admin' }, JWT_SECRET, { expiresIn: '2h' });
    return res.json({ token, user: { username, role: 'admin' } });
  }
  return res.status(401).json({ message: 'Thông tin đăng nhập không hợp lệ' });
});

function requireAuth(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Thiếu token' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (e) {
    return res.status(401).json({ message: 'Token không hợp lệ hoặc đã hết hạn' });
  }
}

app.get('/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// ===== API công khai =====
app.get('/books', (req, res) => {
  db.query('SELECT * FROM books', (err, results) => {
    if(err) return res.status(500).json(err);
    res.json(results);
  });
});

app.get('/users', (req, res) => {
  db.query('SELECT id, name, email FROM users', (err, results) => {
    if(err) return res.status(500).json(err);
    res.json(results);
  });
});

app.post('/orders', (req, res) => {
  const { user_id, book_id, quantity } = req.body;
  db.query('INSERT INTO orders_simple (user_id, book_id, quantity) VALUES (?,?,?)',
    [user_id, book_id, quantity],
    (err, results) => {
      if(err) return res.status(500).json(err);
      res.json({ message: 'Đơn hàng đã được ghi nhận (simple)', id: results.insertId });
    });
});

// ===== API Admin =====
// Categories CRUD
app.get('/api/categories', requireAuth, (req, res) => {
  db.query('SELECT * FROM categories ORDER BY CategoryID DESC', (err, rows) => {
    if (err) return res.status(500).json(err);
    res.json(rows);
  });
});

app.get('/api/categories/:id', requireAuth, (req, res) => {
  db.query('SELECT * FROM categories WHERE CategoryID=?', [req.params.id], (err, rows) => {
    if (err) return res.status(500).json(err);
    if (!rows.length) return res.status(404).json({ message: 'Không tìm thấy thể loại' });
    res.json(rows[0]);
  });
});

app.post('/api/categories', requireAuth, (req, res) => {
  const { CategoryName } = req.body;
  if (!CategoryName) return res.status(400).json({ message: 'Thiếu CategoryName' });
  db.query('INSERT INTO categories (CategoryName) VALUES (?)', [CategoryName], (err, result) => {
    if (err) return res.status(500).json(err);
    res.status(201).json({ CategoryID: result.insertId, CategoryName });
  });
});

app.put('/api/categories/:id', requireAuth, (req, res) => {
  const { CategoryName } = req.body;
  db.query('UPDATE categories SET CategoryName=? WHERE CategoryID=?', [CategoryName, req.params.id], err => {
    if (err) return res.status(500).json(err);
    res.json({ CategoryID: Number(req.params.id), CategoryName });
  });
});

app.delete('/api/categories/:id', requireAuth, (req, res) => {
  db.query('DELETE FROM categories WHERE CategoryID=?', [req.params.id], err => {
    if (err) return res.status(500).json(err);
    res.json({ message: 'Đã xóa thể loại' });
  });
});

// Publishers read-only
app.get('/api/publishers', requireAuth, (req, res) => {
  db.query('SELECT * FROM publishers ORDER BY PublisherID DESC', (err, rows) => {
    if (err) return res.status(500).json(err);
    res.json(rows);
  });
});

app.get('/api/publishers/:id', requireAuth, (req, res) => {
  db.query('SELECT * FROM publishers WHERE PublisherID=?', [req.params.id], (err, rows) => {
    if (err) return res.status(500).json(err);
    if (!rows.length) return res.status(404).json({ message: 'Không tìm thấy NXB' });
    res.json(rows[0]);
  });
});

// Extend books: include new fields
function mapBookRow(row){
  return {
    id: row.BookID || row.id,
    title: row.Title || row.title,
    author: row.Author || row.author,
    price: row.Price || row.price,
    stock: row.Stock || row.stock,
    publisherId: row.PublisherID || row.PublisherId || row.publisherId,
    categoryId: row.CategoryID || row.CategoryId || row.categoryId,
    isbn: row.ISBN || row.isbn,
    description: row.Description || row.description
  };
}
app.get('/api/books', requireAuth, (req, res) => {
  const { page = 1, limit = 10, search = '' } = req.query;
  const offset = (Number(page) - 1) * Number(limit);
  const like = `%${search}%`;
  const countSql = 'SELECT COUNT(*) AS total FROM books WHERE Title LIKE ? OR Author LIKE ?';
  const dataSql = `SELECT * FROM books WHERE Title LIKE ? OR Author LIKE ? ORDER BY BookID DESC LIMIT ? OFFSET ?`;
  db.query(countSql, [like, like], (err, countRows) => {
    if (err) return res.status(500).json(err);
    const total = countRows[0]?.total || 0;
    db.query(dataSql, [like, like, Number(limit), Number(offset)], (err2, rows) => {
      if (err2) return res.status(500).json(err2);
      res.json({ items: rows.map(mapBookRow), total, page: Number(page), limit: Number(limit) });
    });
  });
});

app.get('/api/books/:id', requireAuth, (req, res) => {
  db.query('SELECT * FROM books WHERE BookID = ?', [req.params.id], (err, rows) => {
    if (err) return res.status(500).json(err);
    if (!rows || rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy sách' });
    res.json(mapBookRow(rows[0]));
  });
});

app.post('/api/books', requireAuth, (req, res) => {
  const { title, author, price, stock = 0, publisherId = null, categoryId = null, isbn = null, description = null } = req.body;
  if (!title || !author || price == null) return res.status(400).json({ message: 'Thiếu dữ liệu' });
  const sql = 'INSERT INTO books (Title, Author, Price, Stock, PublisherID, CategoryID, ISBN, Description) VALUES (?,?,?,?,?,?,?,?)';
  db.query(sql, [title, author, price, stock, publisherId, categoryId, isbn, description], (err, result) => {
    if (err) return res.status(500).json(err);
    res.status(201).json({ id: result.insertId, title, author, price, stock, publisherId, categoryId, isbn, description });
  });
});

app.put('/api/books/:id', requireAuth, (req, res) => {
  const { title, author, price, stock, publisherId, categoryId, isbn, description } = req.body;
  const sql = 'UPDATE books SET Title=?, Author=?, Price=?, Stock=?, PublisherID=?, CategoryID=?, ISBN=?, Description=? WHERE BookID=?';
  db.query(sql, [title, author, price, stock, publisherId, categoryId, isbn, description, req.params.id], err => {
    if (err) return res.status(500).json(err);
    res.json({ id: Number(req.params.id), title, author, price, stock, publisherId, categoryId, isbn, description });
  });
});

// Adjust stock only
app.put('/api/books/:id/stock', requireAuth, (req, res) => {
  const { delta } = req.body; // số thay đổi (+/-)
  if (typeof delta !== 'number') return res.status(400).json({ message: 'delta phải là number' });
  db.query('UPDATE books SET Stock = Stock + ? WHERE BookID=?', [delta, req.params.id], err => {
    if (err) return res.status(500).json(err);
    db.query('SELECT * FROM books WHERE BookID=?', [req.params.id], (err2, rows) => {
      if (err2) return res.status(500).json(err2);
      res.json(mapBookRow(rows[0]));
    });
  });
});

app.delete('/api/books/:id', requireAuth, (req, res) => {
  db.query('DELETE FROM books WHERE BookID=?', [req.params.id], err => {
    if (err) return res.status(500).json(err);
    res.json({ message: 'Đã xóa sách' });
  });
});

// Orders endpoints
app.get('/api/orders', requireAuth, (req, res) => {
  const { page = 1, limit = 10, status = '' } = req.query;
  const offset = (Number(page) - 1) * Number(limit);
  const where = status ? 'WHERE o.Status = ?' : '';
  const params = status ? [status] : [];
  const countSql = `SELECT COUNT(*) AS total FROM orders o ${where}`;
  db.query(countSql, params, (err, countRows) => {
    if (err) return res.status(500).json(err);
    const total = countRows[0]?.total || 0;
    const dataSql = `SELECT o.*, c.FullName, c.Email FROM orders o JOIN customers c ON o.CustomerID=c.CustomerID ${where} ORDER BY o.OrderID DESC LIMIT ? OFFSET ?`;
    db.query(dataSql, [...params, Number(limit), Number(offset)], (err2, rows) => {
      if (err2) return res.status(500).json(err2);
      res.json({ items: rows, total, page: Number(page), limit: Number(limit) });
    });
  });
});

app.get('/api/orders/:id', requireAuth, (req, res) => {
  const id = req.params.id;
  const orderSql = 'SELECT o.*, c.FullName, c.Email, c.Address, c.Phone FROM orders o JOIN customers c ON o.CustomerID=c.CustomerID WHERE o.OrderID=?';
  db.query(orderSql, [id], (err, rows) => {
    if (err) return res.status(500).json(err);
    if (!rows.length) return res.status(404).json({ message: 'Không tìm thấy đơn hàng' });
    const order = rows[0];
    db.query('SELECT od.*, b.Title FROM order_details od JOIN books b ON od.BookID=b.BookID WHERE od.OrderID=?', [id], (err2, items) => {
      if (err2) return res.status(500).json(err2);
      res.json({ order, items });
    });
  });
});

app.put('/api/orders/:id/status', requireAuth, (req, res) => {
  const { status } = req.body;
  if (!status) return res.status(400).json({ message: 'Thiếu status' });
  db.query('UPDATE orders SET Status=? WHERE OrderID=?', [status, req.params.id], err => {
    if (err) return res.status(500).json(err);
    res.json({ OrderID: Number(req.params.id), status });
  });
});

// Batch import adjust stock
app.post('/api/stock/import', requireAuth, (req, res) => {
  const { items = [], note = '' } = req.body; // items: [{bookId, quantity}]
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ message: 'Danh sách items trống' });
  const updates = items.map(it => new Promise((resolve, reject) => {
    db.query('UPDATE books SET Stock = Stock + ? WHERE BookID=?', [it.quantity, it.bookId], err => {
      if (err) return reject(err);
      resolve();
    });
  }));
  Promise.all(updates)
    .then(() => res.json({ message: 'Cập nhật tồn kho thành công', count: items.length, note }))
    .catch(err => res.status(500).json(err));
});

// Health check
app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// ===== Routes admin HTML =====
app.get('/admin/:page', (req, res) => {
  const page = req.params.page;
  const filePath = path.join(__dirname, 'public', 'admin', page);
  res.sendFile(filePath, err => {
    if (err) res.status(404).send('Không tìm thấy trang admin');
  });
});

// Root
app.get('/', (_req, res) => {
  res.redirect('/admin/dashboard.html');
});

// 404 fallback cho API chưa định nghĩa
app.use((req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/auth/')) {
    return res.status(404).json({ message: 'Endpoint không tồn tại' });
  }
  next();
});

// Global error handler tránh trả về stack cho client
// Dùng 4 tham số theo chuẩn Express
app.use((err, req, res, _next) => {
  console.error('Lỗi không bắt:', err);
  res.status(500).json({ message: 'Lỗi hệ thống', error: process.env.NODE_ENV === 'development' ? err.message : undefined });
});

// Chạy server
app.listen(3000, () => {
  console.log('Server đang chạy tại http://localhost:3000');
});
