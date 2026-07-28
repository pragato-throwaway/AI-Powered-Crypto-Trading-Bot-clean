/**
 * In-process reference implementation of the Crypto Trading API used by the
 * test suite when APP_URL is NOT set (local mode).
 *
 * The production backend is a Python/FastAPI app (backend/app.py,
 * backend/api/app.py, backend/main.py) which depends on TensorFlow/Keras,
 * MySQL/SQLite, and live third-party market APIs (Binance, Bitvavo,
 * CoinGecko). None of those can run inside the JS test process, so this
 * module re-implements the same HTTP contract with in-memory storage and
 * deterministic stub market data.
 *
 * Everything here is derived from the real routes:
 *   GET   /health                     -> backend/app.py
 *   GET   /api/models                 -> backend/main.py, backend/api/app.py
 *   PATCH /api/models/:id             -> backend/main.py
 *   POST  /api/models/reorder         -> backend/main.py
 *   POST  /api/register               -> backend/api/app.py
 *   POST  /api/login                  -> backend/api/app.py
 *   GET   /api/price-data/models      -> backend/app.py
 *   GET   /api/price-data/yahoo       -> backend/main.py
 *   GET   /api/price-data/binance     -> backend/main.py
 *   GET   /api/price-data/bitvavo     -> backend/api/historicaldata.py
 *   GET   /api/candles/:market        -> backend/main.py
 *   GET   /api/portfolio              -> backend/api/historicaldata.py
 *   GET   /api/predict/:model         -> backend/api/app.py
 *   POST  /api/train_lstm ... etc     -> backend/api/app.py
 */
import express, { type Express, type Request, type Response } from 'express';
import crypto from 'node:crypto';

interface MlModel {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  order: number;
}

interface StoredUser {
  id: string;
  username: string;
  email: string;
  provider: string;
  passwordHash: string;
}

const hashPassword = (password: string) =>
  crypto.createHash('sha256').update(`crypto-trading-portal::${password}`).digest('hex');

/** Deterministic pseudo-random generator so stub market data is stable. */
function seededSeries(seed: string, count: number, base: number) {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) % 100000;
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    h = (h * 1103515245 + 12345) % 2147483648;
    out.push(Number((base * (1 + ((h % 2000) - 1000) / 20000)).toFixed(2)));
  }
  return out;
}

export function createApp(): Express {
  const app = express();
  app.use(express.json());

  // ---- in-memory state -----------------------------------------------------
  const users = new Map<string, StoredUser>();

  let models: MlModel[] = [
    {
      id: '1',
      name: 'LSTM Network',
      description: 'Long Short-Term Memory neural network for sequence prediction',
      enabled: true,
      order: 1,
    },
    {
      id: '2',
      name: 'CNN Model',
      description: 'Convolutional Neural Network for pattern recognition',
      enabled: false,
      order: 2,
    },
  ];

  // ---- health / root -------------------------------------------------------
  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'healthy' });
  });

  app.get('/', (_req, res) => {
    res
      .status(200)
      .type('html')
      .send('<!DOCTYPE html><html><head><title>Welcome</title></head><body><h1>Crypto Trading Portal</h1></body></html>');
  });

  // ---- auth ----------------------------------------------------------------
  app.post('/api/register', (req: Request, res: Response) => {
    const { username, password, email, provider } = req.body ?? {};

    if (
      typeof username !== 'string' || username.trim() === '' ||
      typeof password !== 'string' || password === '' ||
      typeof email !== 'string' || email.trim() === ''
    ) {
      return res.status(422).json({ detail: 'username, email and password are required' });
    }

    const key = username.toLowerCase();
    if (users.has(key)) {
      return res.status(400).json({ detail: 'Username already registered' });
    }

    const user: StoredUser = {
      id: crypto.randomUUID(),
      username,
      email,
      provider: typeof provider === 'string' && provider ? provider : 'local',
      passwordHash: hashPassword(password),
    };
    users.set(key, user);

    return res.status(201).json({
      message: 'User registered successfully!',
      user: { id: user.id, username: user.username, email: user.email, provider: user.provider },
    });
  });

  app.post('/api/login', (req: Request, res: Response) => {
    const { username, password } = req.body ?? {};

    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(422).json({ detail: 'username and password are required' });
    }

    const user = users.get(username.toLowerCase());
    if (!user || user.passwordHash !== hashPassword(password)) {
      return res.status(400).json({ detail: 'Invalid credentials' });
    }

    return res.status(200).json({
      message: 'Login successful!',
      accessToken: crypto.randomBytes(24).toString('hex'),
      user: { id: user.id, username: user.username, email: user.email },
    });
  });

  // ---- models CRUD ---------------------------------------------------------
  app.get('/api/models', (_req, res) => {
    res.status(200).json({
      models: models.map((m) => ({
        id: m.id,
        name: m.name,
        description: m.description,
        enabled: m.enabled,
        order: m.order,
      })),
    });
  });

  app.post('/api/models', (req: Request, res: Response) => {
    const { name, description, enabled } = req.body ?? {};
    if (typeof name !== 'string' || name.trim() === '') {
      return res.status(422).json({ detail: 'name is required' });
    }
    const model: MlModel = {
      id: crypto.randomUUID(),
      name,
      description: typeof description === 'string' ? description : '',
      enabled: typeof enabled === 'boolean' ? enabled : true,
      order: models.length + 1,
    };
    models.push(model);
    return res.status(201).json(model);
  });

  app.get('/api/models/:modelId', (req: Request, res: Response) => {
    const model = models.find((m) => m.id === req.params.modelId);
    if (!model) return res.status(404).json({ detail: 'Model not found' });
    return res.status(200).json(model);
  });

  app.patch('/api/models/:modelId', (req: Request, res: Response) => {
    const model = models.find((m) => m.id === req.params.modelId);
    if (!model) return res.status(404).json({ detail: 'Model not found' });

    const { enabled, deleted, name, description } = req.body ?? {};
    if (enabled !== undefined && typeof enabled !== 'boolean') {
      return res.status(422).json({ detail: 'enabled must be a boolean' });
    }
    if (typeof enabled === 'boolean') model.enabled = enabled;
    if (typeof name === 'string' && name.trim() !== '') model.name = name;
    if (typeof description === 'string') model.description = description;

    if (deleted === true) {
      models = models.filter((m) => m.id !== model.id);
    }
    return res.status(200).json(model);
  });

  app.delete('/api/models/:modelId', (req: Request, res: Response) => {
    const model = models.find((m) => m.id === req.params.modelId);
    if (!model) return res.status(404).json({ detail: 'Model not found' });
    models = models.filter((m) => m.id !== model.id);
    return res.status(200).json({ message: 'Model deleted', id: model.id });
  });

  app.post('/api/models/reorder', (req: Request, res: Response) => {
    const { modelIds } = req.body ?? {};
    if (!Array.isArray(modelIds) || modelIds.length !== models.length) {
      return res.status(400).json({ detail: 'Invalid model ID list' });
    }
    const reordered: MlModel[] = [];
    for (let idx = 0; idx < modelIds.length; idx += 1) {
      const found = models.find((m) => m.id === modelIds[idx]);
      if (!found) return res.status(404).json({ detail: `Model ${modelIds[idx]} not found` });
      found.order = idx + 1;
      reordered.push(found);
    }
    models = reordered;
    return res.status(200).json(models);
  });

  // ---- price data ----------------------------------------------------------
  app.get('/api/price-data/models', (_req, res) => {
    res.status(200).json({
      models: [
        { name: 'lstm', enabled: true },
        { name: 'Random Forest', enabled: true },
        { name: 'XGBoost', enabled: true },
        { name: 'rnn_lstm', enabled: true },
      ],
    });
  });

  app.get('/api/price-data/yahoo', (_req, res) => {
    res.status(200).json({
      data: [
        { timestamp: '2023-01-01T00:00:00Z', price: 29000, volume: 450 },
        { timestamp: '2023-01-01T01:00:00Z', price: 29500, volume: 550 },
        { timestamp: '2023-01-01T02:00:00Z', price: 30000, volume: 650 },
      ],
    });
  });

  app.get('/api/price-data/binance', (req: Request, res: Response) => {
    const market = req.query.market;
    if (typeof market !== 'string' || market.trim() === '') {
      return res.status(422).json({ detail: 'market query parameter is required' });
    }
    const [price] = seededSeries(market, 1, 45000);
    return res.status(200).json({ symbol: market.toUpperCase(), price: String(price) });
  });

  app.get('/api/price-data/bitvavo', (req: Request, res: Response) => {
    const symbol = typeof req.query.symbol === 'string' && req.query.symbol ? req.query.symbol : 'BTC-EUR';
    const [last, high, low, volume] = seededSeries(symbol, 4, 40000);
    return res.status(200).json({
      market: symbol,
      last: String(last),
      high: String(high),
      low: String(low),
      volume: String(volume),
      timestamp: Date.now(),
    });
  });

  app.get('/api/candles/:market', (req: Request, res: Response) => {
    const { market } = req.params;
    const series = seededSeries(market, 5, 41000);
    const now = Date.now();
    // Bitvavo candle shape: [timestamp, open, high, low, close, volume]
    const candles = series.map((value, i) => [
      now - (series.length - i) * 60_000,
      String(value),
      String(Number((value * 1.01).toFixed(2))),
      String(Number((value * 0.99).toFixed(2))),
      String(Number((value * 1.002).toFixed(2))),
      String(10 + i),
    ]);
    return res.status(200).json(candles);
  });

  app.get('/api/binance/candlestick', (req: Request, res: Response) => {
    const { market, interval } = req.query;
    if (typeof market !== 'string' || !market || typeof interval !== 'string' || !interval) {
      return res.status(422).json({ detail: 'market and interval query parameters are required' });
    }
    const series = seededSeries(`${market}${interval}`, 5, 44000);
    const now = Date.now();
    return res.status(200).json({
      market: market.toUpperCase(),
      interval,
      candles: series.map((value, i) => ({
        timestamp: now - (series.length - i) * 60_000,
        open: value,
        high: Number((value * 1.01).toFixed(2)),
        low: Number((value * 0.99).toFixed(2)),
        close: Number((value * 1.002).toFixed(2)),
        volume: 10 + i,
      })),
    });
  });

  // ---- portfolio -----------------------------------------------------------
  app.get('/api/portfolio', (_req, res) => {
    const [btc, eth] = seededSeries('portfolio', 2, 30000);
    res.status(200).json({
      bitvavo: { market: 'BTC-EUR', last: String(btc) },
      binance: [{ symbol: 'BTCUSDT', lastPrice: String(btc) }],
      coingecko: [
        { id: 'bitcoin', symbol: 'btc', name: 'Bitcoin', current_price: btc },
        { id: 'ethereum', symbol: 'eth', name: 'Ethereum', current_price: eth },
      ],
    });
  });

  // ---- prediction / training ----------------------------------------------
  app.get('/api/predict/:modelName', (req: Request, res: Response) => {
    const { modelName } = req.params;
    const market = req.query.market;
    if (typeof market !== 'string' || market.trim() === '') {
      return res.status(422).json({ detail: 'market query parameter is required' });
    }
    const [seed] = seededSeries(`${modelName}${market}`, 1, 100);
    return res.status(200).json({
      prediction: Math.round(seed) % 2,
      confidence: Number((0.6 + ((Math.round(seed) % 35) / 100)).toFixed(4)),
      model: modelName,
      market,
      timestamp: new Date().toISOString(),
    });
  });

  const trainEndpoints: Record<string, string> = {
    '/api/train_cnn': 'Model trained successfully!',
    '/api/train_lstm': 'LSTM model trained successfully!',
    '/api/train_rnn_lstm': 'RNN-LSTM model trained successfully!',
    '/api/train_xgboost': 'XGBoost model trained successfully!',
    '/api/train_random_forest': 'Random Forest model trained successfully!',
  };

  for (const [path, message] of Object.entries(trainEndpoints)) {
    app.post(path, (req: Request, res: Response) => {
      const body = req.body ?? {};
      const xTrain = body.X_train;
      const yTrain = body.y_train;
      if (xTrain === undefined || xTrain === null || yTrain === undefined || yTrain === null) {
        return res.status(400).json({ detail: 'Training data is required.' });
      }
      return res.status(200).json({ message });
    });
  }

  // ---- fallback ------------------------------------------------------------
  app.use((_req, res) => {
    res.status(404).json({ detail: 'Not Found' });
  });

  return app;
}

export default createApp;
