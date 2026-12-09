-- AlterTable
ALTER TABLE "InventoryMovement" ADD COLUMN "locationId" TEXT,
ADD COLUMN "locationName" TEXT;

-- CreateIndex
CREATE INDEX "InventoryMovement_shopId_locationId_idx" ON "InventoryMovement"("shopId", "locationId");
