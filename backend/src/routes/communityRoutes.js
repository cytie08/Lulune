const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');

// 1. ดึงคอมเมนต์และคะแนนดาวเฉลี่ยของนิยาย
router.get('/games/:gameId/comments', async (req, res) => {
  try {
    const gameId = Number(req.params.gameId);

    const [comments] = await pool.query(
      `SELECT 
        c.comment_id, c.game_id, c.user_id, c.rating, c.comment_text, c.created_at,
        u.username, u.role
      FROM game_comments c
      LEFT JOIN users u ON c.user_id = u.user_id
      WHERE c.game_id = ?
      ORDER BY c.created_at DESC`,
      [gameId]
    );

    const [[summary]] = await pool.query(
      `SELECT 
        COUNT(*) AS totalComments,
        ROUND(AVG(rating), 1) AS averageRating
      FROM game_comments
      WHERE game_id = ?`,
      [gameId]
    );

    return res.json({
      success: true,
      summary: {
        totalComments: Number(summary?.totalComments || 0),
        averageRating: Number(summary?.averageRating || 0),
      },
      comments,
    });
  } catch (error) {
    console.error('Get comments error:', error);
    return res.status(500).json({ success: false, message: 'ไม่สามารถโหลดความคิดเห็นได้' });
  }
});

// 2. ส่งคอมเมนต์และให้คะแนนดาว (1-5 ดาว)
router.post('/games/:gameId/comments', authMiddleware, async (req, res) => {
  try {
    const gameId = Number(req.params.gameId);
    const userId = req.user.userId;
    const rating = Math.min(5, Math.max(1, Number(req.body?.rating || 5)));
    const commentText = String(req.body?.comment_text || '').trim();

    if (!commentText) {
      return res.status(400).json({ success: false, message: 'กรุณาพิมพ์ข้อความแสดงความคิดเห็น' });
    }

    // เช็กว่าผู้ใช้คนนี้เคยคอมเมนต์เรื่องนี้หรือยัง (ถ้าเคยแล้วให้อัปเดตแทนการสร้างซ้ำ)
    const [[existing]] = await pool.query(
      'SELECT comment_id FROM game_comments WHERE game_id = ? AND user_id = ? LIMIT 1',
      [gameId, userId]
    );

    if (existing) {
      await pool.query(
        'UPDATE game_comments SET rating = ?, comment_text = ?, created_at = CURRENT_TIMESTAMP WHERE comment_id = ?',
        [rating, commentText, existing.comment_id]
      );
      return res.json({ success: true, message: 'อัปเดตรีวิวและความคิดเห็นของคุณแล้ว' });
    }

    await pool.query(
      'INSERT INTO game_comments (game_id, user_id, rating, comment_text) VALUES (?, ?, ?, ?)',
      [gameId, userId, rating, commentText]
    );

    return res.status(201).json({ success: true, message: 'โพสต์ความคิดเห็นเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Post comment error:', error);
    return res.status(500).json({ success: false, message: 'ไม่สามารถส่งความคิดเห็นได้' });
  }
});

// 3. ลบคอมเมนต์ (ลบได้เฉพาะเจ้าของคอมเมนต์ หรือ Admin)
router.delete('/comments/:commentId', authMiddleware, async (req, res) => {
  try {
    const commentId = Number(req.params.commentId);
    const [[comment]] = await pool.query(
      'SELECT comment_id, user_id FROM game_comments WHERE comment_id = ?',
      [commentId]
    );

    if (!comment) {
      return res.status(404).json({ success: false, message: 'ไม่พบความคิดเห็นนี้' });
    }

    const isOwner = Number(comment.user_id) === Number(req.user.userId);
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'คุณไม่มีสิทธิ์ลบความคิดเห็นนี้' });
    }

    await pool.query('DELETE FROM game_comments WHERE comment_id = ?', [commentId]);
    return res.json({ success: true, message: 'ลบความคิดเห็นเรียบร้อยแล้ว' });
  } catch (error) {
    console.error('Delete comment error:', error);
    return res.status(500).json({ success: false, message: 'ไม่สามารถลบความคิดเห็นได้' });
  }
});

// 4. นับยอดเข้าเล่น (+1 play_count)
router.post('/games/:gameId/play-count', async (req, res) => {
  try {
    const gameId = Number(req.params.gameId);
    await pool.query('UPDATE games SET play_count = COALESCE(play_count, 0) + 1 WHERE game_id = ?', [
      gameId,
    ]);
    return res.json({ success: true });
  } catch (error) {
    return res.status(200).json({ success: false });
  }
});

module.exports = router;