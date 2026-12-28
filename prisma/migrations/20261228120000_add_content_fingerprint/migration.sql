ALTER TABLE "ProcessedPost" ADD COLUMN "contentFingerprint" VARCHAR(64);

UPDATE "ProcessedPost"
SET "contentFingerprint" = encode(
  sha256(
    convert_to(
      btrim(regexp_replace(lower("rawContent"), '\s+', ' ', 'g')),
      'UTF8'
    )
  ),
  'hex'
);

ALTER TABLE "ProcessedPost" ALTER COLUMN "contentFingerprint" SET NOT NULL;

CREATE INDEX "ProcessedPost_contentFingerprint_idx" ON "ProcessedPost"("contentFingerprint");
