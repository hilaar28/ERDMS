import pool from '../db.js';

/* Initialize database schema for ingestion */
export async function initIngestionSchema() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS folders (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        parent_id INTEGER REFERENCES folders(id) ON DELETE CASCADE,
        path VARCHAR(1024),
        created_by INTEGER REFERENCES users(id),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS documents (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        original_filename VARCHAR(512),
        stored_filename VARCHAR(512),
        file_path VARCHAR(1024),
        file_size BIGINT,
        mime_type VARCHAR(255),
        bucket_name VARCHAR(255),
        category VARCHAR(100),
        source VARCHAR(50),
        class VARCHAR(100),
        security_classification VARCHAR(20) NOT NULL DEFAULT 'Level 3',
        file_number VARCHAR(100),
        folio_number VARCHAR(100),
        class_id INTEGER REFERENCES classes(id),
        file_number_id INTEGER REFERENCES file_numbers(id),
        folio_number_id INTEGER REFERENCES folio_numbers(id),
        folder_id INTEGER REFERENCES folders(id) ON DELETE SET NULL,
        department VARCHAR(100),
        province VARCHAR(100),
        created_by INTEGER REFERENCES users(id),
        is_deleted BOOLEAN DEFAULT FALSE,
        deleted_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await pool.query(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id)`);
    await pool.query(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT FALSE`);
    await pool.query(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP`);
    await pool.query(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS class VARCHAR(100)`);
    await pool.query(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS security_classification VARCHAR(20) NOT NULL DEFAULT 'Level 3'`);
    await pool.query(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS file_number VARCHAR(100)`);
    await pool.query(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS folio_number VARCHAR(100)`);
    await pool.query(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS class_id INTEGER REFERENCES classes(id)`);
    await pool.query(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS file_number_id INTEGER REFERENCES file_numbers(id)`);
    await pool.query(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS folio_number_id INTEGER REFERENCES folio_numbers(id)`);
    await pool.query(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS folder_id INTEGER REFERENCES folders(id) ON DELETE SET NULL`);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_docs_dept_prov
      ON documents (department, province);
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_docs_folder_id
      ON documents (folder_id);
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_folders_parent_id
      ON folders (parent_id);
    `);

    console.log('Ingestion schema initialized');
  } catch (err) {
    console.error('Schema init error:', err);
    throw err;
  }
}

/* Save document metadata after successful processing */
export async function saveDocumentMetadata(metadata) {
  const result = await pool.query(
    `INSERT INTO documents
      (name, original_filename, stored_filename, file_path, file_size, mime_type, bucket_name, category, source, class, file_number, folio_number, folder_id, department, province, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, CURRENT_TIMESTAMP)
     RETURNING id`,
     [
       metadata.name,
       metadata.originalFilename,
       metadata.storedFilename,
       metadata.filePath,
       metadata.fileSize,
       metadata.mimeType,
       metadata.bucketName,
       metadata.category ?? null,
       metadata.source ?? null,
       metadata.class ?? null,
       metadata.fileNumber ?? null,
       metadata.folioNumber ?? null,
       metadata.folderId ?? null,
       metadata.department ?? null,
       metadata.province ?? null
     ]
  );

  return result.rows[0].id;
}
