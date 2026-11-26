const pool = require('../config/db');

const adminMiddleware = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const [rows] = await pool.query(
      'SELECT role FROM users WHERE user_id = ? LIMIT 1',
      [userId]
    );

    if (!rows.length || rows[0].role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin privileges required',
      });
    }

    next();
  } catch (error) {
    console.error('Admin middleware error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

module.exports = adminMiddleware;