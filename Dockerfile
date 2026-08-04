FROM node:22-alpine3.20

RUN mkdir /app
WORKDIR /app
COPY . /app
RUN npm install
EXPOSE 8125/udp 8092/udp 8094

CMD [ "node", "vk-bot.js" ]
