import 'dotenv/config';
import { chromium } from 'playwright';
import { normalizeText, calculateHash } from './utils.js';

/**
 * Тестовый скрипт для проверки извлекаемого контента
 */
async function testContent() {
  const url = process.env.MONITOR_URL;
  const selector = process.env.SELECTOR || null;
  const pageWaitMs = parseInt(process.env.PAGE_WAIT_MS) || 2000;
  const username = process.env.AUTH_USERNAME || null;
  const password = process.env.AUTH_PASSWORD || null;

  console.log('═══════════════════════════════════════════════════════════');
  console.log('🔍 ТЕСТ ИЗВЛЕЧЕНИЯ КОНТЕНТА');
  console.log('═══════════════════════════════════════════════════════════');
  console.log(`URL: ${url}`);
  console.log(`Селектор: ${selector || 'document.body (весь контент)'}`);
  console.log(`Задержка: ${pageWaitMs}мс`);
  console.log(`Авторизация: ${username ? '✅ Включена' : '❌ Отключена'}`);
  console.log('');

  let browser;

  try {
    // Запускаем браузер
    console.log('🚀 Запуск браузера...');
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    });
    const page = await context.newPage();

    // Загружаем страницу
    console.log('📥 Загрузка страницы...');
    await page.goto(url, {
      waitUntil: 'networkidle',
      timeout: 60000
    });

    await page.waitForTimeout(2000);

    // Авторизация, если указаны учетные данные
    if (username && password) {
      console.log('🔐 Начинаем авторизацию...');
      
      try {
        // Ищем поля ввода логина и пароля
        const loginInput = page.locator('input[type="text"], input[placeholder*="логин"], input[placeholder*="login"], input[name="username"]').first();
        const passwordInput = page.locator('input[type="password"]').first();
        const submitButton = page.locator('button:has-text("Вход"), button[type="submit"]').first();

        // Проверяем наличие формы входа
        const isLoginVisible = await loginInput.isVisible().catch(() => false);
        
        if (isLoginVisible) {
          console.log('✅ Форма входа найдена');
          
          // Вводим логин
          await loginInput.fill(username);
          console.log(`📝 Введён логин: ${username}`);
          
          // Вводим пароль
          await passwordInput.fill(password);
          console.log('📝 Введён пароль: ********');
          
          // Нажимаем кнопку входа
          await submitButton.click();
          console.log('🖱️  Нажата кнопка входа');
          
          // Ждём навигации после авторизации
          await page.waitForLoadState('networkidle', { timeout: 30000 });
          console.log('✅ Авторизация выполнена успешно!');
        } else {
          console.log('⚠️  Форма входа не найдена, возможно уже авторизованы');
        }
      } catch (error) {
        console.log(`❌ Ошибка авторизации: ${error.message}`);
      }
    }

    // Ждём дополнительное время
    if (pageWaitMs > 0) {
      console.log(`⏳ Ожидание ${pageWaitMs}мс после загрузки...`);
      await page.waitForTimeout(pageWaitMs);
    }

    // Ищем конкретный элемент с сообщением
    console.log('🔍 Поиск элемента .el-alert__description...\n');
    const alertElements = page.locator('.el-alert__description');
    const alertCount = await alertElements.count();
    
    if (alertCount > 0) {
      console.log(`✅ Найдено элементов: ${alertCount}\n`);
      for (let i = 0; i < alertCount; i++) {
        const text = await alertElements.nth(i).innerText();
        console.log(`📌 Элемент ${i + 1}:`);
        console.log(text);
        console.log('');
      }
    } else {
      console.log('❌ Элементы .el-alert__description не найдены\n');
    }

    // Извлекаем контент
    console.log('📝 Извлечение контента...\n');
    let rawContent;

    if (selector) {
      const element = await page.locator(selector).first();
      rawContent = await element.innerText();
    } else {
      rawContent = await page.locator('body').innerText();
    }

    // Нормализуем
    const normalizedContent = normalizeText(rawContent);
    const hash = calculateHash(normalizedContent);

    // Выводим результаты
    console.log('═══════════════════════════════════════════════════════════');
    console.log('📄 ИСХОДНЫЙ КОНТЕНТ (RAW):');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(rawContent);
    console.log('');
    console.log(`Длина: ${rawContent.length} символов`);
    console.log('');

    console.log('═══════════════════════════════════════════════════════════');
    console.log('✨ НОРМАЛИЗОВАННЫЙ КОНТЕНТ:');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(normalizedContent);
    console.log('');
    console.log(`Длина: ${normalizedContent.length} символов`);
    console.log('');

    console.log('═══════════════════════════════════════════════════════════');
    console.log('🔐 HASH (SHA256):');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(hash);
    console.log('');

    console.log('═══════════════════════════════════════════════════════════');
    console.log('📊 СТАТИСТИКА:');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Исходная длина:       ${rawContent.length} символов`);
    console.log(`После нормализации:   ${normalizedContent.length} символов`);
    console.log(`Строк (до):           ${rawContent.split('\n').length}`);
    console.log(`Строк (после):        ${normalizedContent.split('\n').length}`);
    console.log(`Уникальных символов:  ${new Set(normalizedContent).size}`);
    console.log('');

    // Показываем первые символы в hex для отладки
    console.log('═══════════════════════════════════════════════════════════');
    console.log('🔍 ПЕРВЫЕ 100 СИМВОЛОВ (HEX):');
    console.log('═══════════════════════════════════════════════════════════');
    const first100 = normalizedContent.substring(0, 100);
    console.log('Текст:', first100);
    console.log('HEX:  ', Buffer.from(first100, 'utf8').toString('hex'));
    console.log('');

    await context.close();

  } catch (error) {
    console.error('❌ ОШИБКА:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    if (browser) {
      await browser.close();
      console.log('✅ Браузер закрыт');
    }
  }
}

// Запуск
testContent().catch(error => {
  console.error('Критическая ошибка:', error);
  process.exit(1);
});
