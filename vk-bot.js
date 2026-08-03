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

// Полная клавиатура (все кнопки)
function createFullKeyboard() {
  const keyboard = {
    one_time: false,
    buttons: [
      [
        {
          action: {
            type: "text",
            label: "Список",
            payload: JSON.stringify({ command: "list" })
          },
          color: "primary"
        },
        {
          action: {
            type: "text",
            label: "Начать",
            payload: JSON.stringify({ command: "start" })
          },
          color: "positive"
        }
      ],
      [
        {
          action: {
            type: "text",
            label: "Стоп",
            payload: JSON.stringify({ command: "stop" })
          },
          color: "negative"
        }
      ]
    ]
  };
  return JSON.stringify(keyboard);
}

// Только кнопка "Начать"
function createStartKeyboard() {
  const keyboard = {
    one_time: false,
    buttons: [
      [
        {
          action: {
            type: "text",
            label: "Начать",
            payload: JSON.stringify({ command: "start" })
          },
          color: "positive"
        }
      ]
    ]
  };
  return JSON.stringify(keyboard);
}

// Только кнопки "Список" и "Стоп"
function createListStopKeyboard() {
  const keyboard = {
    one_time: false,
    buttons: [
      [
        {
          action: {
            type: "text",
            label: "Список",
            payload: JSON.stringify({ command: "list" })
          },
          color: "primary"
        }
      ],
      [
        {
          action: {
            type: "text",
            label: "Стоп",
            payload: JSON.stringify({ command: "stop" })
          },
          color: "negative"
        }
      ]
    ]
  };
  return JSON.stringify(keyboard);
}

vk.updates.on('message_new', async (context) => {
  if (context.isOutbox) return; //проверка не является ли сообщение сообщением бота
  const userId = context.senderId.toString(); //Id пользователя
  const text = context.text.trim();

  console.log(`📩 Сообщение от ${userId}: ${text}`);


  if (text === '/start' || text === 'start' || text === 'начать' || text === 'Начать') {
    userStates.delete(userId);

    let userName = 'незнакомец';
    try {
      const [user] = await vk.api.users.get({
        user_ids: userId,
        fields: 'first_name'
      });
      if (user && user.first_name) {
        userName = user.first_name;
      }
    } catch (error) {
      console.error('Ошибка получения имени:', error);
    }

    await context.send(
      ` Привет, ${userName}!\n` +
      '📎 Отправьте мне ссылку на товар с Wildberries\n' +
      'В формате: https://www.wildberries.ru/catalog/'
    );

    userStates.set(userId, { step: 'waiting_url' });
    return;
  }

  if (text === '/stop' || text === 'stop' || text === 'стоп' || text === 'Стоп') {
    const state = userStates.get(userId);

    if (state) {
      userStates.delete(userId);
      await context.send(
        '🛑 Отслеживание остановлено.\n\n' +
        'Чтобы начать заново, отправьте /start или нажмите кнопку "Начать"',
        {
          keyboard: createStartKeyboard()
        }
      );
    } else {
      await context.send(
        '❌ У вас нет активных отслеживаний.\n\n' +
        'Чтобы начать, отправьте /start или нажмите кнопку "Начать"',
        {
          keyboard: createStartKeyboard()
        }
      );
    }
    return;
  }

  const state = userStates.get(userId);
  if (!state) {
    await context.send(
      '👋 Привет! Я бот для отслеживания цен на Wildberries.\n\n' +
      'Чтобы начать, отправьте /start или нажмите кнопку "Начать"'
    );
    return;
  }

  //Функция обработки ссылки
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

    let productId;
    try {
      productId = await getProductId(url);
    } catch (error) {
      await context.send(`❌ Ошибка при получении ID товара: ${error.message}`);
      return;
    }

    userStates.set(userId, {
      step: 'waiting_price',
      url: url,
      productId: productId
    });

    await context.send(
      '✅ Ссылка принята!\n\n' +
      `🆔 ID товара: ${productId}\n` +
      `🔗 Товар: ${url}\n\n` +
      '💰 Теперь укажите желаемую цену в рублях\n' +
      'Например: 5000'
    );

  }

  //Функция обработки цены
  async function handlePrice(context, userId, text, url, productId) {
    const price = parseInt(text.replace(/\s/g, ''));
    if (isNaN(price) || price <= 0) {
      await context.send(
        '❌ Пожалуйста, введите корректную цену.\n' +
        'Цена должна быть положительным числом, больше ноля.\n' +
        'Например: 5000')
      return
    }

    await context.send(
      '🎉 Отлично! Данные сохранены:\n\n' +
      `🔗 Товар: ${url}\n` +
      `💰 Желаемая цена: ${price.toLocaleString('ru-RU')} руб.\n\n` +
      `🆔 ID товара: ${productId}\n\n` + 
      '✅ Начинаю отслеживание цены!\n' +
      'Я сообщу, когда цена достигнет желаемой.'
    );

    userStates.delete(userId);

    console.log(`📊 Новое отслеживание для ${userId}: ${url} до ${price} руб.`);
  }


  switch (state.step) {
    case 'waiting_url':
      await handleUrl(context, userId, text);
      break;

    case 'waiting_price':
      await handlePrice(context, userId, text, state.url, state.productId);
      break;

    default:
      userStates.delete(userId);
      await context.send('Давайте начнем сначала!');
  }

  //фукнкция получения id товара
  async function getProductId(url, context) {
    if (!url.includes('/catalog/')) {
      throw new Error('URL не содержит раздел /catalog/');
    }

    let arr = url.split('/')
    const catalogIndex = arr.indexOf('catalog');

    if (!arr[catalogIndex + 1]) {
      throw new Error('Неправильная структура URL, нет элемента после /catalog/');
    }

    let idProduct = arr[catalogIndex + 1]
    
    console.log('Найденный ID:', idProduct);

    if (!/^\d+$/.test(idProduct)) {
      const errorMsg = 'ID продукта должен содержать только цифры';
      console.error(errorMsg);
      throw new Error(errorMsg);
    }

    if (idProduct.length < 1) {
      throw new Error('Короткий ID-продукта');
    }

    return idProduct
  }

})



// Запуск бота
vk.updates.start().then(() => {
  console.log('ВКонтакте бот запущен');
}).catch(err => {
  console.error('❌ Ошибка запуска:', err.message);
});