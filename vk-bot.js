const { VK } = require('vk-io');

// Замените на ваш токен
const vk = new VK({
    token: 'vk1.a.jDWSbGIz6IOJnVJzNPWQZZ1n9H4nZyF95ctM0ga7xBrUM5qim7bVXaV6ptAHznVwYhIyK-n0PD05leKU-t-JXzDMX3CDXk71l7sLX_S2Ccc9VSWSIWnb1ML8QD8tJgxp-bKKmUiBQrRDWCikfot2CgKeG4yxSaby_f02aPx9aIPYTTtmxJ70qWr5o3nccmdxhP2QHXoADzv8fy5KiVorWQ',
});

// Обработчик текстовых сообщений
vk.updates.on('message_new', async (context) => {
  if (context.isOutbox) return;

  await context.send(`Вы сказали: "${context.text}"`);
});

// Запуск бота
vk.updates.start().then(() => {
  console.log('ВКонтакте бот запущен');
});