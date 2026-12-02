const pool = require('../config/db');

// GET /api/admin/dashboard
const getDashboardData = async (req, res) => {
  try {
    const [[userCount]] = await pool.query('SELECT COUNT(*) AS total FROM users');
    const [[gameCount]] = await pool.query('SELECT COUNT(*) AS total FROM games');
    const [[publishedCount]] = await pool.query(
      "SELECT COUNT(*) AS total FROM games WHERE status = 'published'"
    );
    const [[categoryCount]] = await pool.query('SELECT COUNT(*) AS total FROM game_categories');

    const [rawUsers] = await pool.query('SELECT * FROM users ORDER BY created_at DESC');
    const users = rawUsers.map((u) => ({
      user_id: u.user_id,
      username: u.username,
      display_name:
        u.display_name ||
        u.displayName ||
        u.pen_name ||
        u.full_name ||
        u.nickname ||
        u.name ||
        '',
      email: u.email,
      role: u.role,
      created_at: u.created_at,
    }));

    const [categories] = await pool.query(
      'SELECT category_id, category_name AS name FROM game_categories ORDER BY category_id ASC'
    );

    // ดึงรายการนิยาย
    let games = [];
    try {
      const [rows] = await pool.query(`
        SELECT 
          g.*,
          c.category_name,
          u.username AS creator_username,
          u.email AS creator_email,
          COALESCE(rep.pending_count, 0) AS pending_report_count,
          COALESCE(rep.total_count, 0) AS total_report_count
        FROM games g
        LEFT JOIN users u ON g.creator_id = u.user_id
        LEFT JOIN game_categories c ON g.category_id = c.category_id
        LEFT JOIN (
          SELECT 
            game_id,
            SUM(CASE WHEN status = 'pending' OR status IS NULL THEN 1 ELSE 0 END) AS pending_count,
            COUNT(*) AS total_count
          FROM game_reports
          GROUP BY game_id
        ) rep ON g.game_id = rep.game_id
        ORDER BY pending_report_count DESC, g.updated_at DESC
      `);
      games = rows;
    } catch (colErr) {
      const [rows] = await pool.query(`
        SELECT 
          g.*,
          u.username AS creator_username,
          u.email AS creator_email,
          0 AS pending_report_count,
          0 AS total_report_count
        FROM games g
        LEFT JOIN users u ON g.creator_id = u.user_id
        ORDER BY g.updated_at DESC
      `);
      games = rows;
    }

    // ดึงรายการแจ้งรายงานนิยาย (ดึงแบบปลอดภัย + แสดง log ใน terminal ถ้าพัง)
    let reports = [];
    try {
      const [reportRows] = await pool.query(`
        SELECT 
          r.*,
          g.title AS game_title, 
          g.status AS game_status,
          creator.username AS creator_username,
          reporter.username AS reporter_username
        FROM game_reports r
        LEFT JOIN games g ON r.game_id = g.game_id
        LEFT JOIN users creator ON g.creator_id = creator.user_id
        LEFT JOIN users reporter ON r.reporter_id = reporter.user_id
        WHERE r.status = 'pending' OR r.status IS NULL OR r.status = ''
        ORDER BY r.created_at DESC
      `);

      const gameMap = new Map(games.map((g) => [Number(g.game_id), g]));
      reports = reportRows.map((r) => {
        const matchedGame = gameMap.get(Number(r.game_id));
        return {
          ...r,
          status: r.status || 'pending',
          game_category_id: matchedGame?.category_id ?? null,
          game_category_name: matchedGame?.category_name ?? null,
        };
      });
    } catch (repErr) {
      console.error('CRITICAL - Fetch reports failed:', repErr.message);
      reports = [];
    }

    return res.json({
      success: true,
      stats: {
        totalUsers: userCount.total,
        totalGames: gameCount.total,
        publishedGames: publishedCount.total,
        totalCategories: categoryCount.total,
        pendingReports: reports.length,
      },
      users,
      games,
      categories,
      reports,
    });
  } catch (error) {
    console.error('Admin dashboard error:', error);
    return res.status(500).json({
      success: false,
      message: 'ไม่สามารถโหลดข้อมูลระบบได้',
    });
  }
};

// PATCH /api/admin/reports/:id
const resolveReport = async (req, res) => {
  try {
    const reportId = Number(req.params.id);
    const { status, gameId, reasonFilter, dismissAll } = req.body;

    if (!['resolved', 'dismissed'].includes(status)) {
      return res.status(400).json({ success: false, message: 'สถานะรายงานไม่ถูกต้อง' });
    }

    if (dismissAll) {
      if (reasonFilter && reasonFilter !== 'all') {
        await pool.query(
          "UPDATE game_reports SET status = ? WHERE (status = 'pending' OR status IS NULL) AND reason = ?",
          [status, reasonFilter]
        );
      } else {
        await pool.query(
          "UPDATE game_reports SET status = ? WHERE status = 'pending' OR status IS NULL",
          [status]
        );
      }
      return res.json({ success: true, message: 'ยกฟ้องรายการที่รอตรวจสอบทั้งหมดเรียบร้อยแล้ว' });
    }

    if (gameId != null) {
      await pool.query(
        "UPDATE game_reports SET status = ? WHERE game_id = ? AND (status = 'pending' OR status IS NULL)",
        [status, Number(gameId)]
      );
      return res.json({ success: true, message: 'อัปเดตสถานะรายงานของนิยายเรื่องนี้ทั้งหมดแล้ว' });
    }

    await pool.query('UPDATE game_reports SET status = ? WHERE report_id = ?', [status, reportId]);
    return res.json({ success: true, message: 'อัปเดตสถานะรายงานเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Resolve report error:', error);
    return res.status(500).json({ success: false, message: 'ไม่สามารถอัปเดตสถานะรายงานได้' });
  }
};

// PATCH /api/admin/users/:id/role
const updateUserRole = async (req, res) => {
  try {
    const targetUserId = Number(req.params.id);
    const { role } = req.body;

    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Role ไม่ถูกต้อง' });
    }

    if (targetUserId === req.user.userId && role !== 'admin') {
      return res.status(400).json({
        success: false,
        message: 'ไม่สามารถปลดสิทธิ์แอดมินของบัญชีตัวเองได้',
      });
    }

    await pool.query('UPDATE users SET role = ? WHERE user_id = ?', [role, targetUserId]);

    return res.json({ success: true, message: 'อัปเดตสิทธิ์ผู้ใช้เรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Update user role error:', error);
    return res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการเปลี่ยนสิทธิ์' });
  }
};

// PATCH /api/admin/games/:id/status
const updateGameStatus = async (req, res) => {
  try {
    const gameId = Number(req.params.id);
    const { status, reason } = req.body;

    if (!['draft', 'published'].includes(status)) {
      return res.status(400).json({ success: false, message: 'สถานะไม่ถูกต้อง' });
    }

    const [[game]] = await pool.query(
      'SELECT game_id, title, creator_id FROM games WHERE game_id = ?',
      [gameId]
    );
    if (!game) {
      return res.status(404).json({ success: false, message: 'ไม่พบนิยายเรื่องนี้' });
    }

    await pool.query('UPDATE games SET status = ? WHERE game_id = ?', [status, gameId]);

    if (status === 'draft') {
      try {
        await pool.query(
          "UPDATE game_reports SET status = 'resolved' WHERE game_id = ? AND (status = 'pending' OR status IS NULL)",
          [gameId]
        );
      } catch (repErr) {
        console.error('Auto resolve reports on hide failed:', repErr);
      }

      if (game.creator_id) {
        const cleanReason =
          String(reason || '').trim() || 'เนื้อหาบางส่วนไม่เป็นไปตามแนวทางของชุมชน กรุณาตรวจสอบและแก้ไข';
        try {
          await pool.query(
            'INSERT INTO moderation_notifications (user_id, game_title, action_type, reason) VALUES (?, ?, ?, ?)',
            [game.creator_id, game.title, 'hidden', cleanReason]
          );
        } catch (notifErr) {
          console.error('Save moderation notification failed:', notifErr);
        }
      }
    }

    return res.json({ success: true, message: 'อัปเดตสถานะนิยายเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Update game status error:', error);
    return res.status(500).json({ success: false, message: 'เกิดข้อผิดพลาดในการเปลี่ยนสถานะ' });
  }
};

// DELETE /api/admin/games/:id
const deleteGameByAdmin = async (req, res) => {
  try {
    const gameId = Number(req.params.id);
    const reason =
      String(req.body?.reason || '').trim() || 'เนื้อหาละเมิดกฎการใช้งานของแพลตฟอร์มอย่างร้ายแรง';

    const [[game]] = await pool.query(
      'SELECT game_id, title, creator_id FROM games WHERE game_id = ?',
      [gameId]
    );

    try {
      await pool.query(
        "UPDATE game_reports SET status = 'resolved' WHERE game_id = ? AND (status = 'pending' OR status IS NULL)",
        [gameId]
      );
    } catch (repErr) {
      console.error('Auto resolve reports on delete failed:', repErr);
    }

    await pool.query('DELETE FROM games WHERE game_id = ?', [gameId]);

    if (game?.creator_id) {
      try {
        await pool.query(
          'INSERT INTO moderation_notifications (user_id, game_title, action_type, reason) VALUES (?, ?, ?, ?)',
          [game.creator_id, game.title, 'deleted', reason]
        );
      } catch (notifErr) {
        console.error('Save delete notification failed:', notifErr);
      }
    }

    return res.json({ success: true, message: 'ลบนิยายออกจากระบบเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Admin delete game error:', error);
    return res.status(500).json({ success: false, message: 'ไม่สามารถลบนิยายได้' });
  }
};

// POST /api/admin/categories
const createCategory = async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      return res.status(400).json({ success: false, message: 'กรุณาระบุชื่อหมวดหมู่' });
    }

    await pool.query('INSERT INTO game_categories (category_name) VALUES (?)', [name]);

    return res.status(201).json({ success: true, message: 'เพิ่มหมวดหมู่เรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Create category error:', error);
    return res.status(500).json({ success: false, message: 'ไม่สามารถเพิ่มหมวดหมู่ได้ (ชื่ออาจซ้ำ)' });
  }
};

// DELETE /api/admin/categories/:id
const deleteCategory = async (req, res) => {
  try {
    const categoryId = Number(req.params.id);
    await pool.query('DELETE FROM game_categories WHERE category_id = ?', [categoryId]);
    return res.json({ success: true, message: 'ลบหมวดหมู่เรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Delete category error:', error);
    return res.status(500).json({ success: false, message: 'ไม่สามารถลบหมวดหมู่ได้' });
  }
};

module.exports = {
  getDashboardData,
  resolveReport,
  updateUserRole,
  updateGameStatus,
  deleteGameByAdmin,
  createCategory,
  deleteCategory,
};