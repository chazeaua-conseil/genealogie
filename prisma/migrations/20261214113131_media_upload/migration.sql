-- AlterTable
ALTER TABLE "Media" ADD COLUMN     "hasPreview" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "height" INTEGER,
ADD COLUMN     "storageKey" TEXT,
ADD COLUMN     "width" INTEGER;
