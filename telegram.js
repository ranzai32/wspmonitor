import fetch from 'node-fetch';
import fs from 'fs/promises';
import { log } from './utils.js';

/**
 * Класс для работы с Telegram ботом
 */
export class TelegramBot {
  constructor(config) {
    this.token = config.token;
    this.chatsFile = config.chatsFile;
    this.database = config.database; // PostgreSQL database instance
    this.baseUrl = `https://api.telegram.org/bot${this.token}`;
    this.chatIds = new Set();
    this.lastUpdateId = 0;
  }

  /**
   * Загрузка списка chat_id из базы данных
   */
  async loadChats() {
    try {
      if (this.database) {
        // Загружаем из БД
        const chatIds = await this.database.getAllChatIds();
        this.chatIds = new Set(chatIds);
        log(`Загружено ${this.chatIds.size} chat ID из БД`, 'success');
      } else {
        // Fallback: загружаем из файла
        const data = await fs.readFile(this.chatsFile, 'utf8');
        const chats = JSON.parse(data);
        this.chatIds = new Set(chats.chatIds || []);
        this.lastUpdateId = chats.lastUpdateId || 0;
        log(`Загружено ${this.chatIds.size} chat ID из файла`, 'success');
      }
    } catch (error) {
      if (error.code === 'ENOENT') {
        log('Файл с чатами не найден, создаём новый', 'info');
        this.chatIds = new Set();
        await this.saveChats();
      } else {
        log(`Ошибка загрузки чатов: ${error.message}`, 'error');
      }
    }
  }

  /**
   * Сохранение списка chat_id в файл
   */
  async saveChats() {
    try {
      const data = {
        chatIds: Array.from(this.chatIds),
        lastUpdateId: this.lastUpdateId,
        updatedAt: new Date().toISOString()
      };
      await fs.writeFile(this.chatsFile, JSON.stringify(data, null, 2), 'utf8');
      log('Чаты сохранены', 'success');
    } catch (error) {
      log(`Ошибка сохранения чатов: ${error.message}`, 'error');
    }
  }

  /**
   * Добавление нового chat_id и сохранение данных пользователя
   * @param {number} chatId - ID чата
   * @param {Object} userData - Данные пользователя
   */
  async addChat(chatId, userData = {}) {
    if (!this.chatIds.has(chatId)) {
      this.chatIds.add(chatId);
      
      // Сохраняем в БД если доступна
      if (this.database) {
        await this.database.saveUser({
          chatId: chatId,
          tgId: userData.id || chatId,
          username: userData.username,
          firstName: userData.first_name,
          lastName: userData.last_name
        });
      }
      
      // Также сохраняем в файл для резервной копии
      await this.saveChats();
      log(`Добавлен новый пользователь: chat_id=${chatId}, username=${userData.username || 'N/A'}`, 'success');
      return true;
    }
    return false;
  }

  /**
   * Отправка HTTP запроса к Telegram API
   * @param {string} method - Метод API
   * @param {Object} params - Параметры запроса
   * @returns {Promise<Object>} - Ответ от API
   */
  async apiRequest(method, params = {}) {
    try {
      const url = `${this.baseUrl}/${method}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(params)
      });

      const data = await response.json();

      if (!data.ok) {
        throw new Error(data.description || 'Telegram API error');
      }

      return data.result;
    } catch (error) {
      log(`Ошибка API запроса ${method}: ${error.message}`, 'error');
      throw error;
    }
  }

  /**
   * Отправка сообщения в чат
   * @param {number} chatId - ID чата
   * @param {string} text - Текст сообщения
   */
  async sendMessage(chatId, text) {
    try {
      await this.apiRequest('sendMessage', {
        chat_id: chatId,
        text,
        parse_mode: 'HTML'
      });
      log(`Сообщение отправлено в чат ${chatId}`, 'success');
    } catch (error) {
      log(`Ошибка отправки сообщения в чат ${chatId}: ${error.message}`, 'error');
      throw error;
    }
  }

  /**
   * Отправка уведомления всем подписчикам
   * @param {string} url - URL страницы
   * @param {string} timestamp - Временная метка
   */
  async notifyAll(url, timestamp) {
    const message = `⚠️ Обнаружено изменение на странице:\n${url}\nВремя: ${timestamp}`;

    if (this.chatIds.size === 0) {
      log('Нет активных чатов для отправки уведомления', 'warn');
      return;
    }

    log(`Отправка уведомления в ${this.chatIds.size} чат(ов)`, 'info');

    const promises = Array.from(this.chatIds).map(chatId =>
      this.sendMessage(chatId, message).catch(error => {
        log(`Не удалось отправить в ${chatId}: ${error.message}`, 'error');
      })
    );

    await Promise.all(promises);
    log('Уведомления отправлены', 'success');
  }

  /**
   * Получение обновлений от бота (long polling)
   */
  async getUpdates() {
    try {
      const updates = await this.apiRequest('getUpdates', {
        offset: this.lastUpdateId + 1,
        timeout: 30,
        allowed_updates: ['message']
      });

      return updates;
    } catch (error) {
      // Не логируем ошибки timeout, это нормально для long polling
      if (!error.message.includes('timeout')) {
        log(`Ошибка получения обновлений: ${error.message}`, 'error');
      }
      return [];
    }
  }

  /**
   * Обработка обновлений
   * @param {Array} updates - Массив обновлений
   */
  async processUpdates(updates) {
    if (!updates || updates.length === 0) {
      return;
    }

    for (const update of updates) {
      // Обновляем offset
      if (update.update_id >= this.lastUpdateId) {
        this.lastUpdateId = update.update_id;
      }

      // Обрабатываем сообщения
      if (update.message && update.message.chat) {
        const chatId = update.message.chat.id;
        const from = update.message.from || {};
        const userName = from.username || from.first_name || 'Unknown';
        
        // Передаем полные данные пользователя
        const isNew = await this.addChat(chatId, from);
        
        if (isNew) {
          await this.sendMessage(
            chatId,
            `✅ Вы подписаны на уведомления о изменениях!\n\nПривет, ${userName}! Вы будете получать уведомления, когда страница изменится.`
          );
        } else {
          await this.sendMessage(
            chatId,
            `ℹ️ Вы уже подписаны на уведомления, ${userName}.`
          );
        }
      }
    }

    // Сохраняем обновленный offset
    await this.saveChats();
  }

  /**
   * Запуск long polling для получения сообщений от пользователей
   */
  async startPolling() {
    log('Запуск Telegram long polling...', 'info');

    while (true) {
      try {
        const updates = await this.getUpdates();
        await this.processUpdates(updates);
      } catch (error) {
        log(`Ошибка в polling цикле: ${error.message}`, 'error');
        // Небольшая задержка перед повторной попыткой
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
    }
  }

  /**
   * Проверка валидности токена
   */
  async validateToken() {
    try {
      const me = await this.apiRequest('getMe');
      log(`Бот подключен: @${me.username} (${me.first_name})`, 'success');
      return true;
    } catch (error) {
      log(`Ошибка валидации токена: ${error.message}`, 'error');
      return false;
    }
  }
}
