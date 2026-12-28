import express from "express";
import { createApp, type AppConfig } from "../../src/app.js";
import { openDatabase } from "../../src/db.js";
import { createLogger } from "../../src/logger.js";
import { FakeClock, FakeMailer, KNOWN } from "../helpers.js";

const port = Number(process.env.E2E_PORT ?? 3210);
const appUrl = `http://127.0.0.1:${port}`;
const db = openDatabase(":memory:");
const clock = new FakeClock();
const mailer = new FakeMailer();

db.prepare("INSERT INTO users (email, created_at) VALUES (?, ?)").run(KNOWN, clock.now());

const config: AppConfig = {
  appUrl,
  otpSecret: "test-secret-test-secret-test-secret-1234",
  autoSignup: false,
  trustProxy: false,
  secureCookies: false,
};

const server = express();

server.get("/test/last-email", (_req, res) => {
  if (mailer.sent.length === 0) {
    res.status(404).json({ error: "no email sent" });
    return;
  }
  res.json(mailer.last());
});

server.post("/test/reset", (_req, res) => {
  db.prepare("DELETE FROM login_challenges").run();
  db.prepare("DELETE FROM sessions").run();
  db.prepare("DELETE FROM rate_limits").run();
  mailer.sent = [];
  res.status(204).end();
});

server.use(createApp({ config, db, mailer, clock, logger: createLogger(), minResponseMs: 0 }));

server.listen(port, "127.0.0.1", () => {
  console.log(`E2E test server listening on ${appUrl}`);
});
