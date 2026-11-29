/** Keep an advisory lock on the same DB session for the whole scan run.
 * Use a direct/session-pooled connection, never transaction pooling. */
export async function withHostedState(client, action) {
  const lock = await client.query('select pg_try_advisory_lock($1, $2) as acquired', [1346915656, 1229870156]);
  if (!lock.rows[0]?.acquired) throw Object.assign(new Error('Another scanner run is active'), { code: 'RUN_LOCKED' });
  try {
    const row = await client.query('select data from intel_internal.scanner_state where id = 1');
    const data = row.rows[0]?.data;
    if (!data || data.version !== 1 || !Array.isArray(data.leads) || !Array.isArray(data.checks)) throw Object.assign(new Error('Scanner state is missing or invalid'), { code: 'INVALID_STATE' });
    const save = async () => {
      const result = await client.query('update intel_internal.scanner_state set data = $1::jsonb, updated_at = now() where id = 1', [JSON.stringify(data)]);
      if (result.rowCount !== 1) throw Object.assign(new Error('Scanner state was not saved'), { code: 'SAVE_FAILED' });
    };
    return await action(data, save);
  } finally {
    await client.query('select pg_advisory_unlock($1, $2)', [1346915656, 1229870156]);
  }
}
export function databaseConfig(connectionString) {
  if (!connectionString) throw Object.assign(new Error('SCANNER_DATABASE_URL is required'), { code: 'MISSING_CONFIG' });
  const url = new URL(connectionString);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw Object.assign(new Error('Invalid database URL'), { code: 'INVALID_CONFIG' });
  for (const key of ['ssl','sslmode','sslrootcert','sslcert','sslkey']) url.searchParams.delete(key);
  return { connectionString: url.href, ssl: { rejectUnauthorized: true }, connectionTimeoutMillis: 15000 };
}
