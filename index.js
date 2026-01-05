import 'dotenv/config';
import { PageMonitor } from './monitor.js';
import { TelegramBot } from './telegram.js';
import { Database } from './database.js';
import { log } from './utils.js';

/**
 * Валидация конфигурации
 */
function validateConfig() {
  const required = ['MONITOR_URL', 'TELEGRAM_BOT_TOKEN', 'CHECK_INTERVAL_MS'];
  const missing = required.filter(key => !process.env[key]);

  if (missing.length > 0) {
    log(`Отсутствуют обязательные переменные окружения: ${missing.join(', ')}`, 'error');
    log('Проверьте файл .env и убедитесь, что все необходимые переменные заданы', 'error');
    process.exit(1);
  }

  const interval = parseInt(process.env.CHECK_INTERVAL_MS);
  if (isNaN(interval) || interval < 1000) {
    log('CHECK_INTERVAL_MS должен быть числом >= 1000', 'error');
    process.exit(1);
  }
}

/**
 * Главная функция приложения
 */
async function main() {
  log('='.repeat(60), 'info');
  log('🚀 Запуск системы мониторинга веб-страниц', 'info');
  log('='.repeat(60), 'info');

  // Валидация конфигурации
  validateConfig();

  // Конфигурация из .env
  const config = {
    url: process.env.MONITOR_URL,
    selector: process.env.SELECTOR || null,
    pageWaitMs: parseInt(process.env.PAGE_WAIT_MS) || 2000,
    stateFile: process.env.STATE_FILE || './state.json',
    checkIntervalMs: parseInt(process.env.CHECK_INTERVAL_MS),
    telegramToken: process.env.TELEGRAM_BOT_TOKEN,
    chatsFile: process.env.CHATS_FILE || './chats.json',
    username: process.env.AUTH_USERNAME || null,
    password: process.env.AUTH_PASSWORD || null,
    database: {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT) || 5432,
      database: process.env.DB_NAME || 'wsp2_monitor',
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || ''
    }
  };

  log(`URL для мониторинга: ${config.url}`, 'info');
  log(`Интервал проверки: ${config.checkIntervalMs}мс (${config.checkIntervalMs / 1000}сек)`, 'info');
  log(`Селектор: ${config.selector || 'document.body (по умолчанию)'}`, 'info');
  log(`Файл состояния: ${config.stateFile}`, 'info');
  log(`Файл чатов: ${config.chatsFile}`, 'info');

  // Инициализация базы данных PostgreSQL
  let db = null;
  try {
    db = new Database(config.database);
    const isConnected = await db.testConnection();
    if (isConnected) {
      await db.initialize();
      log('База данных готова к работе', 'success');
    } else {
      log('Не удалось подключиться к БД, работаем без неё', 'warn');
      db = null;
    }
  } catch (error) {
    log(`Ошибка инициализации БД: ${error.message}`, 'warn');
    log('Продолжаем работу без базы данных', 'warn');
    db = null;
  }

  // Инициализация Telegram бота
  const bot = new TelegramBot({
    token: config.telegramToken,
    chatsFile: config.chatsFile,
    database: db
  });

  // Проверка токена бота
  const isValidToken = await bot.validateToken();
  if (!isValidToken) {
    log('Невалидный токен Telegram бота', 'error');
    process.exit(1);
  }

  // Загрузка чатов
  await bot.loadChats();

  // Инициализация монитора страницы
  const monitor = new PageMonitor({
    url: config.url,
    selector: config.selector,
    pageWaitMs: config.pageWaitMs,
    stateFile: config.stateFile,
    username: config.username,
    password: config.password
  });

  // Запуск Telegram polling в отдельном потоке (не блокирующий)
  bot.startPolling().catch(error => {
    log(`Критическая ошибка в Telegram polling: ${error.message}`, 'error');
  });

  // Функция проверки страницы
  const checkPage = async () => {
    try {
      log('\n' + '-'.repeat(60), 'info');
      log('🔍 Начинаем проверку страницы...', 'info');
      
      const change = await monitor.check();

      if (change) {
        log('📢 Отправка уведомлений...', 'info');
        await bot.notifyAll(change.url, change.timestamp);
      }

      log(`⏰ Следующая проверка через ${config.checkIntervalMs / 1000} секунд`, 'info');
    } catch (error) {
      log(`Ошибка при проверке: ${error.message}`, 'error');
      log(error.stack, 'error');
    }
  };

  // Первая проверка сразу при запуске
  await checkPage();

  // Периодическая проверка
  const intervalId = setInterval(checkPage, config.checkIntervalMs);

  // Обработка сигналов завершения
  const gracefulShutdown = async (signal) => {
    log(`\n📛 Получен сигнал ${signal}, завершаем работу...`, 'warn');
    
    // Останавливаем интервал
    clearInterval(intervalId);
    
    // Очищаем ресурсы монитора
    await monitor.cleanup();
    
    // Закрываем подключение к БД
    if (db) {
      await db.close();
    }
    
    log('👋 Работа завершена', 'info');
    process.exit(0);
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

  log('\n✅ Система мониторинга запущена и работает', 'success');
  log('💡 Напишите боту любое сообщение, чтобы подписаться на уведомления', 'info');
  log('🛑 Для остановки нажмите Ctrl+C', 'info');
}

// Глобальная обработка необработанных ошибок
process.on('unhandledRejection', (reason, promise) => {
  log(`Необработанное отклонение Promise: ${reason}`, 'error');
  console.error(reason);
});

process.on('uncaughtException', (error) => {
  log(`Необработанное исключение: ${error.message}`, 'error');
  console.error(error);
  process.exit(1);
});

// Запуск приложения
main().catch(error => {
  log(`Критическая ошибка: ${error.message}`, 'error');
  console.error(error);
  process.exit(1);
});
