// Vercel Function entry. Imports run on the server only; no value here reaches the browser.
import { neon } from '@neondatabase/serverless';
import { createSpark } from '../server/spark.mjs';

let handle;
function spark() {
  if (!handle) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    const sql = url ? neon(url) : null;
    handle = createSpark({
      query: sql ? (text, params) => sql.query(text, params) : null,
      env: process.env,
    });
  }
  return handle;
}

export default {
  fetch(request) {
    return spark()(request);
  },
};
