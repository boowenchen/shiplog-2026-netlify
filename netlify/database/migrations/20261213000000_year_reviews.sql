CREATE TABLE IF NOT EXISTS year_reviews (
  slug text PRIMARY KEY,
  handle text NOT NULL,
  display_name text NOT NULL,
  stats_json jsonb NOT NULL,
  narrative_json jsonb NOT NULL,
  theme_palette text NOT NULL CHECK (theme_palette IN ('cobalt', 'vermilion', 'evergreen')),
  applause_count integer NOT NULL DEFAULT 0 CHECK (applause_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
