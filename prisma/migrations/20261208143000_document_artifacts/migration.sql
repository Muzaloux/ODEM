BEGIN;

CREATE TABLE "DocumentArtifact" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "documentId" TEXT NOT NULL REFERENCES "CommercialDocument"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "language" TEXT NOT NULL CHECK ("language" IN ('en', 'fr')),
  "templateVersion" TEXT NOT NULL,
  "sha256" TEXT NOT NULL,
  "pdf" BYTEA NOT NULL,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "DocumentArtifact_documentId_language_key" ON "DocumentArtifact"("documentId", "language");

-- Supabase's public API must never expose archived commercial files.
ALTER TABLE "DocumentArtifact" ENABLE ROW LEVEL SECURITY;

COMMIT;
