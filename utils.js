import crypto from 'crypto';

/**
 * Нормализация текста
 * @param {string} text - Исходный текст
 * @returns {string} - Нормализованный текст
 */
export function normalizeText(text) {
  return text
    .toLowerCase() // приводим к нижнему регистру
    .replace(/\s+/g, ' ') // заменяем множественные пробелы на один
    .split('\n') // разбиваем на строки
    .map(line => line.trim()) // убираем пробелы в начале и конце каждой строки
    .filter(line => line.length > 0) // удаляем пустые строки
    .join('\n') // объединяем обратно
    .trim(); // убираем пробелы в начале и конце всего текста
}

/**
 * Вычисление SHA256 hash
 * @param {string} text - Текст для хеширования
 * @returns {string} - SHA256 hash в hex формате
 */
export function calculateHash(text) {
  return crypto
    .createHash('sha256')
    .update(text, 'utf8')
    .digest('hex');
}

/**
 * Форматирование даты в ISO формат
 * @returns {string} - ISO timestamp
 */
export function getCurrentTimestamp() {
  return new Date().toISOString();
}

/**
 * Логирование с временной меткой
 * @param {string} message - Сообщение для логирования
 * @param {string} level - Уровень логирования (info, error, warn)
 */
export function log(message, level = 'info') {
  const timestamp = getCurrentTimestamp();
  const prefix = {
    info: 'ℹ️',
    error: '❌',
    warn: '⚠️',
    success: '✅'
  }[level] || 'ℹ️';
  
  console.log(`[${timestamp}] ${prefix} ${message}`);
}
