import { Router } from 'express';
import { getTokens, getTokenByAddress, healthCheck } from '../controllers/tokens.controller';

const router = Router();

/**
 * GET /api/tokens
 * Query params:
 *   - limit: number (default 20, max 100)
 *   - cursor: string (base64 encoded pagination cursor)
 *   - sort: 'volume' | 'price_change' | 'market_cap' (default 'volume')
 *   - timeframe: '1h' | '24h' | '7d' (default '1h')
 */
router.get('/tokens', getTokens);

/**
 * GET /api/token/:address
 * Returns merged token snapshot for a specific address
 */
router.get('/token/:address', getTokenByAddress);

/**
 * GET /api/health
 * Health check endpoint
 */
router.get('/health', healthCheck);

router.get('/token-service', (req, res)=>{
    res.status(200).send('ToKen service is running !!!')
})

export default router;
