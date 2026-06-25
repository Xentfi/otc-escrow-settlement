/**
 * XentFi API Client
 * --------------------------------------------------------------------------
 * Thin, fully-typed wrapper around the XentFi REST API (see swagger.json).
 * Auth is via two headers: `apiKey` and `orgId` (ApiKeyAuth + OrgIdAuth).
 *
 * No mocking: every method issues a real HTTP request to XENTFI_BASE_URL.
 * Configure credentials via environment variables (see .env.example).
 */
import axios, { AxiosInstance, AxiosError } from "axios";

export class XentFiApiError extends Error {
  public readonly status?: number;
  public readonly details?: unknown;

  constructor(message: string, status?: number, details?: unknown) {
    super(message);
    this.name = "XentFiApiError";
    this.status = status;
    this.details = details;
  }
}

export interface XentFiClientConfig {
  apiKey: string;
  orgId: string;
  baseUrl?: string;
  timeoutMs?: number;
}

export interface PaginationParams {
  offset?: number;
  limit?: number;
  order?: "ASC" | "DESC";
}

export class XentFiClient {
  private readonly http: AxiosInstance;

  constructor(config: XentFiClientConfig) {
    if (!config.apiKey) throw new Error("XentFiClient: apiKey is required");
    if (!config.orgId) throw new Error("XentFiClient: orgId is required");

    this.http = axios.create({
      baseURL:
        config.baseUrl ||
        process.env.XENTFI_BASE_URL ||
        "https://api.xentfi.com",
      timeout: config.timeoutMs ?? 30_000,
      headers: {
        apiKey: config.apiKey,
        orgId: config.orgId,
        "Content-Type": "application/json",
      },
    });

    this.http.interceptors.response.use(
      (res: any) => res,
      (err: AxiosError) => {
        const status = err.response?.status;
        const data = err.response?.data as any;
        const message =
          data?.message ||
          data?.error ||
          err.message ||
          "XentFi API request failed";
        throw new XentFiApiError(message, status, data);
      },
    );
  }

  // ---------------------------------------------------------------------
  // Deposit Addresses
  // ---------------------------------------------------------------------
  async createAddress(payload: {
    masterId: string;
    name?: string;
    description?: string;
    disableAutoSweep?: boolean;
    enableMonitoring?: boolean;
    enableMultiChain?: boolean;
    metadata?: Record<string, unknown>;
  }) {
    const { data } = await this.http.post("/v1/addresses", payload);
    return data;
  }

  async whitelistAddress(payload: {
    masterId: string;
    walletAddress: string;
    privatekey?: string;
    name?: string;
    disableAutoSweep?: boolean;
    enableGaslessWithdraw?: boolean;
    enableMonitoring?: boolean;
    metadata?: Record<string, unknown>;
  }) {
    const { data } = await this.http.post("/v1/addresses/whitelist", payload);
    return data;
  }

  async listAddresses(
    params: PaginationParams & {
      masterId?: string;
      blockchainId?: string;
      network?: "testnet" | "mainnet";
      type?: "INTERNAL" | "EXTERNAL";
      isActive?: boolean;
      address?: string;
      from?: string;
      to?: string;
    } = {},
  ) {
    const { data } = await this.http.get("/v1/addresses", { params });
    return data;
  }

  async getAddress(addressId: string) {
    const { data } = await this.http.get(`/v1/addresses/${addressId}`);
    return data;
  }

  async getAddressBalance(addressId: string) {
    const { data } = await this.http.get(`/v1/addresses/${addressId}/balance`);
    return data;
  }

  async getAddressTransfers(
    addressId: string,
    params: {
      txType?: "incoming" | "outgoing";
      pageSize?: number;
      pageKey?: string;
      order?: "ASC" | "DESC";
    } = {},
  ) {
    const { data } = await this.http.get(
      `/v1/addresses/${addressId}/transfers`,
      { params },
    );
    return data;
  }

  async enableAddressMonitoring(addressId: string, blockchainId: string) {
    const { data } = await this.http.post(
      `/v1/addresses/${addressId}/monitoring/${blockchainId}/enable`,
    );
    return data;
  }

  async disableAddressMonitoring(addressId: string, blockchainId: string) {
    const { data } = await this.http.post(
      `/v1/addresses/${addressId}/monitoring/${blockchainId}/disable`,
    );
    return data;
  }

  // ---------------------------------------------------------------------
  // Address Settlement Rules (auto-sweep / auto-settlement)
  // ---------------------------------------------------------------------
  async createAddressSettlementRule(payload: {
    addressId: string;
    name: string;
    description?: string;
    order: "FASTEST" | "CHEAPEST" | "RECOMMENDED" | "NO_SLIPPAGE";
    slippageTolerance: string;
    source: Array<{ assetId: string; minAmount: string; maxAmount: string }>;
    destination?: { assetId?: string; address?: string };
  }) {
    const { data } = await this.http.post(
      `/v1/addresses/${payload.addressId}/settlement-rules`,
      payload,
    );
    return data;
  }

  async listAddressSettlementRules(addressId: string) {
    const { data } = await this.http.get(
      `/v1/addresses/${addressId}/settlement-rules`,
    );
    return data;
  }

  async getAddressSettlementRule(ruleId: string) {
    const { data } = await this.http.get(
      `/v1/addresses/settlement-rules/${ruleId}`,
    );
    return data;
  }

  async updateAddressSettlementRule(
    ruleId: string,
    payload: Partial<{
      name: string;
      description: string;
      order: "FASTEST" | "CHEAPEST" | "RECOMMENDED" | "NO_SLIPPAGE";
      slippageTolerance: string;
      source: Array<{ assetId: string; minAmount: string; maxAmount: string }>;
      destination: { assetId?: string; address?: string };
      isActive: boolean;
    }>,
  ) {
    const { data } = await this.http.put(
      `/v1/addresses/settlement-rules/${ruleId}`,
      payload,
    );
    return data;
  }

  async deleteAddressSettlementRule(ruleId: string) {
    const { data } = await this.http.delete(
      `/v1/addresses/settlement-rules/${ruleId}`,
    );
    return data;
  }

  // ---------------------------------------------------------------------
  // Transfers / Quotes (address-level)
  // ---------------------------------------------------------------------
  async createTransferQuote(payload: {
    assetId: string;
    recipient: string;
    amount: string;
    addressId: string;
    feeAssetId?: string;
  }) {
    const { data } = await this.http.post("/v1/addresses/quotes/swap", payload);
    return data;
  }

  async executeTransferQuote(payload: {
    quote: object;
    hash: string;
    walletId: string;
  }) {
    const { data } = await this.http.post(
      "/v1/addresses/quotes/swap/execute",
      payload,
    );
    return data;
  }

  async transferFromAddress(
    addressId: string,
    payload: {
      assetId: string;
      recipient: string;
      amount: string;
      feeAssetId?: string;
    },
  ) {
    const { data } = await this.http.post(
      `/v1/addresses/${addressId}/transfer`,
      payload,
    );
    return data;
  }

  async estimateAddressTransferGas(
    addressId: string,
    payload: { assetId: string; recipient: string; amount: string },
  ) {
    const { data } = await this.http.post(
      `/v1/addresses/${addressId}/transfer/estimate-gas`,
      payload,
    );
    return data;
  }

  // ---------------------------------------------------------------------
  // Asset Recovery
  // ---------------------------------------------------------------------
  async getRecoverableAssets(addressId: string) {
    const { data } = await this.http.get(
      `/v1/addresses/${addressId}/recoverable-assets`,
    );
    return data;
  }

  async recoverAddressAssets(
    addressId: string,
    payload: {
      recipientAddress: string;
      amount: string;
      tokenAddress?: string;
      rpcUrl?: string;
      isL2?: boolean;
      crossNetwork?: boolean;
    },
  ) {
    const { data } = await this.http.post(
      `/v1/addresses/${addressId}/recover`,
      payload,
    );
    return data;
  }

  // ---------------------------------------------------------------------
  // Master Wallets
  // ---------------------------------------------------------------------
  async createMasterWallet(payload: {
    name: string;
    description?: string;
    [k: string]: unknown;
  }) {
    const { data } = await this.http.post("/v1/master-wallets", payload);
    return data;
  }

  async listMasterWallets(params: PaginationParams = {}) {
    const { data } = await this.http.get("/v1/master-wallets", { params });
    return data;
  }

  async getMasterWallet(masterId: string) {
    const { data } = await this.http.get(`/v1/master-wallets/${masterId}`);
    return data;
  }

  async getMasterWalletBalance(masterId: string) {
    const { data } = await this.http.get(
      `/v1/master-wallets/${masterId}/balance`,
    );
    return data;
  }

  async getMasterWalletTransactions(
    masterId: string,
    params: Record<string, unknown> = {},
  ) {
    const { data } = await this.http.get(
      `/v1/master-wallets/${masterId}/transactions`,
      {
        params,
      },
    );
    return data;
  }

  async enableMasterMonitoring(masterId: string, blockchainId: string) {
    const { data } = await this.http.post(
      `/v1/master-wallets/${masterId}/monitoring/${blockchainId}/enable`,
    );
    return data;
  }

  async disableMasterMonitoring(masterId: string, blockchainId: string) {
    const { data } = await this.http.post(
      `/v1/master-wallets/${masterId}/monitoring/${blockchainId}/disable`,
    );
    return data;
  }

  // ---------------------------------------------------------------------
  // Master Wallet Settlement Rules
  // ---------------------------------------------------------------------
  async createMasterSettlementRule(
    payload: Record<string, unknown> & { masterId: string },
  ) {
    const { data } = await this.http.post(
      `/v1/master-wallets/${payload.masterId}/settlement-rules`,
      payload,
    );
    return data;
  }

  async listMasterSettlementRules(masterId: string) {
    const { data } = await this.http.get(
      `/v1/master-wallets/${masterId}/settlement-rules`,
    );
    return data;
  }

  async updateMasterSettlementRule(
    ruleId: string,
    payload: Record<string, unknown>,
  ) {
    const { data } = await this.http.put(
      `/v1/master-wallets/settlement-rules/${ruleId}`,
      payload,
    );
    return data;
  }

  async deleteMasterSettlementRule(ruleId: string) {
    const { data } = await this.http.delete(
      `/v1/master-wallets/settlement-rules/${ruleId}`,
    );
    return data;
  }

  // ---------------------------------------------------------------------
  // Swap Quotes (master & address level share endpoint shape)
  // ---------------------------------------------------------------------
  async createSwapQuote(payload: {
    srcAssetId: string;
    dstAssetId: string;
    amount: string;
    masterId?: string;
    addressId?: string;
    srcBlockchainId: string;
    dstBlockchainId: string;
    slippageTolerance: string;
    destinationAddress?: string;
    feeAssetId?: string;
  }) {
    const { data } = await this.http.post(
      "/v1/master-wallets/quotes/swap",
      payload,
    );
    return data;
  }

  async executeSwapQuote(payload: { quote: object; walletId: string }) {
    const { data } = await this.http.post(
      "/v1/master-wallets/quotes/swap/execute",
      payload,
    );
    return data;
  }

  // ---------------------------------------------------------------------
  // AML / Sanctions Screening
  // ---------------------------------------------------------------------
  async checkAddressSanctions(address: string) {
    const { data } = await this.http.get(`/v1/aml/check/${address}`);
    return data;
  }

  async checkAddressSanctionsBatch(addresses: string[]) {
    const { data } = await this.http.post("/v1/aml/check-batch", { addresses });
    return data;
  }

  // ---------------------------------------------------------------------
  // Assets / Blockchains / Prices
  // ---------------------------------------------------------------------
  async listBlockchains() {
    const { data } = await this.http.get("/v1/assets/blockchains");
    return data;
  }

  async getBlockchain(id: string) {
    const { data } = await this.http.get(`/v1/assets/blockchains/${id}`);
    return data;
  }

  async listTokens(params: Record<string, unknown> = {}) {
    const { data } = await this.http.get("/v1/assets/tokens", { params });
    return data;
  }

  async getToken(id: string) {
    const { data } = await this.http.get(`/v1/assets/tokens/${id}`);
    return data;
  }

  async getTokenPrice(symbol: string) {
    const { data } = await this.http.get(`/v1/assets/prices/tokens/${symbol}`);
    return data;
  }

  async getTokenPrices(symbols: string[]) {
    const { data } = await this.http.post("/v1/assets/prices/tokens", {
      symbols,
    });
    return data;
  }

  // ---------------------------------------------------------------------
  // Payment Links
  // ---------------------------------------------------------------------
  async createPaymentLink(payload: {
    name: string;
    amount: string;
    evmSettlementWalletId?: string;
    solanaSettlementWalletId?: string;
    refId: string;
    currency?: string;
    description?: string;
    paymentLimit?: number | null;
    redirectUrl?: string;
    successMessage?: string;
    failureMessage?: string;
    metadata?: Record<string, unknown>;
    expiresAt?: string | null;
    isActive?: boolean;
  }) {
    const { data } = await this.http.post("/v1/payment-links", payload);
    return data;
  }

  async listPaymentLinks(params: Record<string, unknown> = {}) {
    const { data } = await this.http.get("/v1/payment-links", { params });
    return data;
  }

  async getPaymentLink(id: string) {
    const { data } = await this.http.get(`/v1/payment-links/${id}`);
    return data;
  }

  async updatePaymentLink(id: string, payload: Record<string, unknown>) {
    const { data } = await this.http.put(`/v1/payment-links/${id}`, payload);
    return data;
  }

  async listPaymentTransfers(params: Record<string, unknown> = {}) {
    const { data } = await this.http.get("/v1/payment-transfers", { params });
    return data;
  }

  async getPaymentTransfer(id: string) {
    const { data } = await this.http.get(`/v1/payment-transfers/${id}`);
    return data;
  }

  // ---------------------------------------------------------------------
  // Webhooks
  // ---------------------------------------------------------------------
  async createWebhook(payload: {
    addresses: string[];
    network: string;
    name: string;
    url?: string;
  }) {
    const { data } = await this.http.post("/v1/webhooks", payload);
    return data;
  }

  async listWebhooks(params: Record<string, unknown> = {}) {
    const { data } = await this.http.get("/v1/webhooks", { params });
    return data;
  }

  async getWebhook(subscriptionId: string) {
    const { data } = await this.http.get(`/v1/webhooks/${subscriptionId}`);
    return data;
  }

  async updateWebhook(
    subscriptionId: string,
    payload: Record<string, unknown>,
  ) {
    const { data } = await this.http.put(
      `/v1/webhooks/${subscriptionId}`,
      payload,
    );
    return data;
  }

  async rotateWebhookSecret(subscriptionId: string) {
    const { data } = await this.http.post(
      `/v1/webhooks/${subscriptionId}/secret/rotate`,
    );
    return data;
  }

  async listWebhookEvents(params: Record<string, unknown> = {}) {
    const { data } = await this.http.get("/v1/webhook-events", { params });
    return data;
  }

  async getWebhookEvent(eventId: string) {
    const { data } = await this.http.get(`/v1/webhook-events/${eventId}`);
    return data;
  }
}

export function createXentFiClientFromEnv(): XentFiClient {
  const apiKey = process.env.XENTFI_API_KEY;
  const orgId = process.env.XENTFI_ORG_ID;
  const baseUrl = process.env.XENTFI_BASE_URL;

  if (!apiKey || !orgId) {
    throw new Error(
      "Missing XENTFI_API_KEY or XENTFI_ORG_ID environment variables. Copy .env.example to .env and fill in your credentials.",
    );
  }

  return new XentFiClient({ apiKey, orgId, baseUrl });
}
