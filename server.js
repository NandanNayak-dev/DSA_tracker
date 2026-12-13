require('dotenv').config();

const crypto = require('node:crypto');
const { promisify } = require('node:util');
const cors = require('cors');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const scrypt = promisify(crypto.scrypt);
const app = express();
const PORT = Number(process.env.PORT || 3000);
const TOKEN_TTL = '12h';
const DATA_KEYS = ['progress', 'solveDates', 'history'];

if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters long.');
}
if (!process.env.FRONTEND_ORIGIN) throw new Error('FRONTEND_ORIGIN is required.');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  nameKey: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
});
const dataSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  progress: { type: mongoose.Schema.Types.Mixed, default: {} },
  solveDates: { type: mongoose.Schema.Types.Mixed, default: {} },
  history: { type: mongoose.Schema.Types.Mixed, default: [] },
});

const User = mongoose.model('User', userSchema);
const TrackerData = mongoose.model('TrackerData', dataSchema);

app.set('trust proxy', 1);
app.use(cors({
  origin: process.env.FRONTEND_ORIGIN,
  methods: ['GET', 'POST', 'PUT'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '1mb' }));

const accessLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Try again in 15 minutes.' },
});

function isDuplicateKeyError(error) {
  return error && error.code === 11000;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  return scrypt(password, salt, 64).then((derivedKey) =>
    `scrypt$${salt.toString('hex')}$${derivedKey.toString('hex')}`,
  );
}

async function passwordMatches(password, storedHash) {
  const [algorithm, saltHex, hashHex] = storedHash.split('$');
  if (algorithm !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function issueToken(user) {
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: TOKEN_TTL });
}

function authenticate(req, res, next) {
  const header = req.get('authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return res.status(401).json({ error: 'Please enter your name and password.' });

  try {
    const payload = jwt.verify(match[1], process.env.JWT_SECRET);
    req.userId = payload.sub;
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ error: 'Your session expired. Enter your name and password again.' });
    }
    return next(error);
  }
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validTrackerData(data) {
  if (!isRecord(data) || !isRecord(data.progress) || !isRecord(data.solveDates) || !Array.isArray(data.history)) {
    return false;
  }
  if (Object.keys(data.progress).length > 50000 || Object.keys(data.solveDates).length > 50000 || data.history.length > 5000) {
    return false;
  }
  return data.history.every((item) =>
    isRecord(item) && typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
    Number.isFinite(item.solved),
  );
}

function pickData(data) {
  return Object.fromEntries(DATA_KEYS.map((key) => [key, data[key]]));
}

function accessError(res, message, status = 400) {
  return res.status(status).json({ error: message });
}

app.post('/api/auth/access', accessLimiter, async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const nameKey = name.toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!/^[\p{L}\p{N}_.-]{3,32}$/u.test(name)) {
      return accessError(res, 'Name must be 3–32 letters, numbers, dots, underscores, or hyphens.');
    }
    if (!/^\d{4}$/.test(password)) {
      return accessError(res, 'Password must be exactly 4 digits (0-9).');
    }

    let user = await User.findOne({ nameKey });
    let created = false;
    if (user) {
      if (!(await passwordMatches(password, user.passwordHash))) {
        return accessError(res, 'Name or password is incorrect.', 401);
      }
    } else {
      const passwordHash = await hashPassword(password);
      try {
        user = await User.create({ name, nameKey, passwordHash });
        created = true;
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          return accessError(res, 'Name or password is incorrect.', 401);
        }
        return next(error);
      }
    }

    if (created) await TrackerData.create({ userId: user._id });
    return res.json({ token: issueToken(user), name: user.name, created });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/me', authenticate, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select('name');
    if (!user) return accessError(res, 'Your session expired. Enter your name and password again.', 401);
    return res.json({ name: user.name });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/data', authenticate, async (req, res, next) => {
  try {
    const record = await TrackerData.findOne({ userId: req.userId }).lean();
    return res.json({
      data: record ? pickData(record) : { progress: {}, solveDates: {}, history: [] },
    });
  } catch (error) {
    return next(error);
  }
});

app.put('/api/data', authenticate, async (req, res, next) => {
  try {
    const data = req.body && req.body.data;
    if (!validTrackerData(data)) return accessError(res, 'Tracker data is invalid.');
    await TrackerData.findOneAndUpdate(
      { userId: req.userId },
      { $set: pickData(data), $setOnInsert: { userId: req.userId } },
      { upsert: true, runValidators: true },
    );
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

app.use(express.static(__dirname));

app.use(express.static(__dirname));

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  return res.status(500).json({ error: 'Server error. Please try again later.' });
});

async function start() {
  await mongoose.connect(process.env.MONGODB_URI);
  app.listen(PORT, () => console.log(`Tracker API listening on port ${PORT}`));
}

if (require.main === module) {
  start().catch((error) => {
    console.error('Unable to start tracker API:', error);
    process.exitCode = 1;
  });
}

module.exports = { app, validTrackerData };
