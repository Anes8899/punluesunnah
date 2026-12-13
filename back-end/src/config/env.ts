import { existsSync } from "node:fs";

// Loads back-end/.env (copy .env.example) into process.env with Node's own loader. app.ts imports this first:
// other modules read process.env as soon as they are imported. Variables already set in the shell win.
if (existsSync(".env")) process.loadEnvFile(".env");
