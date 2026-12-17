-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "aiStatus" TEXT NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "aiSummary" TEXT,
ADD COLUMN     "category" TEXT,
ADD COLUMN     "department" TEXT,
ADD COLUMN     "sentiment" TEXT;
