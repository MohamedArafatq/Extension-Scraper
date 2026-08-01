// 💡 طهرنا الفايل من winston اللي كانت كاتمة الرسايل ومكلبشة الـ CMD من الصبح!
const logger = {
  info: (msg) => console.log(msg),
  error: (msg) => console.error(msg),
  warn: (msg) => console.warn(msg)
};

module.exports = logger;
