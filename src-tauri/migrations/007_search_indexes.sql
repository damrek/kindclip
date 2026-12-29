CREATE INDEX IF NOT EXISTS idx_clippings_kind ON clippings(kind);

CREATE INDEX IF NOT EXISTS idx_reminders_due_pending
  ON reminders(remind_at) WHERE notified_at IS NULL;
