# XentFi OTC Desk Escrow Settlement Route

Automates settlement for a high-volume OTC trading desk: registers a
programmatic settlement rule on the desk's escrow deposit address, then lets
the desk dynamically re-tune `slippageTolerance` and execution `order`
(FASTEST/CHEAPEST/RECOMMENDED/NO_SLIPPAGE) in real time right before a trade
executes, based on the desk's own read of pool liquidity.

## XentFi endpoints used

- `POST /v1/addresses/{addressId}/settlement-rules`
- `PUT /v1/addresses/settlement-rules/{ruleId}`
- `GET /v1/addresses/settlement-rules/{ruleId}`
- `POST /v1/addresses/quotes/swap`
- `POST /v1/addresses/quotes/swap/execute`

## Setup

```bash
npm install
cp .env.example .env
npm run dev
```

## API

### Register a desk escrow rule
```
POST /v1/otc/desk-rules
{
  "addressId": "addr_escrow_1",
  "desk": "desk-alpha",
  "name": "Desk Alpha escrow route",
  "order": "RECOMMENDED",
  "slippageTolerance": "0.3",
  "source": [{ "assetId": "asset_usdc", "minAmount": "50000", "maxAmount": "5000000" }],
  "destination": { "assetId": "asset_usdc", "address": "0xCounterpartySettlement..." }
}
```

### Tune slippage/order immediately before a trade
```
PUT /v1/otc/desk-rules/:ruleId/tune
{ "slippageTolerance": "1.2", "order": "FASTEST" }
```

### Inspect a rule
```
GET /v1/otc/desk-rules/:ruleId
```

### Get / execute a settlement quote for a trade leg
```
POST /v1/otc/quotes
{ "assetId": "asset_usdc", "recipient": "0x...", "amount": "150000", "addressId": "addr_escrow_1" }

POST /v1/otc/quotes/execute
{ "quote": { ... }, "hash": "0x...", "walletId": "addr_escrow_1" }
```

### List desk rules
```
GET /v1/otc/desk-rules?desk=desk-alpha
```

## Notes

This service intentionally keeps liquidity/slippage decision logic outside
XentFi — the desk's own pricing/risk engine decides *what* to tune, and this
API performs the actual tuning call against XentFi's settlement-rule engine
in real time.
