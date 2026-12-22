-- 001: Create Post par scheduling, AI history, Manager role requests,
--      aur notification ki nayi qismein.
-- Sirf cheezein JORTI hai, koi data nahi mitati.
-- Khud mat chalao: `npm run migrate` isay ek hi dafa chalata hai.

-- Manager signup jo Admin ki manzoori ka intezar kar raha hai
ALTER TABLE users
  ADD COLUMN account_status ENUM('active','pending') NOT NULL DEFAULT 'active' AFTER is_active;

-- Creator ka chuna hua publish waqt (UTC)
ALTER TABLE posts
  ADD COLUMN scheduled_for DATETIME NULL AFTER status;

-- Notification ki nayi qismein (cancel aur retry ke liye sahi type, role requests)
ALTER TABLE notifications
  MODIFY COLUMN type ENUM('submitted','approved','rejected','published','failed',
                          'cancelled','retried',
                          'role_request','role_approved','role_rejected') NOT NULL;

-- Kai platform ek saath likhne ke liye jagah (pehle 20 thi)
ALTER TABLE ai_history
  MODIFY COLUMN platform VARCHAR(100) NULL;

CREATE TABLE IF NOT EXISTS role_requests (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id        INT UNSIGNED NOT NULL,
  requested_role ENUM('manager') NOT NULL DEFAULT 'manager',
  source         ENUM('signup','upgrade') NOT NULL,
  status         ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  note           VARCHAR(255) NULL,
  reviewed_by    INT UNSIGNED NULL,
  reviewed_at    DATETIME NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_role_req_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_role_req_reviewer
    FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_role_req_status (status),
  INDEX idx_role_req_user (user_id)
) ENGINE=InnoDB;
