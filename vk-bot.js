require('dotenv').config();
const wbStealthClient = require('./wb-stealth-client');
// @ts-check
const WbStealthClient = require('./wb-stealth-client');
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
    one_time: true,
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

// Только кнопкa"Стоп"
function createStopKeyboard() {
  const keyboard = {
    one_time: true,
    buttons: [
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


//priceChecer
const priceChecker = {
  intervals: new Map(),
  trackings: new Map(),

  startTracking: async (userId, url, userPrice, context) => {
    try {
      priceChecker.stopTracking(userId);
      priceChecker.trackings.set(userId, { url, userPrice, context, userId });

      const checkPriceAndNotify = async () => {
        const trackings = priceChecker.trackings.get(userId);
        if (!trackings) return

        const currentPrice = await checkPrice(trackings.url, trackings.context, trackings.userId);
        if (currentPrice !== null) {
          if (currentPrice <= trackings.userPrice) {
            await context.send(`🎉 Цель достигнута! Текущая цена: ${currentPrice.toLocaleString('ru-RU')} руб.\n` +
              `Отслеживание автоматически остановлено.`,
              {
                keyboard: createStartKeyboard()
              });

            priceChecker.stopTracking(userId);
            return
          }
        }
        if (priceChecker.intervals.has(userId)) {
          const time = (0.1 + Math.random() * 59.1).toFixed(3);
          console.log(`Следующая проверка через ${time} минут (чат ${userId})`);

          setTimeout(
            () => checkPriceAndNotify(),
            time * 60 * 1000
          );

          priceChecker.intervals.set(userId, time);
        }

      }
      const initialTime = (0.1 + Math.random() * 59.1).toFixed(3);
      priceChecker.intervals.set(userId, initialTime);

      await checkPriceAndNotify();
      console.log(`✅ Произведена первая проверка для пользователя ${userId}`);

    } catch (error) {
      console.error(`Ошибка при проверке цены для чата ${userId}:`, error);
      return await context.send(`Ошибка при проверке цены для чата ${userId}:`, error)
    }




  },

  stopTracking: (userId) => {
    if (priceChecker.intervals.has(userId)) {
      clearTimeout(priceChecker.intervals.get(userId))
      priceChecker.intervals.delete(userId)
    }
    if (priceChecker.trackings.has(userId)) {
      priceChecker.trackings.delete(userId)
    }

  }
}

//фукнкция получения id товара
async function getProductId(url) {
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

async function getPrice(productId) {
  try {
    //let userUrl = `https://card.wb.ru/cards/v4/detail?appType=1&curr=rub&dest=123585948&spp=30&hide_dtype=13&ab_testing=false&lang=ru&nm=${productId}`

    // let userUrl = `http://127.0.0.1:8000/api/data?nm=${productId}`

    // wbclient.getCardDetail(productId)

    // const response = await fetch(userUrl, {
    //   method: 'GET', // Optional, defaults to GET
    //   headers: {
    //     'Accept': 'application/json',
    //     'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'
    //   }
    // });
    // const data = await response.json();
    // console.log(response)
    const data = await wbStealthClient.getCardDetail(productId);

    let price = data.products[0].sizes[0].price.product / 100
    console.log(price)

    return (price)

  }
  catch (error) {
    console.error(`Error: ${error.message}`)
    throw error
  }
}

async function checkPrice(url, context, userId) {

  try {
    const productId = await getProductId(url);

    let currentPrice = await getPrice(productId);
    const discountedPrice = Math.trunc(currentPrice * 0.98);


    // context.send(`Текущая цена: ${discountedPrice.toLocaleString('ru-RU')} руб.`);
    return discountedPrice;

  } catch (error) {
    console.error('Не удалось проверить цену:', error);
    // Унифицированная обработка ошибок только здесь
    if (context) {
      if (error.message.includes('ID продукта должен содержать только цифры')) {
        await context.send(`❌ Ошибка: ${error.message}, {
    }`);
      } else if (error.message.includes('Товар не найден', {
        keyboard: createStartKeyboard()
      })) {
        await context.send('❌ Товар не найден или недоступен', {
          keyboard: createStartKeyboard()
        });
      } else {
        await context.send('❌ Не удалось проверить цену товара', {
          keyboard: createStartKeyboard()
        });
      }

      priceChecker.stopTracking(userId);
      await context.send('Отслеживание автоматически остановлено');
    }
    return null;

  }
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

  if (text === '/list' || text === 'list' || text === 'список' || text === 'Список') {
    try {
      const tracking = priceChecker.trackings.get(userId);

      if (!tracking) {
        await context.send(
          '❌ У вас нет активных отслеживаний.\n\n' +
          'Чтобы начать, отправьте /start или нажмите кнопку "Начать"',
          {
            keyboard: createStartKeyboard()
          }
        );
        return;
      }

      let productId = await getProductId(tracking.url);
      let currentPrice = await getPrice(productId);
      const discountedPrice = Math.trunc(currentPrice * 0.98);


      await context.send(
        '📌 Активное отслеживание:\n\n' +
        `🔗 Товар: ${tracking.url}\n` +
        `💰 Текущая цена: ${discountedPrice.toLocaleString('ru-RU')} руб.\n` +
        `🎯 Желаемая цена: ${tracking.userPrice.toLocaleString('ru-RU')} руб.\n\n`,
        {
          keyboard: createListStopKeyboard()
        }
      );

    } catch (error) {
      console.error('Ошибка в /list:', error);
      await context.send(
        '❌ Не удалось получить информацию об отслеживании.\n' +
        'Попробуйте позже.',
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
      // `🆔 ID товара: ${productId}\n` +
      `🔗 Товар: ${url}\n\n` +
      '💰 Теперь укажите желаемую цену в рублях\n' +
      'Например: 5000',
      {
        keyboard: createStopKeyboard()
      }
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

    let currentPrice = await checkPrice(url, context, userId);
    if (currentPrice === null) {
      return; // Ошибка уже обработана в checkPrice
    }

    await context.send(
      '🎉 Отлично! Данные сохранены:\n\n' +
      `🔗 Товар: ${url}\n` +
      `💰 Желаемая цена: ${price.toLocaleString('ru-RU')} руб.\n` +
      `📊 Текущая цена: ${currentPrice.toLocaleString('ru-RU')} руб.\n\n` +
      // `🆔 ID товара: ${productId}\n\n` +
      '✅ Начинаю отслеживание цены!\n' +
      'Я сообщу, когда цена достигнет желаемой.',
      {
        keyboard: createListStopKeyboard() // "Список" и "Стоп"
      }
    );

    userStates.delete(userId);

    console.log(`📊 Новое отслеживание для ${userId}: ${url} до ${price} руб.`);
    await priceChecker.startTracking(userId, url, price, context);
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





})



// Запуск бота
vk.updates.start().then(() => {
  console.log('ВКонтакте бот запущен');
}).catch(err => {
  console.error('❌ Ошибка запуска:', err.message);
});