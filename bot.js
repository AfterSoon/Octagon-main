const TelegramBot = require('node-telegram-bot-api').default;
const mysql = require('mysql2');
const crypto = require('crypto');

const token = '8700279309:AAERpbQrY_BEP-LHQuFkGKaZVe--GNSSWTY';

const bot = new TelegramBot(token, { polling: true });

// Подключение к БД
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'ITBuddyDB'
});

db.connect((err) => {
    if (err) {
        console.error('Ошибка подключения к БД:', err);
        return;
    }
    console.log(' IT Buddy подключен к базе данных');
});

//  ФУНКЦИИ 

// Генератор пароля
function generatePassword(length = 16) {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+-=';
    let password = '';
    for (let i = 0; i < length; i++) {
        password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
}

// Поиск по FAQ (нечёткий)
function searchFAQ(query, callback) {
    const sql = `SELECT * FROM FAQ WHERE question LIKE ? OR answer LIKE ? LIMIT 5`;
    const search = `%${query}%`;
    db.query(sql, [search, search], (err, results) => {
        if (err || results.length === 0) {
            callback(null);
            return;
        }
        callback(results);
    });
}

// Поиск термина
function searchTerm(term, callback) {
    const sql = `SELECT * FROM Terms WHERE term LIKE ? OR definition LIKE ? LIMIT 3`;
    const search = `%${term}%`;
    db.query(sql, [search, search], (err, results) => {
        if (err || results.length === 0) {
            callback(null);
            return;
        }
        callback(results);
    });
}

// Случайный совет
function getRandomTip(callback) {
    const sql = 'SELECT * FROM Tips ORDER BY RAND() LIMIT 1';
    db.query(sql, (err, results) => {
        if (err || results.length === 0) {
            callback('Совет не найден ');
            return;
        }
        callback(results[0].text);
    });
}

//  КОМАНДЫ 

// /start
bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    const welcomeText = `
 Привет! Я IT Buddy — твой помощник в мире IT!

Я помогу тебе:
✅ Найти ответы на вопросы
✅ Объяснить термины
✅ Сгенерировать пароль
✅ Настроить таймер
✅ Сохранить заметки
✅ Давать советы

Напиши /help чтобы увидеть все команды!
    `.trim();
    bot.sendMessage(chatId, welcomeText);
});

// /help
bot.onText(/\/help/, (msg) => {
    const chatId = msg.chat.id;
    const helpText = `
 Список команд:

🔍 ПОИСК:
/ask <вопрос> - найти ответ в базе знаний
/term <термин> - узнать значение термина
/resources - полезные ресурсы для обучения

🛠️ ИНСТРУМЕНТЫ:
/gen [длина] - сгенерировать пароль (по умолчанию 16)
/savepass <пароль> - сохранить пароль
/mypass - мои сохранённые пароли

📝 ЗАМЕТКИ:
/note <текст> - создать заметку
/notes - список заметок
/delnote <id> - удалить заметку

⏱️ ТАЙМЕР:
/pomodoro [минуты] - таймер Pomodoro (по умолчанию 25)

💡 СОВЕТЫ:
/tip - случайный совет для новичка
    `.trim();
    bot.sendMessage(chatId, helpText);
});

// /ask - поиск по FAQ
bot.onText(/\/ask (.+)/, (msg, match) => {
    const chatId = msg.chat.id;
    const query = match[1];
    
    bot.sendMessage(chatId, '🔍 Ищу ответ...');
    
    searchFAQ(query, (results) => {
        if (!results) {
            bot.sendMessage(chatId, ' Не нашёл ответа. Попробуй переформулировать вопрос или напиши /help');
            return;
        }
        
        let response = `📚 Найдено ${results.length} ответов:\n\n`;
        results.forEach((item, index) => {
            response += `*${index + 1}. ${item.question}*\n[${item.category}]\n${item.answer}\n\n`;
        });
        
        bot.sendMessage(chatId, response, { parse_mode: 'Markdown' });
    });
});

// /term - поиск термина
bot.onText(/\/term (.+)/, (msg, match) => {
    const chatId = msg.chat.id;
    const term = match[1];
    
    searchTerm(term, (results) => {
        if (!results) {
            bot.sendMessage(chatId, ` Термин "${term}" не найден. Попробуй другой!`);
            return;
        }
        
        let response = `📖 Термины по запросу "${term}":\n\n`;
        results.forEach((item) => {
            response += `*${item.term}*\n${item.definition}\n\n`;
        });
        
        bot.sendMessage(chatId, response, { parse_mode: 'Markdown' });
    });
});

// /resources
bot.onText(/\/resources/, (msg) => {
    const chatId = msg.chat.id;
    const sql = 'SELECT * FROM Resources ORDER BY category';
    
    db.query(sql, (err, results) => {
        if (err || results.length === 0) {
            return bot.sendMessage(chatId, 'Ресурсы не найдены');
        }
        
        let response = '🌐 Полезные ресурсы:\n\n';
        let currentCategory = '';
        
        results.forEach((item) => {
            if (item.category !== currentCategory) {
                currentCategory = item.category;
                response += `\n*${currentCategory}:*\n`;
            }
            response += `• ${item.title}: ${item.url}\n`;
        });
        
        bot.sendMessage(chatId, response, { parse_mode: 'Markdown' });
    });
});

// /gen - генератор пароля
bot.onText(/\/gen(?: (\d+))?/, (msg, match) => {
    const chatId = msg.chat.id;
    const length = match[1] ? parseInt(match[1]) : 16;
    
    if (length < 8 || length > 64) {
        return bot.sendMessage(chatId, '⚠️ Длина пароля должна быть от 8 до 64 символов');
    }
    
    const password = generatePassword(length);
    bot.sendMessage(chatId, `🔐 Твой пароль (${length} символов):\n\n\`${password}\``, { parse_mode: 'Markdown' });
});

// /savepass - сохранить пароль
bot.onText(/\/savepass (.+)/, (msg, match) => {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const password = match[1];
    
    const sql = 'INSERT INTO Passwords (user_id, password) VALUES (?, ?)';
    db.query(sql, [userId, password], (err) => {
        if (err) {
            return bot.sendMessage(chatId, '❌ Ошибка сохранения');
        }
        bot.sendMessage(chatId, '✅ Пароль сохранён! Смотри /mypass');
    });
});

// /mypass - мои пароли
bot.onText(/\/mypass/, (msg) => {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    
    const sql = 'SELECT * FROM Passwords WHERE user_id = ? ORDER BY created_at DESC';
    db.query(sql, [userId], (err, results) => {
        if (err || results.length === 0) {
            return bot.sendMessage(chatId, '📭 У тебя нет сохранённых паролей');
        }
        
        let response = ' Твои пароли:\n\n';
        results.forEach((item) => {
            response += `ID ${item.id}: \`${item.password}\`\n`;
        });
        
        bot.sendMessage(chatId, response, { parse_mode: 'Markdown' });
    });
});

// /note - создать заметку
bot.onText(/\/note (.+)/, (msg, match) => {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const text = match[1];
    
    const sql = 'INSERT INTO Notes (user_id, text) VALUES (?, ?)';
    db.query(sql, [userId, text], (err, result) => {
        if (err) {
            return bot.sendMessage(chatId, '❌ Ошибка сохранения');
        }
        bot.sendMessage(chatId, `✅ Заметка сохранена! ID: ${result.insertId}\nСмотри все заметки: /notes`);
    });
});

// /notes - список заметок
bot.onText(/\/notes/, (msg) => {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    
    const sql = 'SELECT * FROM Notes WHERE user_id = ? ORDER BY created_at DESC';
    db.query(sql, [userId], (err, results) => {
        if (err || results.length === 0) {
            return bot.sendMessage(chatId, '📭 У тебя нет заметок');
        }
        
        let response = '📝 Твои заметки:\n\n';
        results.forEach((item) => {
            response += `*ID ${item.id}:* ${item.text}\n`;
        });
        
        bot.sendMessage(chatId, response, { parse_mode: 'Markdown' });
    });
});

// /delnote - удалить заметку
bot.onText(/\/delnote (\d+)/, (msg, match) => {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const noteId = match[1];
    
    const sql = 'DELETE FROM Notes WHERE id = ? AND user_id = ?';
    db.query(sql, [noteId, userId], (err, result) => {
        if (err) {
            return bot.sendMessage(chatId, '❌ Ошибка удаления');
        }
        if (result.affectedRows === 0) {
            return bot.sendMessage(chatId, '⚠️ Заметка не найдена');
        }
        bot.sendMessage(chatId, '✅ Заметка удалена!');
    });
});

// /pomodoro - таймер
bot.onText(/\/pomodoro(?: (\d+))?/, (msg, match) => {
    const chatId = msg.chat.id;
    const minutes = match[1] ? parseInt(match[1]) : 25;
    
    if (minutes < 1 || minutes > 120) {
        return bot.sendMessage(chatId, '⚠️ Время должно быть от 1 до 120 минут');
    }
    
    bot.sendMessage(chatId, `️ Pomodoro таймер запущен на ${minutes} минут! Работай продуктивно! `);
    
    setTimeout(() => {
        bot.sendMessage(chatId, `🎉 Время вышло! Сделай перерыв 5 минут ☕`);
    }, minutes * 60 * 1000);
});

// /tip - случайный совет
bot.onText(/\/tip/, (msg) => {
    const chatId = msg.chat.id;
    getRandomTip((tip) => {
        bot.sendMessage(chatId, `💡 Совет дня:\n\n${tip}`);
    });
});

//  ТАЙМЕР: Совет дня в 9:00 МСК 
function sendDailyTip() {
    console.log(' Отправка ежедневного совета...');
    
    const sql = 'SELECT DISTINCT user_id FROM Notes UNION SELECT DISTINCT user_id FROM Passwords';
    db.query(sql, (err, results) => {
        if (err || results.length === 0) {
            console.log('Нет активных пользователей');
            return;
        }
        
        getRandomTip((tip) => {
            results.forEach((user) => {
                bot.sendMessage(user.user_id, `️ Доброе утро! Вот совет на сегодня:\n\n${tip}`);
            });
        });
    });
}

function getNext9MSK() {
    const now = new Date();
    const next = new Date(now);
    next.setUTCHours(6, 0, 0, 0); // 6:00 UTC = 9:00 МСК
    
    if (now > next) {
        next.setUTCDate(next.getUTCDate() + 1);
    }
    return next;
}

const firstTipRun = getNext9MSK();
const msUntilFirstTip = firstTipRun - new Date();
console.log(`⏰ Первый совет дня будет отправлен в ${firstTipRun.toLocaleString()}`);

setTimeout(() => {
    sendDailyTip();
    setInterval(sendDailyTip, 24 * 60 * 60 * 1000);
}, msUntilFirstTip);

console.log(' IT Buddy запущен!');