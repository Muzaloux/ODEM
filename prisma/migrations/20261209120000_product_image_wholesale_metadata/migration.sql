BEGIN;

ALTER TABLE "ProductImage"
  ADD COLUMN "packagingId" TEXT,
  ADD COLUMN "originalStorageKey" TEXT,
  ADD COLUMN "originalFileSize" INTEGER,
  ADD COLUMN "imageType" TEXT NOT NULL DEFAULT 'INDIVIDUAL_PRODUCT',
  ADD COLUMN "sourceUrl" TEXT,
  ADD COLUMN "reuseStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED',
  ADD COLUMN "verifiedAt" TIMESTAMP(3);

ALTER TABLE "ProductImage"
  ADD CONSTRAINT "ProductImage_packagingId_fkey"
  FOREIGN KEY ("packagingId") REFERENCES "ProductPackaging"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "ProductImage_packagingId_idx" ON "ProductImage"("packagingId");
CREATE INDEX "ProductImage_imageType_reuseStatus_idx" ON "ProductImage"("imageType", "reuseStatus");

COMMIT;
