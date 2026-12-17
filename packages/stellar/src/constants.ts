export const STELLAR_TESTNET_NETWORK = "TESTNET" as const;
export const STELLAR_TESTNET_PASSPHRASE = "Test SDF Network ; September 2015" as const;
export const FORBIDDEN_MAINNET_PASSPHRASE =
  "Public Global Stellar Network ; September 2015" as const;

export const DEFAULT_TESTNET_RPC_URL = "https://soroban-testnet.stellar.org";
export const DEFAULT_TESTNET_HORIZON_URL = "https://horizon-testnet.stellar.org";
export const DEFAULT_TESTNET_FRIENDBOT_URL = "https://friendbot.stellar.org";
export const DEFAULT_TESTNET_EXPLORER_BASE_URL = "https://stellar.expert/explorer/testnet";

export interface TestnetTokenInfo {
  key: string;
  symbol: string;
  displayLabel: string;
  contractId: string;
  issuer: string | null;
  decimals: number;
  reflectorSymbol: string | null;
}

export const VERIFIED_TESTNET_TOKENS: Record<string, TestnetTokenInfo> = {
  XLM: {
    key: "XLM",
    symbol: "XLM",
    displayLabel: "XLM (Native Testnet SAC)",
    contractId: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
    issuer: null,
    decimals: 7,
    reflectorSymbol: "XLM",
  },
  BLEND_USDC: {
    key: "BLEND_USDC",
    symbol: "USDC",
    displayLabel: "USDC (Blend Testnet)",
    contractId: "CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU",
    issuer: "GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56",
    decimals: 7,
    reflectorSymbol: "USDC",
  },
  CIRCLE_USDC: {
    key: "CIRCLE_USDC",
    symbol: "USDC",
    displayLabel: "USDC (Circle Testnet)",
    contractId: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    decimals: 7,
    reflectorSymbol: "USDC",
  },
  BLEND_WETH: {
    key: "BLEND_WETH",
    symbol: "wETH",
    displayLabel: "wETH (Blend Testnet)",
    contractId: "CAZAQB3D7KSLSNOSQKYD2V4JP5V2Y3B4RDJZRLBFCCIXDCTE3WHSY3UE",
    issuer: "GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56",
    decimals: 7,
    reflectorSymbol: "ETH",
  },
  BLEND_WBTC: {
    key: "BLEND_WBTC",
    symbol: "wBTC",
    displayLabel: "wBTC (Blend Testnet)",
    contractId: "CAP5AMC2OHNVREO66DFIN6DHJMPOBAJ2KCDDIMFBR7WWJH5RZBFM3UEI",
    issuer: "GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56",
    decimals: 7,
    reflectorSymbol: "BTC",
  },
  BLEND_BLND: {
    key: "BLEND_BLND",
    symbol: "BLND",
    displayLabel: "BLND (Blend Testnet)",
    contractId: "CB22KRA3YZVCNCQI64JQ5WE7UY2VAV7WFLK6A2JN3HEX56T2EDAFO7QF",
    issuer: "GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56",
    decimals: 7,
    reflectorSymbol: null,
  },
};

export const VERIFIED_TESTNET_PROTOCOLS = {
  blend: {
    poolFactoryV2: "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6",
    backstopV2: "CBDVWXT433PRVTUNM56C3JREF3HIZHRBA64NB2C3B2UNCKIS65ZYCLZA",
    testnetV2Pool: "CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF",
  },
  defindex: {
    factory: "CDSCWE4GLNBYYTES2OCYDFQA2LLY4RBIAX6ZI32VSUXD7GO6HRPO4A32",
    usdcVault: "CBMVK2JK6NTOT2O4HNQAIQFJY232BHKGLIMXDVQVHIIZKDACXDFZDWHN",
    xlmVault: "CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6",
    usdcBlendStrategy: "CALLOM5I7XLQPPOPQMYAHUWW4N7O3JKT42KQ4ASEEVBXDJQNJOALFSUY",
    xlmBlendStrategy: "CDVLOSPJPQOTB6ZCWO5VSGTOLGMKTXSFWYTUP572GTPNOWX4F76X3HPM",
  },
  soroswap: {
    factory: "CDP3HMUH6SMS3S7NPGNDJLULCOXXEPSHY4JKUKMBNQMATHDHWXRRJTBY",
    router: "CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD",
    pairs: {
      xlmBlendUsdc: "CBR76WMT6J733CCVBP23M2EL5QGP5HXLPEFNFZGZ7IB6QHOJAHP7YM3V",
      xlmCircleUsdc: "CCBX3NZTCQLQFSPG7HBOKL4P2RVPOPVFHDNRTOSCCJWBTPL2GHEH7RQS",
      circleBlendUsdc: "CB5RQPROXU5NSELOVMTJADHRJZ6QPNBUBPEAVA4CCJJ4O2WBSMQD2IBX",
    },
  },
  reflector: {
    cexDexUsd: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63",
    sdex: "CAVLP5DH2GJPZMVO7IJY4CVOD5MWEFTJFVPD2YY2FQXOQHRGHK4D6HLP",
    fiat: "CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W",
  },
} as const;
