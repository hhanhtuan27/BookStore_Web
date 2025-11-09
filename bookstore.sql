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
    CategoryName VARCHAR(100) NOT NULL,
    Description TEXT NULL,
    CreatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    Status VARCHAR(20) DEFAULT 'active'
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
    CreatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    Status VARCHAR(20) DEFAULT 'active',
    CONSTRAINT fk_books_publisher FOREIGN KEY (PublisherID) REFERENCES publishers(PublisherID),
    CONSTRAINT fk_books_category FOREIGN KEY (CategoryID) REFERENCES categories(CategoryID)
);

-- 4) Customers (Khách hàng)
CREATE TABLE customers (
    CustomerID INT AUTO_INCREMENT PRIMARY KEY,
    FullName VARCHAR(120) NOT NULL,
    Email VARCHAR(120) NOT NULL,
    Phone VARCHAR(20),
    Address VARCHAR(255),
    CreatedAt DATETIME DEFAULT CURRENT_TIMESTAMP, -- Ngày đăng ký
    Status VARCHAR(20) DEFAULT 'active'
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
INSERT INTO categories (CategoryName, Description, Status, CreatedAt) VALUES
('Văn học', 'Sách thuộc thể loại văn học trong và ngoài nước', 'active', NOW() - INTERVAL 60 DAY),
('Khoa học', 'Sách kiến thức khoa học phổ thông và chuyên sâu', 'active', NOW() - INTERVAL 55 DAY),
('Tiểu thuyết', 'Các tác phẩm tiểu thuyết nhiều chủ đề', 'active', NOW() - INTERVAL 50 DAY),
('Kinh tế', 'Sách kinh doanh, tài chính, quản trị', 'active', NOW() - INTERVAL 45 DAY),
('Kỹ năng', 'Phát triển bản thân và kỹ năng mềm', 'active', NOW() - INTERVAL 40 DAY),
('Thiếu nhi', 'Sách dành cho trẻ em', 'active', NOW() - INTERVAL 35 DAY);

-- Thêm 10 dòng dữ liệu mở rộng cho categories (id tự tăng)
INSERT INTO categories (CategoryName, Description, Status, CreatedAt) VALUES
('Tâm lý', 'Sách về tâm lý học ứng dụng và lý thuyết', 'active', NOW() - INTERVAL 30 DAY),
('Lịch sử', 'Sách lịch sử Việt Nam và thế giới', 'active', NOW() - INTERVAL 27 DAY),
('Công nghệ', 'Sách về CNTT, lập trình, chuyển đổi số', 'active', NOW() - INTERVAL 24 DAY),
('Y học', 'Sách kiến thức y khoa phổ thông', 'inactive', NOW() - INTERVAL 21 DAY),
('Triết học', 'Tư tưởng triết học Đông Tây', 'active', NOW() - INTERVAL 18 DAY),
('Nghệ thuật', 'Sách hội họa, âm nhạc, điện ảnh', 'active', NOW() - INTERVAL 15 DAY),
('Ngoại ngữ', 'Sách học và luyện ngoại ngữ', 'active', NOW() - INTERVAL 12 DAY),
('Thể thao', 'Sách về rèn luyện, dinh dưỡng thể thao', 'inactive', NOW() - INTERVAL 9 DAY),
('Pháp luật', 'Sách luật và kiến thức pháp lý cơ bản', 'active', NOW() - INTERVAL 6 DAY),
('Du lịch', 'Cẩm nang, trải nghiệm và hướng dẫn du lịch', 'active', NOW() - INTERVAL 3 DAY);

-- 20 Books
INSERT INTO books (Title, Author, PublisherID, CategoryID, Price, Stock, Description, ISBN, CreatedAt, Status) VALUES
('Dế Mèn Phiêu Lưu Ký', 'Tô Hoài', 2, 6, 50000, 120, 'Tác phẩm kinh điển thiếu nhi Việt Nam.', '9786042081234', NOW() - INTERVAL 60 DAY, 'active'),
('Tuổi Trẻ Đáng Giá Bao Nhiêu', 'Rosie Nguyễn', 1, 5, 85000, 80, 'Sách kỹ năng sống cho người trẻ.', '9786046831230', NOW() - INTERVAL 58 DAY, 'active'),
('Sapiens: Lược Sử Loài Người', 'Yuval Noah Harari', 5, 2, 220000, 50, 'Hành trình lịch sử loài người.', '9780062316097', NOW() - INTERVAL 56 DAY, 'active'),
('Totto-chan Bên Cửa Sổ', 'Tetsuko Kuroyanagi', 2, 6, 90000, 100, 'Câu chuyện tuổi thơ và giáo dục.', '9786042112357', NOW() - INTERVAL 54 DAY, 'active'),
('Nhà Giả Kim', 'Paulo Coelho', 5, 3, 95000, 90, 'Tiểu thuyết truyền cảm hứng.', '9788535914849', NOW() - INTERVAL 52 DAY, 'inactive'),
('Đắc Nhân Tâm', 'Dale Carnegie', 1, 5, 120000, 70, 'Bí quyết giao tiếp và thành công.', '9780671027032', NOW() - INTERVAL 50 DAY, 'active'),
('Harry Potter và Hòn Đá Phù Thủy', 'J.K. Rowling', 2, 3, 150000, 60, 'Phần 1 Harry Potter.', '9780747532699', NOW() - INTERVAL 48 DAY, 'active'),
('Chạng Vạng', 'Stephenie Meyer', 5, 3, 110000, 40, 'Tiểu thuyết lãng mạn giả tưởng.', '9780316160179', NOW() - INTERVAL 46 DAY, 'inactive'),
('Trí Tuệ Xúc Cảm', 'Daniel Goleman', 1, 5, 130000, 45, 'Sức mạnh EQ trong cuộc sống.', '9780553383713', NOW() - INTERVAL 44 DAY, 'active'),
('Tư Duy Nhanh Và Chậm', 'Daniel Kahneman', 4, 4, 180000, 55, 'Hai hệ thống tư duy con người.', '9780374533557', NOW() - INTERVAL 42 DAY, 'active'),
('Lược Sử Thời Gian', 'Stephen Hawking', 3, 2, 140000, 65, 'Khoa học vũ trụ dành cho đại chúng.', '9780553380163', NOW() - INTERVAL 40 DAY, 'active'),
('Bố Già', 'Mario Puzo', 5, 3, 125000, 75, 'Tiểu thuyết mafia kinh điển.', '9780451205766', NOW() - INTERVAL 38 DAY, 'inactive'),
('Không Gia Đình', 'Hector Malot', 2, 6, 105000, 85, 'Hành trình cậu bé Remi.', '9786042114566', NOW() - INTERVAL 36 DAY, 'active'),
('1984', 'George Orwell', 5, 3, 100000, 90, 'Xã hội toàn trị giả tưởng.', '9780451524935', NOW() - INTERVAL 34 DAY, 'active'),
('Những Tù Nhân Của Địa Lý', 'Tim Marshall', 4, 4, 135000, 50, 'Địa chính trị thế giới.', '9781501121470', NOW() - INTERVAL 32 DAY, 'active'),
('Khuyến Học', 'Fukuzawa Yukichi', 3, 5, 95000, 60, 'Tinh thần khai sáng và tự cường.', '9786049695655', NOW() - INTERVAL 30 DAY, 'inactive'),
('Sherlock Holmes Tuyển Tập', 'Arthur Conan Doyle', 5, 3, 160000, 40, 'Trinh thám kinh điển.', '9780241952870', NOW() - INTERVAL 28 DAY, 'active'),
('Hoàng Tử Bé', 'Antoine de Saint-Exupéry', 2, 6, 80000, 100, 'Câu chuyện đầy triết lý.', '9780156012195', NOW() - INTERVAL 26 DAY, 'active'),
('Dune', 'Frank Herbert', 5, 2, 200000, 35, 'Khoa học viễn tưởng sử thi.', '9780441172719', NOW() - INTERVAL 24 DAY, 'active'),
('Thiên Tài Bên Trái, Kẻ Điên Bên Phải', 'Tống Duyệt', 1, 5, 115000, 45, 'Góc nhìn về tâm lý học.', '9786047741231', NOW() - INTERVAL 22 DAY, 'active');

-- Bổ sung sách để tạo số lượng sản phẩm khác nhau cho từng loại
INSERT INTO books (Title, Author, PublisherID, CategoryID, Price, Stock, Description, ISBN) VALUES
('Tuyển Tập Văn Học Việt', 'Nhiều Tác Giả', 1, 1, 70000, 20, 'Tuyển tập tác phẩm văn học Việt Nam.', 'C1-001'),
('Văn Học Thế Giới Hay', 'Nhiều Tác Giả', 2, 1, 90000, 15, 'Tuyển tập văn học thế giới.', 'C1-002'),
('Tâm Lý Ứng Dụng', 'Nhiều Tác Giả', 3, 7, 100000, 12, 'Những ứng dụng thực tế của tâm lý học.', 'C7-001'),
('Lịch Sử Việt Nam', 'Nhiều Tác Giả', 4, 8, 95000, 18, 'Các giai đoạn lịch sử Việt Nam.', 'C8-001'),
('Lịch Sử Thế Giới', 'Nhiều Tác Giả', 5, 8, 120000, 10, 'Khái quát lịch sử thế giới.', 'C8-002'),
('Lập Trình JavaScript Cơ Bản', 'Nhiều Tác Giả', 1, 9, 135000, 30, 'Học JS từ cơ bản đến nâng cao.', 'C9-001'),
('Docker Thực Chiến', 'Nhiều Tác Giả', 2, 9, 150000, 22, 'Thực hành Docker qua ví dụ.', 'C9-002'),
('Kubernetes 101', 'Nhiều Tác Giả', 3, 9, 170000, 16, 'Nhập môn Kubernetes.', 'C9-003'),
('Sổ Tay Sức Khỏe', 'Bác Sĩ A', 4, 10, 80000, 25, 'Tư vấn sức khỏe phổ thông.', 'C10-001'),
('Triết Học Hy Lạp', 'Nhiều Tác Giả', 5, 11, 110000, 14, 'Trường phái triết học Hy Lạp.', 'C11-001'),
('Triết Học Phương Đông', 'Nhiều Tác Giả', 1, 11, 105000, 12, 'Tư tưởng phương Đông.', 'C11-002'),
('Lịch Sử Nghệ Thuật', 'Nhiều Tác Giả', 2, 12, 99000, 11, 'Tổng quan lịch sử nghệ thuật.', 'C12-001'),
('English A1', 'Nhiều Tác Giả', 3, 13, 60000, 40, 'Tiếng Anh trình độ A1.', 'C13-001'),
('Tiếng Nhật Sơ Cấp', 'Nhiều Tác Giả', 4, 13, 85000, 28, 'Nhập môn tiếng Nhật.', 'C13-002'),
('Tiếng Hàn Sơ Cấp', 'Nhiều Tác Giả', 5, 13, 85000, 26, 'Nhập môn tiếng Hàn.', 'C13-003'),
('Dinh Dưỡng Cho VĐV', 'Chuyên Gia Dinh Dưỡng', 1, 14, 125000, 13, 'Dinh dưỡng dành cho vận động viên.', 'C14-001'),
('Luật Dân Sự Căn Bản', 'Nhiều Tác Giả', 2, 15, 140000, 9, 'Kiến thức nền tảng luật dân sự.', 'C15-001'),
('Luật Hình Sự Căn Bản', 'Nhiều Tác Giả', 3, 15, 145000, 9, 'Kiến thức nền tảng luật hình sự.', 'C15-002'),
('Cẩm Nang Du Lịch', 'Nhiều Tác Giả', 4, 16, 95000, 20, 'Mẹo và hướng dẫn du lịch.', 'C16-001');

-- Customers
INSERT INTO customers (FullName, Email, Phone, Address, CreatedAt, Status) VALUES
('Nguyễn Văn An', 'an.nguyen@example.com', '0901234567', 'Hà Nội', NOW() - INTERVAL 15 DAY, 'active'),
('Trần Thị Bình', 'binh.tran@example.com', '0912345678', 'TP. Hồ Chí Minh', NOW() - INTERVAL 12 DAY, 'active'),
('Lê Văn Cường', 'cuong.le@example.com', '0923456789', 'Đà Nẵng', NOW() - INTERVAL 10 DAY, 'active'),
('Phạm Thị Dung', 'dung.pham@example.com', '0934567890', 'Cần Thơ', NOW() - INTERVAL 8 DAY, 'active'),
('Hoàng Văn Em', 'em.hoang@example.com', '0945678901', 'Hải Phòng', NOW() - INTERVAL 5 DAY, 'active'),
('Vũ Thị Hoa', 'hoa.vu@example.com', '0956789012', 'Quảng Ninh', NOW() - INTERVAL 3 DAY, 'active'),
('Phan Quang Huy', 'huy.phan@example.com', '0961112233', 'Bình Dương', NOW() - INTERVAL 20 DAY, 'active'),
('Đặng Minh Khoa', 'khoa.dang@example.com', '0972223344', 'Nam Định', NOW() - INTERVAL 18 DAY, 'inactive'),
('Trương Mỹ Linh', 'linh.truong@example.com', '0983334455', 'Huế', NOW() - INTERVAL 16 DAY, 'active'),
('Bùi Nhật Tân', 'tan.bui@example.com', '0994445566', 'Nha Trang', NOW() - INTERVAL 14 DAY, 'active');

-- Thêm 10 khách hàng bổ sung
INSERT INTO customers (FullName, Email, Phone, Address, CreatedAt, Status) VALUES
('Đoàn Thị Uyên', 'uyen.doan@example.com', '0907778899', 'Hà Nam', NOW() - INTERVAL 13 DAY, 'active'),
('Ngô Quốc Việt', 'viet.ngo@example.com', '0918889900', 'Thái Bình', NOW() - INTERVAL 11 DAY, 'active'),
('Mai Thị Yến', 'yen.mai@example.com', '0929990011', 'Lạng Sơn', NOW() - INTERVAL 9 DAY, 'inactive'),
('Đỗ Hoàng Giang', 'giang.do@example.com', '0930001122', 'Hòa Bình', NOW() - INTERVAL 7 DAY, 'active'),
('Trần Hải Nam', 'nam.tran@example.com', '0941112233', 'Vĩnh Phúc', NOW() - INTERVAL 6 DAY, 'active'),
('Lý Thị Hạnh', 'hanh.ly@example.com', '0952223344', 'Gia Lai', NOW() - INTERVAL 4 DAY, 'active'),
('Phạm Quốc Toàn', 'toan.pham@example.com', '0963334455', 'Kon Tum', NOW() - INTERVAL 2 DAY, 'inactive'),
('Vương Thu Trang', 'trang.vuong@example.com', '0974445566', 'Bắc Ninh', NOW() - INTERVAL 1 DAY, 'active'),
('Hồ Minh Tiến', 'tien.ho@example.com', '0985556677', 'Cà Mau', NOW() - INTERVAL 1 DAY, 'active'),
('Tạ Thị Hồng', 'hong.ta@example.com', '0996667788', 'Phú Thọ', NOW(), 'active');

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
