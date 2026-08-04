const https = require('https');
const zlib = require('zlib');

class WbStealthClient {
    constructor() {
        this.browserCiphers = [
            'TLS_AES_256_GCM_SHA384',
            'TLS_CHACHA20_POLY1305_SHA256',
            'TLS_AES_128_GCM_SHA256',
            'ECDHE-ECDSA-AES128-GCM-SHA256',
            'ECDHE-RSA-AES128-GCM-SHA256',
            'ECDHE-ECDSA-AES256-GCM-SHA384',
            'ECDHE-RSA-AES256-GCM-SHA384',
            'ECDHE-ECDSA-CHACHA20-POLY1305',
            'ECDHE-RSA-CHACHA20-POLY1305'
        ].join(':');

        this.agent = new https.Agent({
            ciphers: this.browserCiphers
        });

        // Базовые заголовки браузера
        this.headers = {
            'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
            'accept-encoding': 'gzip, deflate, br',
            'accept-language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        };
    }

    /**
     * Получает детали товара по его ID (nm)
     * @param {number|string} itemId - ID товара (номенклатура)
     * @param {number|string} [dest=123585948] - ID пункта назначения (гео-привязка)
     * @returns {Promise<Object>} - Готовый объект, пригодный для JSON.stringify()
     */
    getCardDetail(itemId, dest = 123585948) {
        return new Promise((resolve, reject) => {
            const url = `https://card.wb.ru/cards/v4/detail?dest=${dest}&nm=${itemId}`;

            const options = {
                method: 'GET',
                agent: this.agent,
                headers: this.headers
            };

            const req = https.request(url, options, (res) => {
                let chunks = [];

                res.on('data', (chunk) => chunks.push(chunk));

                res.on('end', () => {
                    const rawData = Buffer.concat(chunks);
                    const encoding = res.headers['content-encoding'];
                    let textResult;

                    try {
                        // Декомпрессия ответа
                        if (encoding === 'gzip') {
                            textResult = zlib.gunzipSync(rawData).toString('utf8');
                        } else if (encoding === 'deflate') {
                            textResult = zlib.inflateSync(rawData).toString('utf8');
                        } else if (encoding === 'br') {
                            textResult = zlib.brotliDecompressSync(rawData).toString('utf8');
                        } else {
                            textResult = rawData.toString('utf8');
                        }

                        // Парсим в объект (готов к сериализации)
                        const jsonObject = JSON.parse(textResult);
                        resolve(jsonObject);

                    } catch (error) {
                        reject(new Error(`Ошибка обработки данных: ${error.message}`));
                    }
                });
            });

            req.on('error', (error) => {
                reject(new Error(`Ошибка сети: ${error.message}`));
            });

            req.end();
        });
    }
}

module.exports = new WbStealthClient(); 