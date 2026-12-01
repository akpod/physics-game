import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2kb' }));

// NOTE: on Vercel, /tmp is temporary and not shared between instances, so scores there can disappear.
// For a permanent leaderboard, swap these two functions for a real database (e.g. Vercel KV / Postgres).
const isVercel = !!process.env.VERCEL;
const DB_FILE = isVercel ? '/tmp/leaderboard.json' : path.join(process.cwd(), 'leaderboard.json');
const MAX_ENTRIES = 500;
const MAX_STARS = 27; // 9 levels × 3 stars

function load() {
  try {
    const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function save(data) {
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

function clean(body) {
  if (!body || typeof body !== 'object') return null;
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  const time = Number(body.time);
  const stars = Number(body.stars);
  if (name.length < 3 || name.length > 16) return null;
  if (!Number.isFinite(time) || time <= 0 || time > 100000) return null;
  if (!Number.isInteger(stars) || stars < 1 || stars > MAX_STARS) return null;
  return { name, time: Math.round(time * 10) / 10, stars };
}

app.get('/api/leaderboard', (_req, res) => {
  const data = load()
    .sort((a, b) => b.stars - a.stars || a.time - b.time)
    .slice(0, 50);
  res.set('Cache-Control', 'no-store').json(data);
});

app.post('/api/leaderboard', (req, res) => {
  const entry = clean(req.body);
  if (!entry) return res.status(400).json({ error: 'Invalid score' });
  try {
    const data = load();
    const i = data.findIndex(d => d.name.toLowerCase() === entry.name.toLowerCase());
    if (i === -1) data.push(entry);
    else {
      const cur = data[i];
      if (entry.stars > cur.stars || (entry.stars === cur.stars && entry.time < cur.time)) data[i] = entry;
    }
    data.sort((a, b) => b.stars - a.stars || a.time - b.time);
    save(data.slice(0, MAX_ENTRIES));
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to save' });
  }
});

export default app;

if (!isVercel) {
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => console.log(`Leaderboard API running on http://localhost:${PORT}`));
}
