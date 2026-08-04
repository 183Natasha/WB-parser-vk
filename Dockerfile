FROM node:22-alpine3.20

RUN mkdir /app
WORKDIR /app
COPY . /app
RUN npm install
EXPOSE 8080/tcp

CMD [ "node", "vk-bot.js" ]
