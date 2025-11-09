const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const path = require('path'); // Dùng path để định vị file chính xác

const app = express();
// CORS cho tất cả route (bao gồm preflight)
app.use(cors());
// Đảm bảo trả lời preflight OPTIONS cho các endpoint API/Auth
// Express v5 không hỗ trợ pattern '/api/*' theo cách này, dùng middleware tổng quát.
app.use((req, res, next) => {
  if (req.method === 'OPTIONS' && (req.path.startsWith('/api/') || req.path.startsWith('/auth/'))) {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    return res.sendStatus(204);
  }
  next();
});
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
// Categories CRUD (enhanced mapping to include productCount and optional fields)
app.get('/api/categories', requireAuth, (req, res) => {
  const sql = `
    SELECT c.CategoryID, c.CategoryName, c.Description, c.CreatedAt, c.Status,
           (SELECT COUNT(*) FROM books b WHERE b.CategoryID = c.CategoryID) AS ProductCount
    FROM categories c
    ORDER BY c.CategoryID DESC`;
  db.query(sql, (err, rows) => {
    if (err) return res.status(500).json(err);
    const items = rows.map(r => ({
      id: r.CategoryID,
      name: r.CategoryName,
      description: r.Description || null,
      productCount: r.ProductCount || 0,
      createdAt: r.CreatedAt || null,
      status: r.Status || 'active'
    }));
    res.json({ items, total: items.length });
  });
});

app.get('/api/categories/:id', requireAuth, (req, res) => {
  const id = req.params.id;
  const sql = `
    SELECT c.CategoryID, c.CategoryName, c.Description, c.CreatedAt, c.Status,
           (SELECT COUNT(*) FROM books b WHERE b.CategoryID = c.CategoryID) AS ProductCount
    FROM categories c WHERE c.CategoryID=?`;
  db.query(sql, [id], (err, rows) => {
    if (err) return res.status(500).json(err);
    if (!rows.length) return res.status(404).json({ message: 'Không tìm thấy thể loại' });
    const r = rows[0];
    return res.json({
      id: r.CategoryID,
      name: r.CategoryName,
      description: r.Description || null,
      productCount: r.ProductCount || 0,
      createdAt: r.CreatedAt || null,
      status: r.Status || 'active'
    });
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
    description: row.Description || row.description,
    createdAt: row.CreatedAt || row.createdAt,
    status: row.Status || row.status || 'active',
    categoryName: row.CategoryName || row.categoryName || null
  };
}
app.get('/api/books', requireAuth, (req, res) => {
  const { page = 1, limit = 10, search = '', categoryId = '' } = req.query;
  const offset = (Number(page) - 1) * Number(limit);
  const like = `%${search}%`;
  const whereParts = [];
  const paramsCount = [];
  if (search) {
    whereParts.push('(b.Title LIKE ? OR b.Author LIKE ? OR b.ISBN LIKE ?)');
    paramsCount.push(like, like, like);
  }
  if (categoryId) {
    whereParts.push('b.CategoryID = ?');
    paramsCount.push(Number(categoryId));
  }
  const whereClause = whereParts.length ? 'WHERE ' + whereParts.join(' AND ') : '';
  const countSql = `SELECT COUNT(*) AS total FROM books b ${whereClause}`;
  db.query(countSql, paramsCount, (err, countRows) => {
    if (err) return res.status(500).json(err);
    const total = countRows[0]?.total || 0;
    const dataSql = `SELECT b.*, c.CategoryName FROM books b LEFT JOIN categories c ON b.CategoryID=c.CategoryID ${whereClause} ORDER BY b.BookID DESC LIMIT ? OFFSET ?`;
    db.query(dataSql, [...paramsCount, Number(limit), Number(offset)], (err2, rows) => {
      if (err2) return res.status(500).json(err2);
      res.json({ items: rows.map(mapBookRow), total, page: Number(page), limit: Number(limit) });
    });
  });
});

app.get('/api/books/:id', requireAuth, (req, res) => {
  db.query('SELECT b.*, c.CategoryName FROM books b LEFT JOIN categories c ON b.CategoryID=c.CategoryID WHERE b.BookID = ?', [req.params.id], (err, rows) => {
    if (err) return res.status(500).json(err);
    if (!rows || rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy sách' });
    res.json(mapBookRow(rows[0]));
  });
});

app.post('/api/books', requireAuth, (req, res) => {
  const { title, author, price, stock = 0, publisherId = null, categoryId = null, isbn = null, description = null, status = 'active' } = req.body;
  if (!title || !author || price == null) return res.status(400).json({ message: 'Thiếu dữ liệu' });
  const normStatus = ['active','inactive'].includes((status||'').toLowerCase()) ? status.toLowerCase() : 'active';
  const sql = 'INSERT INTO books (Title, Author, Price, Stock, PublisherID, CategoryID, ISBN, Description, Status) VALUES (?,?,?,?,?,?,?,?,?)';
  db.query(sql, [title, author, price, stock, publisherId, categoryId, isbn, description, normStatus], (err, result) => {
    if (err) return res.status(500).json(err);
    db.query('SELECT b.*, c.CategoryName FROM books b LEFT JOIN categories c ON b.CategoryID=c.CategoryID WHERE b.BookID=?', [result.insertId], (err2, rows) => {
      if (err2) return res.status(500).json(err2);
      res.status(201).json(mapBookRow(rows[0]));
    });
  });
});

app.put('/api/books/:id', requireAuth, (req, res) => {
  const { title, author, price, stock, publisherId, categoryId, isbn, description, status } = req.body;
  const normStatus = status && ['active','inactive'].includes(status.toLowerCase()) ? status.toLowerCase() : undefined;
  const fields = ['Title=?','Author=?','Price=?','Stock=?','PublisherID=?','CategoryID=?','ISBN=?','Description=?'];
  const params = [title, author, price, stock, publisherId, categoryId, isbn, description];
  if (normStatus) { fields.push('Status=?'); params.push(normStatus); }
  const sql = `UPDATE books SET ${fields.join(', ')} WHERE BookID=?`;
  params.push(req.params.id);
  db.query(sql, params, err => {
    if (err) return res.status(500).json(err);
    db.query('SELECT b.*, c.CategoryName FROM books b LEFT JOIN categories c ON b.CategoryID=c.CategoryID WHERE b.BookID=?', [req.params.id], (err2, rows) => {
      if (err2) return res.status(500).json(err2);
      res.json(mapBookRow(rows[0]));
    });
  });
});

// Adjust stock only
app.put('/api/books/:id/stock', requireAuth, (req, res) => {
  const { delta } = req.body; // số thay đổi (+/-)
  if (typeof delta !== 'number') return res.status(400).json({ message: 'delta phải là number' });
  db.query('UPDATE books SET Stock = Stock + ? WHERE BookID=?', [delta, req.params.id], err => {
    if (err) return res.status(500).json(err);
    db.query('SELECT b.*, c.CategoryName FROM books b LEFT JOIN categories c ON b.CategoryID=c.CategoryID WHERE b.BookID=?', [req.params.id], (err2, rows) => {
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

// Update customer status
app.put('/api/customers/:id/status', requireAuth, (req, res) => {
  const { status } = req.body;
  const id = req.params.id;
  const norm = (status || '').toLowerCase();
  if (!['active', 'inactive'].includes(norm)) {
    return res.status(400).json({ message: 'Trạng thái không hợp lệ (active|inactive)' });
  }
  db.query('UPDATE customers SET Status=? WHERE CustomerID=?', [norm, id], err => {
    if (err) return res.status(500).json({ message: 'Lỗi cập nhật trạng thái', error: err });
    res.json({ id: Number(id), status: norm });
  });
});

// Delete customer (hard delete: remove related orders and details first)
app.delete('/api/customers/:id', requireAuth, (req, res) => {
  const id = req.params.id;
  // Kiểm tra tồn tại trước để trả 404 rõ ràng thay vì chạy chuỗi DELETE vô ích
  db.query('SELECT CustomerID FROM customers WHERE CustomerID=?', [id], (checkErr, rows) => {
    if (checkErr) return res.status(500).json({ message: 'Lỗi kiểm tra khách hàng', error: checkErr });
    if (!rows.length) return res.status(404).json({ message: 'Không tìm thấy khách hàng' });

    const deleteOrderDetailsSql = `
      DELETE od FROM order_details od
      INNER JOIN orders o ON od.OrderID = o.OrderID
      WHERE o.CustomerID = ?`;
    const deleteOrdersSql = 'DELETE FROM orders WHERE CustomerID = ?';
    const deleteLegacyOrdersSql = 'DELETE FROM orders_simple WHERE user_id = ?'; // bảng legacy có FK tới customers
    const deleteCustomerSql = 'DELETE FROM customers WHERE CustomerID = ?';

    // 1) Xóa chi tiết đơn hàng -> 2) Xóa đơn hàng -> 3) Xóa các bản ghi legacy -> 4) Xóa khách hàng
    db.query(deleteOrderDetailsSql, [id], (err1) => {
      if (err1) return res.status(500).json({ message: 'Lỗi xóa chi tiết đơn hàng', error: err1 });
      db.query(deleteOrdersSql, [id], (err2) => {
        if (err2) return res.status(500).json({ message: 'Lỗi xóa đơn hàng', error: err2 });
        db.query(deleteLegacyOrdersSql, [id], (errLegacy) => {
          if (errLegacy) return res.status(500).json({ message: 'Lỗi xóa đơn hàng (legacy)', error: errLegacy });
          db.query(deleteCustomerSql, [id], (err3, result) => {
            if (err3) return res.status(500).json({ message: 'Lỗi xóa khách hàng', error: err3 });
            if (result && result.affectedRows === 0) {
              return res.status(404).json({ message: 'Không tìm thấy khách hàng' });
            }
            res.json({ message: 'Đã xóa khách hàng', id: Number(id) });
          });
        });
      });
    });
  });
});

// Customers list (for admin user-management)
app.get('/api/customers', requireAuth, (req, res) => {
  const { page = 1, limit = 10, search = '' } = req.query;
  const offset = (Number(page) - 1) * Number(limit);
  const raw = String(search || '').trim();
  const like = `%${raw}%`;
  const hasSearch = raw !== '';

  // Xây điều kiện where linh hoạt: tên/email/phone và cả ID (partial + exact nếu nhập số)
  let where = '';
  let params = [];
  if (hasSearch) {
    const isNumeric = /^\d+$/.test(raw);
    where = 'WHERE (c.FullName LIKE ? OR c.Email LIKE ? OR c.Phone LIKE ? OR CAST(c.CustomerID AS CHAR) LIKE ?' + (isNumeric ? ' OR c.CustomerID = ?' : '') + ')';
    params = [like, like, like, like];
    if (isNumeric) params.push(Number(raw));
  }

  const countSql = `SELECT COUNT(*) AS total FROM customers c ${where}`;
  db.query(countSql, params, (err, countRows) => {
    if (err) return res.status(500).json({ message: 'Lỗi truy vấn tổng khách hàng', error: err });
    const total = countRows[0]?.total || 0;

    const dataSql = `
      SELECT c.CustomerID, c.FullName, c.Email, c.Phone,
             COALESCE(c.CreatedAt, MIN(o.OrderDate)) AS RegistrationDate,
             COALESCE(SUM(o.TotalAmount), 0) AS TotalSpent,
             c.Status
      FROM customers c
      LEFT JOIN orders o ON o.CustomerID = c.CustomerID
      ${where}
  GROUP BY c.CustomerID, c.FullName, c.Email, c.Phone, c.CreatedAt, c.Status
  ORDER BY c.CustomerID ASC
      LIMIT ? OFFSET ?`;
    db.query(dataSql, [...params, Number(limit), Number(offset)], (err2, rows) => {
      if (err2) return res.status(500).json({ message: 'Lỗi truy vấn danh sách khách hàng', error: err2 });
  const VIP_THRESHOLD = Number(process.env.VIP_THRESHOLD || 500000); // VIP nếu tổng chi tiêu > 500,000đ
      let items = rows.map(r => ({
        id: r.CustomerID,
        fullName: r.FullName,
        email: r.Email,
        phone: r.Phone,
        registrationDate: r.RegistrationDate,
        totalSpent: Number(r.TotalSpent || 0),
        rank: (Number(r.TotalSpent || 0) >= VIP_THRESHOLD) ? 'vip' : 'normal',
        status: r.Status || 'active'
      }));
      // Demo logic: bảo đảm có 3-4 khách VIP thấy rõ nếu hiện tại ít hơn 3.
      const currentVipCount = items.filter(i => i.rank === 'vip').length;
      if (currentVipCount < 3 && items.length) {
        // Sắp xếp theo tổng chi tiêu giảm dần và nâng hạng top N (3 hoặc 4 nếu đủ)
        const sorted = [...items].sort((a,b) => b.totalSpent - a.totalSpent);
        const target = Math.min(4, Math.max(3, sorted.length));
        let promoted = 0;
        for (const c of sorted) {
          if (c.rank !== 'vip') {
            c.rank = 'vip';
            promoted++;
          }
          if (promoted + currentVipCount >= target) break;
        }
        // Áp lại thay đổi vào items gốc
        const mapById = Object.fromEntries(sorted.map(x => [x.id, x.rank]));
        items = items.map(it => ({ ...it, rank: mapById[it.id] }));
      }
      res.json({ items, total, page: Number(page), limit: Number(limit) });
    });
  });
});

// Get single customer detail
app.get('/api/customers/:id', requireAuth, (req, res) => {
  const id = req.params.id;
  const sql = `SELECT CustomerID, FullName, Email, Phone, Address, CreatedAt, Status
               FROM customers WHERE CustomerID=?`;
  db.query(sql, [id], (err, rows) => {
    if (err) return res.status(500).json({ message: 'Lỗi truy vấn khách hàng', error: err });
    if (!rows.length) return res.status(404).json({ message: 'Không tìm thấy khách hàng' });
    const r = rows[0];
    res.json({
      id: r.CustomerID,
      fullName: r.FullName,
      email: r.Email,
      phone: r.Phone,
      address: r.Address,
      registrationDate: r.CreatedAt,
      status: r.Status || 'active'
    });
  });
});

// Create new customer (simple version) – mật khẩu mặc định chưa mã hoá (cần bổ sung bcrypt nếu dùng thật)
app.post('/api/customers', requireAuth, (req, res) => {
  const { fullName, email, phone, address, password = '123456', status = 'active' } = req.body || {};
  if (!fullName || !email || !phone) {
    return res.status(400).json({ message: 'Thiếu fullName, email hoặc phone' });
  }
  // Kiểm tra trùng email
  db.query('SELECT CustomerID FROM customers WHERE Email=?', [email], (checkErr, existing) => {
    if (checkErr) return res.status(500).json({ message: 'Lỗi kiểm tra email', error: checkErr });
    if (existing && existing.length) return res.status(409).json({ message: 'Email đã tồn tại' });
    const normStatus = ['active','inactive'].includes(String(status).toLowerCase()) ? String(status).toLowerCase() : 'active';
    // Chèn khách hàng mới (giả lập cột Password nếu schema có; nếu không có sẽ bỏ qua)
    const insertSql = 'INSERT INTO customers (FullName, Email, Phone, Address, Status) VALUES (?,?,?,?,?)';
    db.query(insertSql, [fullName, email, phone, address || null, normStatus], (insErr, result) => {
      if (insErr) return res.status(500).json({ message: 'Lỗi thêm khách hàng', error: insErr });
      const newId = result.insertId;
      db.query('SELECT CustomerID, FullName, Email, Phone, Address, CreatedAt, Status FROM customers WHERE CustomerID=?', [newId], (selErr, rows) => {
        if (selErr) return res.status(500).json({ message: 'Lỗi lấy khách hàng mới', error: selErr });
        const r = rows[0];
        res.status(201).json({
          id: r.CustomerID,
          fullName: r.FullName,
          email: r.Email,
          phone: r.Phone,
          address: r.Address,
          registrationDate: r.CreatedAt,
          status: r.Status || 'active'
        });
      });
    });
  });
});

// Update a customer (full info)
app.put('/api/customers/:id', requireAuth, (req, res) => {
  const id = req.params.id;
  const { fullName, email, phone, address, status } = req.body || {};
  // Basic validation
  if (!fullName || !email) {
    return res.status(400).json({ message: 'Thiếu fullName hoặc email' });
  }
  // Fetch existing to ensure it exists (and to preserve CreatedAt)
  db.query('SELECT * FROM customers WHERE CustomerID=?', [id], (selErr, rows) => {
    if (selErr) return res.status(500).json({ message: 'Lỗi truy vấn khách hàng', error: selErr });
    if (!rows.length) return res.status(404).json({ message: 'Không tìm thấy khách hàng' });
    const current = rows[0];
    const newStatus = (status || current.Status || 'active').toLowerCase();
    const allowedStatuses = ['active', 'inactive'];
    const finalStatus = allowedStatuses.includes(newStatus) ? newStatus : 'active';
    const updateSql = `UPDATE customers SET FullName=?, Email=?, Phone=?, Address=?, Status=? WHERE CustomerID=?`;
    db.query(updateSql, [fullName, email, phone || null, address || null, finalStatus, id], (updErr) => {
      if (updErr) return res.status(500).json({ message: 'Lỗi cập nhật khách hàng', error: updErr });
      res.json({
        id: Number(id),
        fullName,
        email,
        phone: phone || null,
        address: address || null,
        status: finalStatus,
        registrationDate: current.CreatedAt
      });
    });
  });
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
