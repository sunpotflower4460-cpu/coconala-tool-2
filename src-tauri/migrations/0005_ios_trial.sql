ALTER TABLE app_settings
  ADD COLUMN ios_trial_used INTEGER NOT NULL DEFAULT 0 CHECK (ios_trial_used IN (0, 1));
