-- CreateEnum
CREATE TYPE "DatePrecision" AS ENUM ('YEAR', 'MONTH', 'DAY');

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "datePrecision" "DatePrecision" NOT NULL DEFAULT 'DAY';
