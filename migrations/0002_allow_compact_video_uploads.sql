ALTER TABLE media RENAME TO media_old;

CREATE TABLE media (
  bucket TEXT NOT NULL CHECK (bucket IN ('properties','property-images','blog-images')),
  path TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/webp','video/mp4','video/webm')),
  body BLOB NOT NULL,
  size INTEGER NOT NULL CHECK (size <= 1450000),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(bucket, path)
);

INSERT INTO media(bucket,path,content_type,body,size,created_at)
SELECT bucket,path,content_type,body,size,created_at FROM media_old;

DROP TABLE media_old;
CREATE INDEX IF NOT EXISTS media_created_idx ON media(created_at);
