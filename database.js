import pg from 'pg';
import { log } from './utils.js';

const { Pool } = pg;

/**
 * Класс для работы с PostgreSQL базой данных
 */
export class Database {
  constructor(config) {
    this.pool = new Pool({
      host: config.host,
      port: config.port,
      database: config.database,
      user: config.user,
      password: config.password,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });

    this.pool.on('error', (err) => {
      log(`Неожиданная ошибка подключения к БД: ${err.message}`, 'error');
    });
  }

  /**
   * Инициализация базы данных и создание таблиц
   */
  async initialize() {
    const client = await this.pool.connect();
    try {
      log('Инициализация базы данных...', 'info');

      // Создание таблицы пользователей
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          chat_id BIGINT UNIQUE NOT NULL,
          tg_id BIGINT UNIQUE NOT NULL,
          username VARCHAR(255),
          first_name VARCHAR(255),
          last_name VARCHAR(255),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Создание индексов
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_users_chat_id ON users(chat_id)
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_users_tg_id ON users(tg_id)
      `);

      log('База данных успешно инициализирована', 'success');
    } catch (error) {
      log(`Ошибка инициализации БД: ${error.message}`, 'error');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Сохранение или обновление пользователя
   * @param {Object} userData - Данные пользователя
   * @param {number} userData.chatId - ID чата
   * @param {number} userData.tgId - Telegram ID пользователя
   * @param {string} userData.username - Username пользователя
   * @param {string} userData.firstName - Имя
   * @param {string} userData.lastName - Фамилия
   * @returns {Promise<Object>} - Сохранённый пользователь
   */
  async saveUser(userData) {
    const client = await this.pool.connect();
    try {
      const query = `
        INSERT INTO users (chat_id, tg_id, username, first_name, last_name, updated_at)
        VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
        ON CONFLICT (chat_id) 
        DO UPDATE SET 
          username = EXCLUDED.username,
          first_name = EXCLUDED.first_name,
          last_name = EXCLUDED.last_name,
          updated_at = CURRENT_TIMESTAMP
        RETURNING *
      `;

      const values = [
        userData.chatId,
        userData.tgId,
        userData.username || null,
        userData.firstName || null,
        userData.lastName || null
      ];

      const result = await client.query(query, values);
      log(`Пользователь сохранён: chat_id=${userData.chatId}, username=${userData.username || 'N/A'}`, 'success');
      return result.rows[0];
    } catch (error) {
      log(`Ошибка сохранения пользователя: ${error.message}`, 'error');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Получение пользователя по chat_id
   * @param {number} chatId - ID чата
   * @returns {Promise<Object|null>} - Пользователь или null
   */
  async getUserByChatId(chatId) {
    const client = await this.pool.connect();
    try {
      const result = await client.query(
        'SELECT * FROM users WHERE chat_id = $1',
        [chatId]
      );
      return result.rows[0] || null;
    } catch (error) {
      log(`Ошибка получения пользователя: ${error.message}`, 'error');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Получение всех chat_id для рассылки уведомлений
   * @returns {Promise<Array<number>>} - Массив chat_id
   */
  async getAllChatIds() {
    const client = await this.pool.connect();
    try {
      const result = await client.query('SELECT chat_id FROM users ORDER BY created_at');
      return result.rows.map(row => row.chat_id);
    } catch (error) {
      log(`Ошибка получения списка чатов: ${error.message}`, 'error');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Получение статистики пользователей
   * @returns {Promise<Object>} - Статистика
   */
  async getUserStats() {
    const client = await this.pool.connect();
    try {
      const result = await client.query(`
        SELECT 
          COUNT(*) as total_users,
          COUNT(username) as users_with_username,
          MIN(created_at) as first_user_date,
          MAX(created_at) as last_user_date
        FROM users
      `);
      return result.rows[0];
    } catch (error) {
      log(`Ошибка получения статистики: ${error.message}`, 'error');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Проверка подключения к базе данных
   * @returns {Promise<boolean>}
   */
  async testConnection() {
    const client = await this.pool.connect();
    try {
      await client.query('SELECT NOW()');
      log('Подключение к PostgreSQL успешно', 'success');
      return true;
    } catch (error) {
      log(`Ошибка подключения к PostgreSQL: ${error.message}`, 'error');
      return false;
    } finally {
      client.release();
    }
  }

  /**
   * Закрытие пула подключений
   */
  async close() {
    await this.pool.end();
    log('Подключение к БД закрыто', 'info');
  }
}
