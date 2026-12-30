/**
 * Stand-in for the mail server during E2E runs, so no mail leaves the machine.
 *
 * It refuses every address except those at MAILBOX_DOMAIN. A refused email fails at once
 * and is logged as FAILED in EmailLog, which most specs rely on. An accepted one is stored
 * as a file; mailsTo() in e2e/mailbox.ts reads it.
 */
import { mkdirSync, rmSync, writeFileSync } from "fs";
import net from "net";
import { join } from "path";
import { E2E_SMTP_PORT } from "./env";
import { MAIL_DIR, MAILBOX_DOMAIN, type StoredMail } from "./mailbox";

let received = 0;

function store(mail: StoredMail) {
  writeFileSync(join(MAIL_DIR, `${String(++received).padStart(5, "0")}.json`), JSON.stringify(mail));
}

/** As much SMTP as nodemailer needs */
function talk(socket: net.Socket) {
  let buffer = "";
  let to = "";
  let inData = false;
  const say = (line: string) => socket.write(`${line}\r\n`);

  function handle(line: string) {
    const command = line.slice(0, 4).toUpperCase();
    if (command === "RCPT") {
      to = /<([^>]*)>/.exec(line)?.[1] ?? "";
      say(to.endsWith(MAILBOX_DOMAIN) ? "250 OK" : "550 No such mailbox");
    } else if (command === "DATA") {
      inData = true;
      say("354 Go ahead");
    } else if (command === "QUIT") socket.end("221 Bye\r\n");
    else say("250 OK");
  }

  socket.setEncoding("latin1");
  socket.on("error", () => socket.destroy());
  socket.on("data", (chunk: string) => {
    buffer += chunk;
    for (;;) {
      const end = buffer.indexOf(inData ? "\r\n.\r\n" : "\r\n");
      if (end < 0) return;
      const text = buffer.slice(0, end);
      buffer = buffer.slice(end + (inData ? 5 : 2));
      if (inData) {
        inData = false;
        store({ to, raw: text.replace(/^\.\./gm, ".") });
        say("250 Stored");
      } else handle(text);
    }
  });
  say("220 sink");
}

export default async function globalSetup() {
  rmSync(MAIL_DIR, { recursive: true, force: true });
  mkdirSync(MAIL_DIR, { recursive: true });
  const server = net.createServer(talk);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(E2E_SMTP_PORT, "127.0.0.1", resolve);
  });
  return () => new Promise<void>((resolve) => server.close(() => resolve()));
}
