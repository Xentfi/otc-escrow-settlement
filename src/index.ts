/**
 * XentFi OTC Desk Escrow Settlement Route
 * --------------------------------------------------------------------------
 * Automates high-volume OTC trade settlement by programmatically managing
 * settlement rules: rules can be re-tuned in real time (e.g. tightening or
 * loosening `slippageTolerance`, switching `order` strategy) right before a
 * large trade executes, based on observed pool liquidity / market
 * conditions supplied by the caller (an OTC desk's own pricing engine).
 *
 * Endpoints used: PUT /v1/addresses/settlement-rules/{ruleId},
 *                 POST /v1/addresses/{id}/settlement-rules,
 *                 GET /v1/addresses/settlement-rules/{ruleId},
 *                 POST /v1/addresses/quotes/swap,
 *                 POST /v1/addresses/quotes/swap/execute
 */
import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import { createXentFiClientFromEnv, XentFiApiError } from "./xentfiClient";
import { JsonStore } from "./jsonStore";

interface OtcDeskRule {
  ruleId: string;
  addressId: string;
  desk: string;
  createdAt: string;
  lastTunedAt?: string;
}

const app = express();
app.use(express.json());

const client = createXentFiClientFromEnv();
const deskRules = new JsonStore<OtcDeskRule>("otc-desk-rules.json");
const PORT = Number(process.env.PORT || 3005);

function asyncHandler(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);
}

/**
 * Register a new escrow settlement rule for an OTC desk's settlement
 * address. The desk supplies the initial slippage/order preference; this
 * becomes the rule the desk will dynamically re-tune before each trade.
 */
app.post(
  "/v1/otc/desk-rules",
  asyncHandler(async (req, res) => {
    const { addressId, desk, name, order, slippageTolerance, source, destination } = req.body;
    if (!addressId || !desk || !name || !order || !slippageTolerance || !Array.isArray(source)) {
      return void res.status(400).json({
        error: "addressId, desk, name, order, slippageTolerance and source[] are required",
      });
    }

    const rule = await client.createAddressSettlementRule({
      addressId,
      name,
      description: `OTC escrow settlement rule for desk ${desk}`,
      order,
      slippageTolerance,
      source,
      destination,
    });

    const ruleData = rule.data ?? rule;
    const record: OtcDeskRule = {
      ruleId: ruleData.id,
      addressId,
      desk,
      createdAt: new Date().toISOString(),
    };
    deskRules.set(ruleData.id, record);

    res.status(201).json({ data: { rule: ruleData, registry: record } });
  })
);

/**
 * Dynamically tune slippage tolerance and/or execution order on an existing
 * desk rule immediately before a high-volume trade executes. This is the
 * core "OTC escrow route" capability: real-time adaptation to pool
 * liquidity supplied by the desk's own pricing engine.
 */
app.put(
  "/v1/otc/desk-rules/:ruleId/tune",
  asyncHandler(async (req, res) => {
    const { slippageTolerance, order, source, destination } = req.body;
    const updated = await client.updateAddressSettlementRule(req.params.ruleId, {
      ...(slippageTolerance ? { slippageTolerance } : {}),
      ...(order ? { order } : {}),
      ...(source ? { source } : {}),
      ...(destination ? { destination } : {}),
    });

    deskRules.update(req.params.ruleId, { lastTunedAt: new Date().toISOString() });

    res.json({ data: updated.data ?? updated });
  })
);

/** Inspect the current state of a desk's escrow settlement rule. */
app.get(
  "/v1/otc/desk-rules/:ruleId",
  asyncHandler(async (req, res) => {
    const rule = await client.getAddressSettlementRule(req.params.ruleId);
    const registry = deskRules.get(req.params.ruleId);
    res.json({ data: { rule: rule.data ?? rule, registry } });
  })
);

/**
 * Get a firm swap quote for an OTC trade leg (e.g. converting the incoming
 * asset before routing to the counterparty) ahead of execution.
 */
app.post(
  "/v1/otc/quotes",
  asyncHandler(async (req, res) => {
    const { assetId, recipient, amount, addressId, feeAssetId } = req.body;
    if (!assetId || !recipient || !amount || !addressId) {
      return void res
        .status(400)
        .json({ error: "assetId, recipient, amount and addressId are required" });
    }
    const quote = await client.createTransferQuote({ assetId, recipient, amount, addressId, feeAssetId });
    res.json({ data: quote.data ?? quote });
  })
);

/** Execute a previously fetched OTC quote. */
app.post(
  "/v1/otc/quotes/execute",
  asyncHandler(async (req, res) => {
    const { quote, hash, walletId } = req.body;
    if (!quote || !hash || !walletId) {
      return void res.status(400).json({ error: "quote, hash and walletId are required" });
    }
    const result = await client.executeTransferQuote({ quote, hash, walletId });
    res.json({ data: result.data ?? result });
  })
);

/** List all registered desk rules (local registry, cross-deskable). */
app.get("/v1/otc/desk-rules", (req, res) => {
  const { desk } = req.query as { desk?: string };
  const all = Object.values(deskRules.all());
  res.json({ data: desk ? all.filter((r) => r.desk === desk) : all });
});

app.get("/health", (_req, res) => res.json({ status: "ok", service: "otc-escrow-settlement" }));

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof XentFiApiError) {
    return void res.status(err.status ?? 502).json({ error: err.message, details: err.details });
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`[otc-escrow-settlement] listening on port ${PORT}`);
});
