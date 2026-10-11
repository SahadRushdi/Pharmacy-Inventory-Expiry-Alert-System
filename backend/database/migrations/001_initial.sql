CREATE TABLE users (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, email VARCHAR(254) NOT NULL UNIQUE,
 password_hash VARCHAR(255) NOT NULL, role ENUM('PHARMACIST','STOCK_MANAGER','BILLING_CASHIER') NOT NULL,
 active BOOLEAN NOT NULL DEFAULT TRUE, created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE sessions (
 id CHAR(36) CHARACTER SET ascii PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL,
 csrf_token CHAR(64) CHARACTER SET ascii NOT NULL, expires_at DATETIME(3) NOT NULL,
 last_activity_at DATETIME(3) NOT NULL, revoked_at DATETIME(3) NULL,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE RESTRICT, INDEX(expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE medicines (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, code VARCHAR(40) NOT NULL UNIQUE, name VARCHAR(150) NOT NULL,
 generic_name VARCHAR(150) NOT NULL DEFAULT '', category VARCHAR(80) NOT NULL, dosage_form VARCHAR(80) NOT NULL,
 strength VARCHAR(80) NOT NULL, stock_unit VARCHAR(40) NOT NULL, selling_price DECIMAL(10,2) NOT NULL,
 reorder_level INT NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE, seed_key VARCHAR(80) NULL UNIQUE,
 created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)), updated_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
 CHECK(selling_price>0), CHECK(reorder_level>=0), INDEX(name), INDEX(generic_name), INDEX(category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE batches (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, medicine_id BIGINT UNSIGNED NOT NULL, batch_number VARCHAR(80) NOT NULL,
 received_date DATE NOT NULL, expiry_date DATE NOT NULL, received_quantity INT NOT NULL, remaining_quantity INT NOT NULL,
 received_by BIGINT UNSIGNED NOT NULL, created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
 UNIQUE(medicine_id,batch_number), INDEX(medicine_id,expiry_date,received_date,id),
 FOREIGN KEY(medicine_id) REFERENCES medicines(id) ON DELETE RESTRICT,
 FOREIGN KEY(received_by) REFERENCES users(id) ON DELETE RESTRICT,
 CHECK(received_quantity>0), CHECK(remaining_quantity>=0 AND remaining_quantity<=received_quantity), CHECK(received_date<expiry_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE sales (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, receipt_reference VARCHAR(45) NOT NULL UNIQUE,
 cashier_id BIGINT UNSIGNED NOT NULL, medicine_id BIGINT UNSIGNED NOT NULL, quantity INT NOT NULL,
 unit_price DECIMAL(10,2) NOT NULL, amount DECIMAL(20,2) NOT NULL,
 medicine_code VARCHAR(40) NOT NULL, medicine_name VARCHAR(150) NOT NULL, stock_unit VARCHAR(40) NOT NULL,
 business_date DATE NOT NULL, created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
 idempotency_key VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, request_hash CHAR(64) CHARACTER SET ascii NOT NULL,
 UNIQUE(cashier_id,idempotency_key), INDEX(created_at,id), FOREIGN KEY(cashier_id) REFERENCES users(id) ON DELETE RESTRICT,
 FOREIGN KEY(medicine_id) REFERENCES medicines(id) ON DELETE RESTRICT, CHECK(quantity>0), CHECK(unit_price>0), CHECK(amount>0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE sale_allocations (
 sale_id BIGINT UNSIGNED NOT NULL, batch_id BIGINT UNSIGNED NOT NULL, quantity INT NOT NULL,
 PRIMARY KEY(sale_id,batch_id), FOREIGN KEY(sale_id) REFERENCES sales(id) ON DELETE RESTRICT,
 FOREIGN KEY(batch_id) REFERENCES batches(id) ON DELETE RESTRICT, CHECK(quantity>0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE stock_movements (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, batch_id BIGINT UNSIGNED NOT NULL, sale_id BIGINT UNSIGNED NULL,
 kind ENUM('RECEIPT','SALE') NOT NULL, quantity INT NOT NULL, before_balance INT NOT NULL, after_balance INT NOT NULL,
 user_id BIGINT UNSIGNED NOT NULL, created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
 FOREIGN KEY(batch_id) REFERENCES batches(id) ON DELETE RESTRICT, FOREIGN KEY(sale_id) REFERENCES sales(id) ON DELETE RESTRICT,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE RESTRICT, INDEX(batch_id,id),
 CHECK(before_balance>=0 AND after_balance>=0), CHECK(after_balance=before_balance+quantity),
 CHECK((kind='RECEIPT' AND quantity>0 AND sale_id IS NULL) OR (kind='SALE' AND quantity<0 AND sale_id IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
