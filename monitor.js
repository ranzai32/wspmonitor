import { chromium } from 'playwright';
import fs from 'fs/promises';
import { normalizeText, calculateHash, log } from './utils.js';

/**
 * Класс для мониторинга веб-страницы
 */
export class PageMonitor {
  constructor(config) {
    this.url = config.url;
    this.selector = config.selector || null;
    this.pageWaitMs = config.pageWaitMs || 2000;
    this.stateFile = config.stateFile;
    this.username = config.username || null;
    this.password = config.password || null;
    this.browser = null;
  }

  /**
   * Загрузка предыдущего состояния из файла
   * @returns {Object|null} - Предыдущее состояние или null
   */
  async loadPreviousState() {
    try {
      const data = await fs.readFile(this.stateFile, 'utf8');
      return JSON.parse(data);
    } catch (error) {
      if (error.code === 'ENOENT') {
        log('Файл состояния не найден, это первый запуск', 'info');
        return null;
      }
      log(`Ошибка чтения файла состояния: ${error.message}`, 'error');
      return null;
    }
  }

  /**
   * Сохранение нового состояния в файл
   * @param {string} hash - Новый hash
   * @param {string} timestamp - Временная метка
   */
  async saveState(hash, timestamp) {
    try {
      const state = {
        hash,
        timestamp,
        url: this.url
      };
      await fs.writeFile(this.stateFile, JSON.stringify(state, null, 2), 'utf8');
      log('Состояние сохранено', 'success');
    } catch (error) {
      log(`Ошибка сохранения состояния: ${error.message}`, 'error');
    }
  }

  /**
   * Запуск браузера
   */
  async launchBrowser() {
    try {
      this.browser = await chromium.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });
      log('Браузер запущен', 'success');
    } catch (error) {
      log(`Ошибка запуска браузера: ${error.message}`, 'error');
      throw error;
    }
  }

  /**
   * Закрытие браузера
   */
  async closeBrowser() {
    if (this.browser) {
      try {
        await this.browser.close();
        this.browser = null;
        log('Браузер закрыт', 'info');
      } catch (error) {
        log(`Ошибка закрытия браузера: ${error.message}`, 'error');
      }
    }
  }

  /**
   * Извлечение контента со страницы
   * @returns {string} - Текст контента
   */
  async fetchPageContent() {
    const context = await this.browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    });
    const page = await context.newPage();

    try {
      log(`Загрузка страницы: ${this.url}`, 'info');
      
      // Загружаем страницу с ожиданием networkidle
      await page.goto(this.url, {
        waitUntil: 'networkidle',
        timeout: 60000
      });

      await page.waitForTimeout(2000);

      // Авторизация, если указаны учетные данные
      if (this.username && this.password) {
        log('Начинаем авторизацию...', 'info');
        
        try {
          // Ищем поля ввода логина и пароля
          const loginInput = page.locator('input[type="text"], input[placeholder*="логин"], input[placeholder*="login"], input[name="username"]').first();
          const passwordInput = page.locator('input[type="password"]').first();
          const submitButton = page.locator('button:has-text("Вход"), button[type="submit"]').first();

          // Проверяем наличие формы входа
          const isLoginVisible = await loginInput.isVisible().catch(() => false);
          
          if (isLoginVisible) {
            // Вводим логин
            await loginInput.fill(this.username);
            log(`Введён логин: ${this.username}`, 'info');
            
            // Вводим пароль
            await passwordInput.fill(this.password);
            log('Введён пароль', 'info');
            
            // Нажимаем кнопку входа
            await submitButton.click();
            log('Нажата кнопка входа', 'info');
            
            // Ждём навигации после авторизации
            await page.waitForLoadState('networkidle', { timeout: 30000 });
            log('Авторизация выполнена успешно', 'success');
          }
        } catch (error) {
          log(`Ошибка авторизации: ${error.message}`, 'warn');
        }
      }

      // Дополнительная задержка
      if (this.pageWaitMs > 0) {
        log(`Ожидание ${this.pageWaitMs}мс после загрузки`, 'info');
        await page.waitForTimeout(this.pageWaitMs);
      }

      // Извлекаем текст
      let content;
      if (this.selector) {
        log(`Извлечение контента по селектору: ${this.selector}`, 'info');
        const element = await page.locator(this.selector).first();
        content = await element.innerText();
      } else {
        log('Извлечение контента из body', 'info');
        content = await page.locator('body').innerText();
      }

      log(`Контент извлечен (${content.length} символов)`, 'success');
      return content;

    } catch (error) {
      log(`Ошибка загрузки страницы: ${error.message}`, 'error');
      throw error;
    } finally {
      await page.close();
      await context.close();
    }
  }

  /**
   * Проверка изменений на странице
   * @returns {Object|null} - Объект с информацией об изменении или null
   */
  async check() {
    let browserLaunched = false;

    try {
      // Запускаем браузер
      if (!this.browser) {
        await this.launchBrowser();
        browserLaunched = true;
      }

      // Получаем контент
      const rawContent = await this.fetchPageContent();

      // Нормализуем текст
      const normalizedContent = normalizeText(rawContent);

      // Вычисляем hash
      const currentHash = calculateHash(normalizedContent);
      log(`Текущий hash: ${currentHash}`, 'info');

      // Загружаем предыдущее состояние
      const previousState = await this.loadPreviousState();
      const timestamp = new Date().toISOString();

      // Первый запуск
      if (!previousState) {
        log('Первый запуск - сохраняем начальное состояние', 'info');
        await this.saveState(currentHash, timestamp);
        return null;
      }

      // Сравниваем hash
      if (currentHash !== previousState.hash) {
        log('⚠️ ОБНАРУЖЕНО ИЗМЕНЕНИЕ!', 'warn');
        await this.saveState(currentHash, timestamp);
        
        return {
          url: this.url,
          timestamp,
          previousHash: previousState.hash,
          currentHash
        };
      }

      log('Изменений не обнаружено', 'info');
      return null;

    } catch (error) {
      log(`Ошибка проверки: ${error.message}`, 'error');
      throw error;
    } finally {
      // Закрываем браузер только если запустили его в этом методе
      if (browserLaunched) {
        await this.closeBrowser();
      }
    }
  }

  /**
   * Очистка ресурсов
   */
  async cleanup() {
    await this.closeBrowser();
  }
}
