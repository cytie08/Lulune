const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const pool = require('../config/db');
const { uploadImage } = require('../config/cloudinary');

const {
  findUserByEmail,
  findUserById,
  createUser,
} = require('../models/userModel');

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const createToken = (userId) => {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    {
      expiresIn: '2h',
      algorithm: 'HS256'
    }
  );
};

// ตรวจสอบและปรับขนาดคอลัมน์ avatar_url + cover_url ในตาราง users อัตโนมัติ
let profileColumnsChecked = false;
const ensureProfileColumns = async () => {
  if (profileColumnsChecked) return;
  try {
    await pool.query('ALTER TABLE users ADD COLUMN cover_url TEXT NULL');
  } catch (err) {
    // ข้ามหากมีคอลัมน์อยู่แล้ว
  }
  try {
    await pool.query('ALTER TABLE users MODIFY COLUMN avatar_url TEXT NULL');
  } catch (err) {
    // ข้ามหากปรับแล้ว
  }
  profileColumnsChecked = true;
};

// แปลง Data URI (base64) เป็น Buffer แล้วอัปโหลดขึ้น Cloudinary
const uploadDataUrlToCloudinary = async (dataUrl, userId, folderType) => {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  // ถ้าเป็น URL จาก Cloudinary หรือเว็บอื่นอยู่แล้ว คืนค่าเดิมได้เลย
  if (dataUrl.startsWith('http://') || dataUrl.startsWith('https://')) {
    return dataUrl;
  }

  const matches = dataUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
  if (!matches) {
    throw new Error('รูปแบบไฟล์รูปภาพไม่ถูกต้อง');
  }

  const buffer = Buffer.from(matches[2], 'base64');
  const uploaded = await uploadImage(buffer, {
    gameId: `user_${userId}`,
    assetType: folderType,
  });

  return uploaded.secure_url;
};

// REGISTER
const register = async (req, res) => {
  try {
    const {
      username,
      email,
      password,
      display_name
    } = req.body || {};

    if (
      typeof username !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({
        success: false,
        message: 'กรุณากรอกชื่อผู้ใช้ อีเมล และรหัสผ่านให้ครบถ้วน'
      });
    }

    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!/^[a-zA-Z0-9_]{3,50}$/.test(cleanUsername)) {
      return res.status(400).json({
        success: false,
        message: 'ชื่อผู้ใช้ (Username) ต้องเป็นภาษาอังกฤษ ตัวเลข หรือ _ ยาว 3–50 ตัวอักษร'
      });
    }

    if (cleanEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'รูปแบบอีเมลไม่ถูกต้อง'
      });
    }

    if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({
        success: false,
        message: 'รหัสผ่านต้องมีความยาว 8–72 ตัวอักษร'
      });
    }

    if (
      display_name != null &&
      (typeof display_name !== 'string' || display_name.trim().length > 100)
    ) {
      return res.status(400).json({
        success: false,
        message: 'นามปากกาต้องมีความยาวไม่เกิน 100 ตัวอักษร'
      });
    }

    const existingUser = await findUserByEmail(cleanEmail);

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'อีเมลนี้ถูกสมัครใช้งานแล้ว'
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const userId = await createUser({
      username: cleanUsername,
      email: cleanEmail,
      passwordHash,
      displayName: display_name?.trim() || cleanUsername
    });

    return res.status(201).json({
      success: true,
      message: 'Registration successful',
      user: {
        user_id: userId,
        username: cleanUsername,
        email: cleanEmail
      }
    });

  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      const isEmailDup = String(error.message || '').toLowerCase().includes('email');
      return res.status(409).json({
        success: false,
        message: isEmailDup
          ? 'อีเมลนี้ถูกสมัครใช้งานแล้ว'
          : 'ชื่อผู้ใช้ (Username) นี้มีคนใช้แล้ว กรุณาเปลี่ยนชื่อผู้ใช้ใหม่'
      });
    }

    console.error('Register error:', error);

    return res.status(500).json({
      success: false,
      message: 'เกิดข้อผิดพลาดที่ระบบหลังบ้าน กรุณาตรวจสอบ Terminal ของ Backend'
    });
  }
};

// LOGIN
const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    const user = await findUserByEmail(
      email.trim().toLowerCase()
    );

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    const isPasswordValid = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    if (user.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Account is suspended'
      });
    }

    const token = createToken(user.user_id);

    return res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        user_id: user.user_id,
        username: user.username,
        email: user.email,
        display_name: user.display_name,
        avatar_url: user.avatar_url,
        cover_url: user.cover_url || null,
        role: user.role
      }
    });

  } catch (error) {
    console.error('Login error:', error);

    return res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// PROFILE
const getProfile = async (req, res) => {
  try {
    await ensureProfileColumns();
    const [[user]] = await pool.query(
      'SELECT user_id, username, email, display_name, avatar_url, cover_url, role, status, created_at FROM users WHERE user_id = ?',
      [req.user.userId]
    );

    if (!user || user.status !== 'active') {
      return res.status(401).json({
        success: false,
        message: 'User unavailable'
      });
    }

    return res.json({
      success: true,
      user
    });

  } catch (error) {
    console.error('Profile error:', error);

    return res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// UPDATE PROFILE (นามปากกา + อัปโหลดรูปโปรไฟล์/ภาพปกขึ้น Cloudinary + เปลี่ยนรหัสผ่าน)
const updateProfile = async (req, res) => {
  try {
    await ensureProfileColumns();

    const body = req.body || {};
    if (typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({
        success: false,
        message: 'รูปแบบข้อมูลไม่ถูกต้อง'
      });
    }

    const userId = req.user.userId;
    const [[currentUser]] = await pool.query(
      'SELECT * FROM users WHERE user_id = ?',
      [userId]
    );

    if (!currentUser || currentUser.status !== 'active') {
      return res.status(401).json({
        success: false,
        message: 'ไม่พบบัญชีผู้ใช้หรือบัญชีถูกระงับ'
      });
    }

    const updates = [];
    const params = [];

    // 1. ตรวจสอบนามปากกา / ชื่อที่แสดง
    if (Object.prototype.hasOwnProperty.call(body, 'display_name')) {
      if (typeof body.display_name !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'นามปากกาต้องเป็นข้อความ'
        });
      }
      const cleanDisplayName = body.display_name.trim();
      if (cleanDisplayName.length < 1 || cleanDisplayName.length > 100) {
        return res.status(400).json({
          success: false,
          message: 'นามปากกา / ชื่อที่แสดง ต้องมีความยาว 1–100 ตัวอักษร'
        });
      }
      updates.push('display_name = ?');
      params.push(cleanDisplayName);
    }

    // 2. อัปโหลดรูปโปรไฟล์ขึ้น Cloudinary
    if (Object.prototype.hasOwnProperty.call(body, 'avatar_url')) {
      const avatar = body.avatar_url;
      if (avatar !== null && typeof avatar !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'ข้อมูลรูปโปรไฟล์ไม่ถูกต้อง'
        });
      }
      const uploadedAvatarUrl = avatar
        ? await uploadDataUrlToCloudinary(avatar, userId, 'profile_avatar')
        : null;
      updates.push('avatar_url = ?');
      params.push(uploadedAvatarUrl);
    }

    // 3. อัปโหลดภาพปกพื้นหลังขึ้น Cloudinary
    if (Object.prototype.hasOwnProperty.call(body, 'cover_url')) {
      const cover = body.cover_url;
      if (cover !== null && typeof cover !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'ข้อมูลภาพปกพื้นหลังไม่ถูกต้อง'
        });
      }
      const uploadedCoverUrl = cover
        ? await uploadDataUrlToCloudinary(cover, userId, 'profile_cover')
        : null;
      updates.push('cover_url = ?');
      params.push(uploadedCoverUrl);
    }

    // 4. ตรวจสอบการเปลี่ยนรหัสผ่าน
    if (body.new_password) {
      const { current_password, new_password } = body;

      if (typeof new_password !== 'string' || new_password.length < 8 || Buffer.byteLength(new_password, 'utf8') > 72) {
        return res.status(400).json({
          success: false,
          message: 'รหัสผ่านใหม่ต้องมีความยาว 8–72 ตัวอักษร'
        });
      }

      if (!current_password || typeof current_password !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'กรุณากรอกรหัสผ่านปัจจุบันเพื่อยืนยันการเปลี่ยนรหัสผ่าน'
        });
      }

      const isCurrentValid = await bcrypt.compare(current_password, currentUser.password_hash);
      if (!isCurrentValid) {
        return res.status(400).json({
          success: false,
          message: 'รหัสผ่านปัจจุบันไม่ถูกต้อง'
        });
      }

      const newHash = await bcrypt.hash(new_password, 12);
      updates.push('password_hash = ?');
      params.push(newHash);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'ไม่มีข้อมูลที่ต้องการอัปเดต'
      });
    }

    params.push(userId);
    await pool.query(
      `UPDATE users SET ${updates.join(', ')} WHERE user_id = ?`,
      params
    );

    const [[updatedUser]] = await pool.query(
      'SELECT user_id, username, email, display_name, avatar_url, cover_url, role, status, created_at FROM users WHERE user_id = ?',
      [userId]
    );

    return res.json({
      success: true,
      message: 'บันทึกการเปลี่ยนแปลงโปรไฟล์เรียบร้อยแล้ว',
      user: updatedUser
    });
  } catch (error) {
    console.error('Update profile error:', error);

    return res.status(500).json({
      success: false,
      message: `เกิดข้อผิดพลาดในการอัปเดตโปรไฟล์: ${error?.error?.message || error.sqlMessage || error.message}`
    });
  }
};

// GOOGLE LOGIN
const googleLogin = async (req, res) => {
  try {
    const { credential } = req.body || {};

    if (typeof credential !== 'string' || !credential.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Google credential is required'
      });
    }

    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID
    });

    const payload = ticket.getPayload();
    const cleanEmail = payload?.email?.trim().toLowerCase();
    const googleName = payload?.name?.trim();

    if (!cleanEmail || !payload?.email_verified) {
      return res.status(400).json({
        success: false,
        message: 'Google email is not verified'
      });
    }

    let user = await findUserByEmail(cleanEmail);

    if (!user) {
      const baseName = cleanEmail
        .split('@')[0]
        .replace(/[^a-zA-Z0-9_]/g, '_')
        .slice(0, 40);
      const randomSuffix = crypto.randomInt(1000, 9999);
      const generatedUsername = `${baseName || 'user'}_${randomSuffix}`;

      const randomPassword = crypto.randomBytes(32).toString('hex');
      const passwordHash = await bcrypt.hash(randomPassword, 12);

      const userId = await createUser({
        username: generatedUsername,
        email: cleanEmail,
        passwordHash,
        displayName: (googleName || generatedUsername).slice(0, 100)
      });

      user = await findUserById(userId);
    }

    if (!user || user.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Account is suspended'
      });
    }

    const token = createToken(user.user_id);

    return res.json({
      success: true,
      message: 'Google login successful',
      token,
      user: {
        user_id: user.user_id,
        username: user.username,
        email: user.email,
        display_name: user.display_name,
        avatar_url: user.avatar_url,
        cover_url: user.cover_url || null,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Google login error:', error);
    return res.status(401).json({
      success: false,
      message: 'Invalid Google token'
    });
  }
};

module.exports = {
  register,
  login,
  googleLogin,
  getProfile,
  updateProfile
};