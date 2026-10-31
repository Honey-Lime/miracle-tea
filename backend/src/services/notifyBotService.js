/**
 * Клиент общего бота уведомлений (notify-bot).
 *
 * Сайт подключается по WebSocket, отправляет события (заказ, сообщение чата),
 * получает ответы мастера из Telegram и складывает их в чат как сообщения admin.
 *
 * Настройки берутся из backend/.env:
 *   NOTIFY_BOT_URL=ws://notify-bot:7101/ws
 *   NOTIFY_TOKEN=<общий секрет, тот же что в notify-bot>
 */

const WebSocket = require("ws");

const URL = process.env.NOTIFY_BOT_URL || "ws://notify-bot:7101/ws";
const TOKEN = process.env.NOTIFY_TOKEN || "";

let ws = null;
let ready = false;
let reconnectTimer = null;
const queue = [];

const Chat = require("../models/Chat");

function connect() {
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  if (!TOKEN) {
    console.warn("[notify-bot] NOTIFY_TOKEN не задан — уведомления в Telegram отключены");
    return;
  }
  ws = new WebSocket(URL);

  ws.on("open", () => {
    ws.send(JSON.stringify({ type: "auth", site: "tea", token: TOKEN }));
  });

  ws.on("message", async (raw) => {
    let data;
    try { data = JSON.parse(raw.toString()); } catch { return; }

    if (data.type === "auth_ok") {
      ready = true;
      console.log("[notify-bot] подключено, уведомления в Telegram активны");
      while (queue.length && ws.readyState === WebSocket.OPEN) {
        ws.send(queue.shift());
      }
    } else if (data.type === "reply" && data.kind === "chat") {
      // Мастер ответил из Telegram — кладём сообщение в чат от имени admin
      try {
        const chatId = data.target && data.target.key;
        const chat = await Chat.findById(chatId);
        if (!chat) return;
        chat.messages.push({
          sender: "admin",
          text: String(data.text || "").slice(0, 2000),
          photos: [],
          readByUser: false,
          readByAdmin: true,
        });
        await chat.save();
        console.log(`[notify-bot] ответ мастера из Telegram добавлен в чат ${chatId}`);
      } catch (err) {
        console.error("[notify-bot] ошибка сохранения ответа:", err.message);
      }
    }
  });

  ws.on("close", () => {
    ready = false;
    if (!reconnectTimer) {
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, 5000);
    }
  });
  ws.on("error", () => {});
}

function send(payload) {
  const raw = JSON.stringify(payload);
  if (ready && ws && ws.readyState === WebSocket.OPEN) {
    ws.send(raw);
  } else {
    queue.push(raw);
    connect();
  }
}

connect();

/** Уведомление о новом заказе */
function notifyOrder(text) {
  send({ type: "order", key: `order:${Date.now()}`, text });
}

/** Сообщение пользователя в чате */
function notifyChat({ chatId, name, text }) {
  send({ type: "chat", key: String(chatId), name, text });
}

module.exports = { notifyOrder, notifyChat };
