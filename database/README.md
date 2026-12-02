# ฐานข้อมูล Lulune

ใช้โครงสร้าง 16 ตารางจากผล `SHOW CREATE TABLE` ของ TiDB ใน [all.sql](all.sql) เป็นข้อมูลอ้างอิง สำหรับติดตั้งให้ใช้ [schema.sql](schema.sql) ซึ่งเรียงลำดับการสร้างตาม Foreign Key และปล่อยให้ TiDB กำหนดค่าเริ่มต้นของ `AUTO_INCREMENT` ตามฐานข้อมูลใหม่

## ติดตั้งบน TiDB Cloud

1. สร้างฐานข้อมูลว่างในคลัสเตอร์ของคุณ หรือรันคำสั่งด้านล่างโดยเปลี่ยน `visualnoval` เป็นชื่อฐานข้อมูลใหม่ที่ต้องการ

   ```sql
   CREATE DATABASE `visualnoval` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   USE `visualnoval`;
   SELECT DATABASE();
   SHOW TABLES;
   ```

2. ตรวจว่าฐานข้อมูลที่เลือกยังว่าง แล้วรัน [schema.sql](schema.sql) ตามลำดับในไฟล์ การสร้าง `games` และ `game_versions` ใช้ `ALTER TABLE games` เพื่อเพิ่ม Foreign Key ของเวอร์ชันที่เผยแพร่หลังทั้งสองตารางพร้อมแล้ว
3. รัน [seed.sql](seed.sql) เพื่อเพิ่มหมวดหมู่ตั้งต้น แล้วใช้คำสั่งด้านล่างตรวจผล

   ```sql
   SHOW FULL TABLES;
   SELECT category_id, category_name
   FROM game_categories
   ORDER BY category_id;
   ```

   ฐานข้อมูลว่างควรมี 16 ตารางและ 10 หมวดหมู่หลังรันทั้งสองไฟล์

4. ตั้ง `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` และ `DB_CA_PATH` ตาม [คู่มือตั้งค่า Backend](../README.md#3-ตั้งค่า-backend-local) จากนั้นเปิด Backend แล้วตรวจ `GET /api/health/db`

`schema.sql` ใช้กับฐานข้อมูลว่าง หากมีฐานข้อมูลเดิม ให้ตรวจแต่ละตารางด้วย `SHOW CREATE TABLE` แล้วจัดทำ migration ตามส่วนต่าง [คู่มือ SHOW CREATE TABLE](https://docs.pingcap.com/tidbcloud/sql-statement-show-create-table/)

## ข้อมูลตั้งต้น

`seed.sql` เพิ่มเฉพาะหมวดหมู่ตั้งต้น 10 รายการ ได้แก่ Romance, Fantasy, Mystery, Horror, Adventure, Drama, Comedy, Sci-Fi, Slice of Life และ Action โดยให้ฐานข้อมูลกำหนด ID และใช้ชื่อหมวดหมู่ตรวจรายการซ้ำ จึงรันซ้ำได้โดยรักษาชื่อและ ID ของหมวดหมู่เดิม

`all.sql` ให้ข้อมูลเฉพาะโครงสร้างตาราง หากต้องการตรวจว่าฐานข้อมูลที่ใช้งานอยู่มีหมวดหมู่ใด ให้รันคำสั่ง `SELECT` จากขั้นตอนตรวจผลด้านบน

เมื่อสมาชิกส่งรายงานเกม API จะบันทึกข้อความเหตุผลที่สมาชิกเลือกลงใน `game_reports.reason` บัญชีที่สมัครใหม่เริ่มด้วยบทบาท `user` และเข้าหน้าผู้ดูแลได้เมื่อได้รับบทบาท `admin`

## ตารางหลัก

| ส่วนงาน | ตาราง |
| --- | --- |
| ผู้ใช้ | `users` |
| เกมและเวอร์ชันเผยแพร่ | `games`, `game_versions` |
| ตอนและกราฟเนื้อเรื่อง | `chapters`, `story_nodes`, `story_edges` |
| สื่อและตัวละคร | `assets`, `characters`, `character_expressions` |
| หมวดหมู่ | `game_categories`, `game_category_links` |
| บันทึกการเล่น | `save_slots`, `auto_saves` |
| รีวิวและการดูแลเนื้อหา | `game_comments`, `game_reports`, `moderation_notifications` |

`auto_saves` ใช้คู่ `user_id` และ `game_id` เป็นข้อกำหนดไม่ให้ข้อมูลซ้ำ โดยโครงสร้างที่ส่งออกไม่มี Foreign Key สำหรับตารางนี้

`users.avatar_url` เป็น `TEXT` และ `users.cover_url` เป็น `LONGTEXT` ส่วน `assets.asset_type` เป็น `VARCHAR(30)` รองรับประเภทภาพและเสียงที่ Backend ตรวจสอบ เช่น `bgm` และ `sfx`

## ความเข้ากันได้กับ Backend

- โครงสร้างที่ส่งออกไม่มี `games.play_count` ขณะที่ API นับยอดเล่นอ้างถึงคอลัมน์นี้ หน้าเล่นเกมยังโหลดได้เมื่อการเพิ่มยอดเล่นไม่สำเร็จ
- หมวดหมู่เชื่อมผ่าน `game_category_links` ส่วนคำสั่งโหลดรายการเกมของหน้าผู้ดูแลยังลองอ่าน `games.category_id` หากใช้คำสั่งสำรอง รายการเกมจะไม่แสดงหมวดหมู่ และตัวเลขรายงานต่อเกมจากคำสั่งนั้นเป็น 0 ส่วนรายการรายงานถูกอ่านผ่านคำสั่งแยก
