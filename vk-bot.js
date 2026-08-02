require('dotenv').config();
const { VK } = require('vk-io');

if (!process.env.VK_TOKEN) {
  console.error('❌ Ошибка: VK_TOKEN не найден в .env файле');
}

const vk = new VK({
  token: process.env.VK_TOKEN
});

// Хранилище состояний пользователей
// Ключ: ID пользователя, Значение: { step: 'waiting_url' | 'waiting_price', url: string }
const userStates = new Map();
vk.updates.on('message_new', async (context) => {
  if (context.isOutbox) return; //проверка не является ли сообщение сообщением бота
  const userId = context.senderId.toString(); //Id пользователя
  const text = context.text.trim();

  console.log(`📩 Сообщение от ${userId}: ${text}`);

  const state = userStates.get(userId);
  if (!state) {
    let userName = 'незнакомец';

    try {
      const [user] = await vk.api.users.get(
        {
          user_ids: userId,
          fields: 'first_name'
        }
      )

      if (user && user.first_name) {
        userName = user.first_name;
      }

      console.log(`Имя пользователя ${userName}`)

    } catch (error) {
      console.error('Ошибка получения имени:', error);
    }

    await context.send(
      `👋 Привет, ${userName}! Я бот для отслеживания цен на Wildberries.\n\n` +
      '📎 Отправьте мне ссылку на товар с Wildberries\n' +
      'В формате: https://www.wildberries.ru/catalog/'
    );

    userStates.set(userId, { step: 'waiting_url' });
    return;
  }

  async function handleUrl(context, userId, text) {
    const urlMatch = text.match(/(https?:\/\/[^\s]+)/)
    if (!urlMatch) {
      await context.send(
        '❌ Это не похоже на ссылку.\n' +
        'Пожалуйста, отправьте ссылку, начинающуюся с http:// или https://'
      );
      return;
    }
    let url = urlMatch[0];

    if (!url.includes('wildberries.ru')) {
      await context.send(
        '❌ Это не ссылка на Wildberries.\n' +
        'Пожалуйста, отправьте ссылку с wildberries.ru'
      );

      return;
    }

    if (!url.includes('wildberries.ru/catalog/')) {
      await context.send('❌ Это не ссылка на товар.\n' +
        'Ссылка должна содержать /catalog/\n' +
        'Пример: https://www.wildberries.ru/catalog/****/detail.aspx'
      );
      return;
    }

    userStates.set(userId, {
      step: 'waiting_price',
      url: url
    })

    await context.send('✅ Ссылка принята!\n\n' +
      `🔗 Товар: ${url}\n\n` +
      '💰 Теперь укажите желаемую цену в рублях\n' +
      'Например: 5000')
  }

  async function handlePrice(context, userId, text, url) {
    const price = parseInt(text.replace(/\s/g, '')); 
    if (isNaN(price) || price<=0){
      await context.send(
        '❌ Пожалуйста, введите корректную цену.\n' +
        'Цена должна быть положительным числом, больше ноля.\n' +
        'Например: 5000')
        return
    }

  }


  switch (state.step) {
    case 'waiting_url':
      await handleUrl(context, userId, text);
      break;

    case 'waiting_price':
      await handlePrice(context, userId, text, state.url);
      break;

    default:
      userStates.delete(userId);
      await context.send('Давайте начнем сначала!');
  }

})


// Запуск бота
vk.updates.start().then(() => {
  console.log('ВКонтакте бот запущен');
}).catch(err => {
  console.error('❌ Ошибка запуска:', err.message);
});