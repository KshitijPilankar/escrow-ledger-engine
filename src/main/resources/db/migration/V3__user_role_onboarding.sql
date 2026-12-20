-- TRUE only while a new Google account has yet to choose Client or Freelancer.
ALTER TABLE users ADD COLUMN needs_role_selection BOOLEAN NOT NULL DEFAULT FALSE;
