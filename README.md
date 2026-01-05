# 🔍 Web Page Monitor

Production-ready система мониторинга изменений веб-страниц с уведомлениями через Telegram-бот.

## 📋 Возможности

- ✅ Мониторинг изменений веб-страниц через headless браузер (Playwright)
- ✅ Уведомления через Telegram бота
- ✅ Автоматическая регистрация пользователей бота
- ✅ Поддержка CSS селекторов для мониторинга части страницы
- ✅ SHA256 хеширование для определения изменений
- ✅ Надежная обработка ошибок
- ✅ Graceful shutdown
- ✅ Production-ready код

## 🚀 Установка

### 1. Клонирование и установка зависимостей

```bash
# Установка зависимостей
npm install

# Установка браузеров Playwright
npx playwright install chromium
```

### 2. Создание Telegram бота

1. Откройте Telegram и найдите [@BotFather](https://t.me/BotFather)
2. Отправьте команду `/newbot`
3. Следуйте инструкциям для создания бота
4. Скопируйте токен бота (формат: `123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11`)

### 3. Настройка конфигурации

```bash
# Скопируйте пример конфигурации
cp .env.example .env

# Отредактируйте .env файл
# Укажите свои значения для:
# - MONITOR_URL (URL страницы для мониторинга)
# - TELEGRAM_BOT_TOKEN (токен вашего бота)
# - CHECK_INTERVAL_MS (интервал проверки)
```

Пример `.env` файла:

```env
MONITOR_URL=https://example.com
CHECK_INTERVAL_MS=60000
TELEGRAM_BOT_TOKEN=ваш_токен_бота
STATE_FILE=./state.json
PAGE_WAIT_MS=2000
SELECTOR=
CHATS_FILE=./chats.json
```

## 📖 Использование

### Запуск приложения

```bash
# Обычный запуск
npm start

# Запуск в режиме разработки (с автоперезагрузкой)
npm run dev
```

### Подписка на уведомления

1. Найдите вашего бота в Telegram
2. Отправьте боту любое сообщение (например, `/start` или `Привет`)
3. Бот автоматически добавит ваш chat_id в список подписчиков
4. Вы будете получать уведомления при изменении страницы

### Формат уведомления

```
⚠️ Обнаружено изменение на странице:
https://example.com
Время: 2026-01-05T12:30:45.123Z
```

## ⚙️ Конфигурация

### Переменные окружения

| Переменная | Обязательная | Описание | Пример |
|------------|--------------|----------|--------|
| `MONITOR_URL` | ✅ | URL страницы для мониторинга | `https://example.com` |
| `CHECK_INTERVAL_MS` | ✅ | Интервал проверки (мс) | `60000` (1 минута) |
| `TELEGRAM_BOT_TOKEN` | ✅ | Токен Telegram бота | `123456:ABC-DEF...` |
| `STATE_FILE` | ❌ | Путь к файлу состояния | `./state.json` |
| `PAGE_WAIT_MS` | ❌ | Задержка после загрузки (мс) | `2000` |
| `SELECTOR` | ❌ | CSS селектор элемента | `#main-content` |
| `CHATS_FILE` | ❌ | Файл для хранения chat_id | `./chats.json` |

### Использование CSS селектора

Если вы хотите отслеживать только определённую часть страницы:

```env
# Мониторинг конкретного элемента
SELECTOR=#main-content

# Или
SELECTOR=.article-body

# Если не указан - используется весь body
SELECTOR=
```

## 📁 Структура проекта

```
wsp2-monitor/
├── index.js          # Главный файл приложения
├── monitor.js        # Логика мониторинга страницы
├── telegram.js       # Логика Telegram бота
├── utils.js          # Утилиты (hash, normalize)
├── package.json      # Зависимости
├── .env              # Конфигурация (создайте сами)
├── .env.example      # Пример конфигурации
├── state.json        # Файл состояния (создаётся автоматически)
└── README.md         # Документация
```

## 🖥️ Запуск на VPS

### Установка на Ubuntu/Debian

```bash
# 1. Установка Node.js (версия 18 или выше)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 2. Установка зависимостей для Playwright
sudo npx playwright install-deps chromium

# 3. Клонирование проекта
git clone <ваш-репозиторий>
cd wsp2-monitor

# 4. Установка зависимостей
npm install
npx playwright install chromium

# 5. Настройка .env
cp .env.example .env
nano .env  # Отредактируйте конфигурацию

# 6. Запуск
npm start
```

### Запуск как системного сервиса (systemd)

Создайте файл `/etc/systemd/system/page-monitor.service`:

```ini
[Unit]
Description=Web Page Monitor
After=network.target

[Service]
Type=simple
User=your-user
WorkingDirectory=/path/to/wsp2-monitor
Environment=NODE_ENV=production
ExecStart=/usr/bin/node index.js
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Запуск сервиса:

```bash
# Перезагрузка конфигурации systemd
sudo systemctl daemon-reload

# Запуск сервиса
sudo systemctl start page-monitor

# Автозапуск при загрузке системы
sudo systemctl enable page-monitor

# Проверка статуса
sudo systemctl status page-monitor

# Просмотр логов
sudo journalctl -u page-monitor -f
```

### Использование PM2 (альтернатива)

```bash
# Установка PM2
npm install -g pm2

# Запуск приложения
pm2 start index.js --name page-monitor

# Автозапуск при перезагрузке
pm2 startup
pm2 save

# Управление
pm2 status           # Статус
pm2 logs page-monitor # Логи
pm2 restart page-monitor # Перезапуск
pm2 stop page-monitor    # Остановка
```

## 🔧 Troubleshooting

### Ошибка: "Браузер не запускается"

```bash
# Установите недостающие зависимости
sudo npx playwright install-deps chromium
```

### Ошибка: "TELEGRAM_BOT_TOKEN is not defined"

Проверьте, что файл `.env` создан и содержит корректные значения.

### Браузер требует много памяти

Уменьшите частоту проверок или добавьте swap память на VPS:

```bash
# Создание swap файла (2GB)
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
```

## 📝 Лицензия

MIT

## 🤝 Поддержка

При возникновении проблем создайте issue в репозитории проекта.

---

**Внимание:** Не публикуйте файл `.env` с реальными токенами в публичные репозитории!
