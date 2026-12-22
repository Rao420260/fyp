-- =====================================================
-- KHATRA: SIRF DEVELOPMENT KE LIYE
-- Ye poora postflow database MITA deti hai (sab users, posts, sab kuch).
-- Asli data wale database par kabhi mat chalana.
--
-- Istemal (backend folder se):
--   mysql -u root -p < database/reset-dev.sql
--   mysql -u root -p < database/schema.sql
--   npm run seed
-- =====================================================

DROP DATABASE IF EXISTS postflow;
