import { existsSync } from "node:fs";
import { thehotelOrmConfig } from "@gahyki/thehotel/prisma-config";
import { definePrismaConfig } from "prisma/config";

// The CLI reads DATABASE_URL from the shell, else from .env (the shell wins).
if (existsSync(".env")) process.loadEnvFile(".env");

// TheHotel's contract and migrations are this app's schema; it changes only by moving the pin.
export default definePrismaConfig({
  orm: thehotelOrmConfig({ connection: process.env.DATABASE_URL }),
});
