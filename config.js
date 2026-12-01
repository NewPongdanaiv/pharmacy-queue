/* ===== ตั้งค่าการเชื่อมต่อ =====
 * gasUrl ว่าง  = โหมดเครื่องเดียว (หน้าลงข้อมูล + จอแสดงผล เปิดบนคอมเครื่องเดียวกัน ต่อจอทีวีผ่าน HDMI)
 * gasUrl ใส่ URL Web App ของ Google Apps Script (ลงท้าย /exec)
 *        = โหมดออนไลน์ เชื่อมข้ามเครื่องได้ (คอมช่องจ่ายยาหลายเครื่อง + ทีวีอีกเครื่อง)
 * วิธีสร้าง URL ดูใน README.md / ไฟล์ gas/Code.gs
 */
window.PHARMQ_CONFIG = {
  gasUrl: 'https://script.google.com/macros/s/AKfycbxsbF-3q8kQp9I6CRGVAE5ug05QpgJUSaieh7TlLO8wYuEhYkbOdkSXEmkfVK8gnw6Y/exec',
  pollMs: 2000   // ความถี่ดึงข้อมูลในโหมดออนไลน์ (มิลลิวินาที)
};
