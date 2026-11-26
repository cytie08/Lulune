const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');
const adminController = require('../controllers/adminController');

// สมาชิกที่ล็อกอินกดรายงานนิยายเข้ามาให้แอดมินตรวจ
router.post('/report', authMiddleware, async (req, res) => {
  try {
    const { game_id, reason, details } = req.body;
    if (!game_id || !reason) {
      return res.status(400).json({ success: false, message: 'กรุณาระบุเหตุผลการรายงาน' });
    }
    await pool.query(
      'INSERT INTO game_reports (game_id, reporter_id, reason, details) VALUES (?, ?, ?, ?)',
      [Number(game_id), req.user.userId, String(reason).trim(), String(details || '').trim()]
    );
    return res.status(201).json({ success: true, message: 'ส่งรายงานไปยังผู้ดูแลระบบเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Submit report error:', error);
    return res.status(500).json({ success: false, message: 'ไม่สามารถส่งรายงานได้' });
  }
});

// ผู้แต่งดึงรายการแจ้งเตือนจากแอดมิน (เมื่อนิยายถูกซ่อนหรือลบ)
router.get('/my-notifications', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM moderation_notifications WHERE user_id = ? AND is_read = FALSE ORDER BY created_at DESC',
      [req.user.userId]
    );
    return res.json({ success: true, notifications: rows });
  } catch (error) {
    return res.json({ success: true, notifications: [] });
  }
});

// ผู้แต่งกดรับทราบแจ้งเตือน
router.patch('/my-notifications/:id/read', authMiddleware, async (req, res) => {
  try {
    await pool.query(
      'UPDATE moderation_notifications SET is_read = TRUE WHERE notification_id = ? AND user_id = ?',
      [Number(req.params.id), req.user.userId]
    );
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false });
  }
});

// เส้นทางด้านล่างนี้สำหรับ Admin เท่านั้น
router.use(authMiddleware, adminMiddleware);

router.get('/dashboard', adminController.getDashboardData);
router.patch('/reports/:id', adminController.resolveReport);
router.patch('/users/:id/role', adminController.updateUserRole);
router.patch('/games/:id/status', adminController.updateGameStatus);
router.delete('/games/:id', adminController.deleteGameByAdmin);
router.post('/categories', adminController.createCategory);
router.delete('/categories/:id', adminController.deleteCategory);

module.exports = router;