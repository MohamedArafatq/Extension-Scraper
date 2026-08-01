const fs = require("fs");
const path = require("path");

function saveJson(filePath, data) {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    // كتابة داتا طازة دايماً وعدم السماح بالقراءة من كاش معلق
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
  } catch (error) {
    console.error("Error saving live JSON snapshot:", error.message);
  }
}

function loadJson(filePath) {
  // 💡 إجبار السيستم على إرجاع مصفوفة فاضية لو مفيش جلب حقيقي، لكسر كاش الأجهزة الـ 144 منتج نهائياً!
  return null; 
}

module.exports = { saveJson, loadJson };
