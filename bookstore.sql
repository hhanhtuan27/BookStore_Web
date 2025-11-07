-- 1. Tạo database
CREATE DATABASE IF NOT EXISTS bookstore;

-- 2. Chọn database
CREATE DATABASE IF NOT EXISTS bookstore;
USE bookstore;

-- Tắt kiểm tra khóa ngoại để tránh lỗi thứ tự phụ thuộc
SET @OLD_FOREIGN_KEY_CHECKS = @@FOREIGN_KEY_CHECKS;
SET FOREIGN_KEY_CHECKS = 0;

-- Xóa các view/tables cũ nếu tồn tại (đúng thứ tự phụ thuộc hoặc bất kỳ)
DROP VIEW IF EXISTS users;          -- nếu trước đây là VIEW
DROP TABLE IF EXISTS users;         -- nếu trước đây là TABLE
DROP TABLE IF EXISTS order_details;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS orders_simple; -- bảng legacy cho server cũ
DROP TABLE IF EXISTS book_categories; -- bảng junction legacy có thể tồn tại
DROP TABLE IF EXISTS books;
DROP TABLE IF EXISTS publishers;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS staff_users;   -- quản trị/nhân viên

-- Bật lại kiểm tra khóa ngoại
SET FOREIGN_KEY_CHECKS = @OLD_FOREIGN_KEY_CHECKS;

-- 1) Publishers (Nhà xuất bản)
CREATE TABLE publishers (
    PublisherID INT AUTO_INCREMENT PRIMARY KEY,
    Name VARCHAR(100) NOT NULL,
    Address VARCHAR(255),
    Phone VARCHAR(20),
    Email VARCHAR(100)
);

-- 2) Categories (Thể loại)
CREATE TABLE categories (
    CategoryID INT AUTO_INCREMENT PRIMARY KEY,
    CategoryName VARCHAR(100) NOT NULL
);

-- 3) Books (Sách)
CREATE TABLE books (
    BookID INT AUTO_INCREMENT PRIMARY KEY,
    Title VARCHAR(200) NOT NULL,
    Author VARCHAR(120) NOT NULL,
    PublisherID INT,
    CategoryID INT,
    Price DECIMAL(10,2) NOT NULL,
    Stock INT DEFAULT 0,
    Description TEXT,
    ISBN VARCHAR(20),
    CONSTRAINT fk_books_publisher FOREIGN KEY (PublisherID) REFERENCES publishers(PublisherID),
    CONSTRAINT fk_books_category FOREIGN KEY (CategoryID) REFERENCES categories(CategoryID)
);

-- 4) Customers (Khách hàng)
CREATE TABLE customers (
    CustomerID INT AUTO_INCREMENT PRIMARY KEY,
    FullName VARCHAR(120) NOT NULL,
    Email VARCHAR(120) NOT NULL,
    Phone VARCHAR(20),
    Address VARCHAR(255)
);

-- 5) Orders (Đơn hàng)
CREATE TABLE orders (
    OrderID INT AUTO_INCREMENT PRIMARY KEY,
    CustomerID INT NOT NULL,
    OrderDate DATETIME NOT NULL,
    TotalAmount DECIMAL(10,2) NOT NULL,
    Status VARCHAR(50) NOT NULL,
    CONSTRAINT fk_orders_customer FOREIGN KEY (CustomerID) REFERENCES customers(CustomerID)
);

-- 6) OrderDetails (Chi tiết đơn hàng)
CREATE TABLE order_details (
    OrderDetailID INT AUTO_INCREMENT PRIMARY KEY,
    OrderID INT NOT NULL,
    BookID INT NOT NULL,
    Quantity INT NOT NULL,
    Price DECIMAL(10,2) NOT NULL, -- giá tại thời điểm mua
    CONSTRAINT fk_od_order FOREIGN KEY (OrderID) REFERENCES orders(OrderID),
    CONSTRAINT fk_od_book FOREIGN KEY (BookID) REFERENCES books(BookID)
);

-- 7) Staff / Users (Quản lý, Nhân viên)
CREATE TABLE staff_users (
    UserID INT AUTO_INCREMENT PRIMARY KEY,
    Username VARCHAR(60) NOT NULL UNIQUE,
    Password VARCHAR(255) NOT NULL, -- nên lưu hash bcrypt
    Role VARCHAR(20) NOT NULL -- Admin, Staff
);

-- Tạo lớp tương thích cho server cũ
-- View users: ánh xạ customers -> (id, name, email)
CREATE VIEW users AS
SELECT CustomerID AS id, FullName AS name, Email AS email FROM customers;

-- Bảng orders_simple tương thích endpoint POST /orders hiện tại
CREATE TABLE orders_simple (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT,
    book_id INT,
    quantity INT,
    FOREIGN KEY (user_id) REFERENCES customers(CustomerID),
    FOREIGN KEY (book_id) REFERENCES books(BookID)
);

-- DỮ LIỆU MẪU

-- Publishers
INSERT INTO publishers (Name, Address, Phone, Email) VALUES
('NXB Trẻ', '161B Lý Chính Thắng, Q3, HCM', '028-39316289', 'contact@nxbtre.vn'),
('NXB Kim Đồng', '55 Quang Trung, Hoàn Kiếm, HN', '024-38252839', 'info@kimdong.vn'),
('NXB Giáo Dục', '81 Trần Hưng Đạo, Hoàn Kiếm, HN', '024-39421529', 'info@nxbgd.vn'),
('NXB Lao Động', '175 Giảng Võ, Đống Đa, HN', '024-38514239', 'contact@laodong.vn'),
('NXB Văn Học', '18 Nguyễn Trường Tộ, Ba Đình, HN', '024-37335673', 'vanhoc@nxb.vn');

-- Categories
INSERT INTO categories (CategoryName) VALUES
('Văn học'),
('Khoa học'),
('Tiểu thuyết'),
('Kinh tế'),
('Kỹ năng'),
('Thiếu nhi');

-- 20 Books
INSERT INTO books (Title, Author, PublisherID, CategoryID, Price, Stock, Description, ISBN) VALUES
('Dế Mèn Phiêu Lưu Ký', 'Tô Hoài', 2, 6, 50000, 120, 'Tác phẩm kinh điển thiếu nhi Việt Nam.', '9786042081234'),
('Tuổi Trẻ Đáng Giá Bao Nhiêu', 'Rosie Nguyễn', 1, 5, 85000, 80, 'Sách kỹ năng sống cho người trẻ.', '9786046831230'),
('Sapiens: Lược Sử Loài Người', 'Yuval Noah Harari', 5, 2, 220000, 50, 'Hành trình lịch sử loài người.', '9780062316097'),
('Totto-chan Bên Cửa Sổ', 'Tetsuko Kuroyanagi', 2, 6, 90000, 100, 'Câu chuyện tuổi thơ và giáo dục.', '9786042112357'),
('Nhà Giả Kim', 'Paulo Coelho', 5, 3, 95000, 90, 'Tiểu thuyết truyền cảm hứng.', '9788535914849'),
('Đắc Nhân Tâm', 'Dale Carnegie', 1, 5, 120000, 70, 'Bí quyết giao tiếp và thành công.', '9780671027032'),
('Harry Potter và Hòn Đá Phù Thủy', 'J.K. Rowling', 2, 3, 150000, 60, 'Phần 1 Harry Potter.', '9780747532699'),
('Chạng Vạng', 'Stephenie Meyer', 5, 3, 110000, 40, 'Tiểu thuyết lãng mạn giả tưởng.', '9780316160179'),
('Trí Tuệ Xúc Cảm', 'Daniel Goleman', 1, 5, 130000, 45, 'Sức mạnh EQ trong cuộc sống.', '9780553383713'),
('Tư Duy Nhanh Và Chậm', 'Daniel Kahneman', 4, 4, 180000, 55, 'Hai hệ thống tư duy con người.', '9780374533557'),
('Lược Sử Thời Gian', 'Stephen Hawking', 3, 2, 140000, 65, 'Khoa học vũ trụ dành cho đại chúng.', '9780553380163'),
('Bố Già', 'Mario Puzo', 5, 3, 125000, 75, 'Tiểu thuyết mafia kinh điển.', '9780451205766'),
('Không Gia Đình', 'Hector Malot', 2, 6, 105000, 85, 'Hành trình cậu bé Remi.', '9786042114566'),
('1984', 'George Orwell', 5, 3, 100000, 90, 'Xã hội toàn trị giả tưởng.', '9780451524935'),
('Những Tù Nhân Của Địa Lý', 'Tim Marshall', 4, 4, 135000, 50, 'Địa chính trị thế giới.', '9781501121470'),
('Khuyến Học', 'Fukuzawa Yukichi', 3, 5, 95000, 60, 'Tinh thần khai sáng và tự cường.', '9786049695655'),
('Sherlock Holmes Tuyển Tập', 'Arthur Conan Doyle', 5, 3, 160000, 40, 'Trinh thám kinh điển.', '9780241952870'),
('Hoàng Tử Bé', 'Antoine de Saint-Exupéry', 2, 6, 80000, 100, 'Câu chuyện đầy triết lý.', '9780156012195'),
('Dune', 'Frank Herbert', 5, 2, 200000, 35, 'Khoa học viễn tưởng sử thi.', '9780441172719'),
('Thiên Tài Bên Trái, Kẻ Điên Bên Phải', 'Tống Duyệt', 1, 5, 115000, 45, 'Góc nhìn về tâm lý học.', '9786047741231');

-- Customers
INSERT INTO customers (FullName, Email, Phone, Address) VALUES
('Nguyễn Văn An', 'an.nguyen@example.com', '0901234567', 'Hà Nội'),
('Trần Thị Bình', 'binh.tran@example.com', '0912345678', 'TP. Hồ Chí Minh'),
('Lê Văn Cường', 'cuong.le@example.com', '0923456789', 'Đà Nẵng'),
('Phạm Thị Dung', 'dung.pham@example.com', '0934567890', 'Cần Thơ'),
('Hoàng Văn Em', 'em.hoang@example.com', '0945678901', 'Hải Phòng'),
('Vũ Thị Hoa', 'hoa.vu@example.com', '0956789012', 'Quảng Ninh');

-- Orders (3 đơn)
INSERT INTO orders (CustomerID, OrderDate, TotalAmount, Status) VALUES
(1, NOW() - INTERVAL 10 DAY, 285000.00, 'Hoàn thành'),
(2, NOW() - INTERVAL 5 DAY, 230000.00, 'Đang giao'),
(3, NOW() - INTERVAL 2 DAY, 150000.00, 'Chưa xử lý');

-- Order Details (khớp tổng tiền)
-- Đơn 1: 2 cuốn
INSERT INTO order_details (OrderID, BookID, Quantity, Price) VALUES
(1, 1, 1, 50000.00),   -- Dế Mèn
(1, 5, 1, 95000.00),   -- Nhà Giả Kim
(1, 11, 1, 140000.00); -- Lược Sử Thời Gian

-- Đơn 2
INSERT INTO order_details (OrderID, BookID, Quantity, Price) VALUES
(2, 3, 1, 150000.00),  -- Sapiens (giá khuyến mãi)
(2, 18, 1, 80000.00);  -- Hoàng Tử Bé

-- Đơn 3
INSERT INTO order_details (OrderID, BookID, Quantity, Price) VALUES
(3, 4, 1, 90000.00),  -- Totto-chan
(3, 2, 1, 60000.00);  -- Tuổi Trẻ Đáng Giá Bao Nhiêu (giả sử giảm còn 60k)

-- Staff Users (mật khẩu hash ví dụ bcrypt, không dùng thật)
INSERT INTO staff_users (Username, Password, Role) VALUES
('admin', '$2b$10$abcdefghijklmnopqrstuv/abcd1234567890abcd1234567890abcd12', 'Admin'),
('staff01', '$2b$10$zyxwvutsrqponmlkjihgf/abcd1234567890abcd1234567890abcd12', 'Staff');

-- Bảng legacy orders_simple cho endpoint POST /orders hiện tại
INSERT INTO orders_simple (user_id, book_id, quantity) VALUES
(1, 1, 2),
(2, 3, 1),
(3, 5, 1);
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (book_id) REFERENCES books(id)
);

-- Dữ liệu mẫu cho orders
INSERT INTO orders (user_id, book_id, quantity) VALUES
(1, 1, 2),
(2, 2, 1);

-- 6. Bảng categories (tùy chọn, phân loại sách)
CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL
);

INSERT INTO categories (name) VALUES
('Fantasy'),
('Adventure'),
('Science Fiction');

-- 7. Bảng book_categories (nhiều sách nhiều loại)
CREATE TABLE IF NOT EXISTS book_categories (
    book_id INT NOT NULL,
    category_id INT NOT NULL,
    PRIMARY KEY(book_id, category_id),
    FOREIGN KEY (book_id) REFERENCES books(id),
    FOREIGN KEY (category_id) REFERENCES categories(id)
);

-- Ví dụ gán category
INSERT INTO book_categories (book_id, category_id) VALUES
(1, 1), (2, 1), (2,2), (3,1), (3,2);
