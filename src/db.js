import fs from "node:fs";
import path from "node:path";
import { open } from "sqlite";
import sqlite3 from "sqlite3";

const DATA_DIR = path.resolve("data");
const DB_PATH = path.join(DATA_DIR, "issues.db");

export async function openDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = await open({
    filename: DB_PATH,
    driver: sqlite3.Database,
  });

  await db.exec(`
    CREATE TABLE IF NOT EXISTS issues (
      repo TEXT NOT NULL,
      id INTEGER NOT NULL,
      title TEXT NOT NULL,
      body TEXT,
      html_url TEXT NOT NULL,
      created_at TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      PRIMARY KEY (repo, id)
    );
  `);

  return db;
}
