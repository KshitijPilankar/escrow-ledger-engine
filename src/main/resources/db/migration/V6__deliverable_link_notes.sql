-- A delivery may be a file, a link, or both. Notes are optional.
ALTER TABLE deliverables
  ADD COLUMN deliverable_url  VARCHAR(500) NULL,
  ADD COLUMN submission_notes TEXT NULL,
  MODIFY COLUMN file_name    VARCHAR(255) NULL,
  MODIFY COLUMN content_type VARCHAR(100) NULL,
  MODIFY COLUMN size_bytes   INT NULL,
  MODIFY COLUMN sha256       BINARY(32) NULL,
  MODIFY COLUMN content      MEDIUMBLOB NULL,
  -- The five file columns are all set or all empty.
  ADD CONSTRAINT ck_deliverable_file CHECK (
    (content IS NULL) = (file_name IS NULL) AND
    (content IS NULL) = (content_type IS NULL) AND
    (content IS NULL) = (size_bytes IS NULL) AND
    (content IS NULL) = (sha256 IS NULL)),
  ADD CONSTRAINT ck_deliverable_proof CHECK (content IS NOT NULL OR deliverable_url IS NOT NULL);
