import { z } from "zod";

export const TOTAL_ALLOCATION_BPS = 10_000;

export const stellarAddressSchema = z
  .string()
  .regex(/^[GC][A-Z2-7]{55}$/, "Must be a valid Stellar public key (G...) or contract ID (C...)");

export const contractIdSchema = z
  .string()
  .regex(/^C[A-Z2-7]{55}$/, "Must be a valid Soroban contract ID (C...)");

export const baseUnitAmountSchema = z
  .string()
  .regex(/^\d+$/, "Financial amounts must be non-negative integer base-unit strings");

export const allocationTargetSchema = z.object({
  protocolId: z.enum(["blend_v2", "defindex"]),
  adapterContractId: contractIdSchema,
  venueContractId: contractIdSchema,
  assetContractId: contractIdSchema,
  targetBps: z.number().int().min(1).max(TOTAL_ALLOCATION_BPS),
});

export const strategyConfigSchema = z
  .object({
    name: z.string().trim().min(2).max(64),
    ownerAddress: stellarAddressSchema,
    baseAssetContractId: contractIdSchema,
    allocations: z.array(allocationTargetSchema).min(1).max(8),
  })
  .superRefine((data, ctx) => {
    const sum = data.allocations.reduce((acc, item) => acc + item.targetBps, 0);
    if (sum !== TOTAL_ALLOCATION_BPS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["allocations"],
        message: `Allocations must sum to exactly ${TOTAL_ALLOCATION_BPS} bps (100%), got ${sum} bps.`,
      });
    }
    const uniqueKeys = new Set<string>();
    for (const alloc of data.allocations) {
      const key = `${alloc.venueContractId}:${alloc.assetContractId}`;
      if (uniqueKeys.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["allocations"],
          message: `Duplicate venue/asset allocation: ${key}`,
        });
      }
      uniqueKeys.add(key);
    }
  });

export const riskParametersSchema = z
  .object({
    haircutBps: z.number().int().min(0).max(5_000),
    maxLtvBps: z.number().int().min(1_000).max(9_000),
    liquidationThresholdBps: z.number().int().min(1_500).max(9_500),
    liquidationBonusBps: z.number().int().min(100).max(2_000),
    borrowRateBps: z.number().int().min(0).max(5_000),
    debtCeilingBaseUnits: baseUnitAmountSchema,
  })
  .refine((r) => r.liquidationThresholdBps > r.maxLtvBps, {
    message: "liquidationThresholdBps must be strictly greater than maxLtvBps",
    path: ["liquidationThresholdBps"],
  });

export type AllocationTarget = z.infer<typeof allocationTargetSchema>;
export type StrategyConfigInput = z.infer<typeof strategyConfigSchema>;
export type RiskParametersInput = z.infer<typeof riskParametersSchema>;

export function formatBaseUnits(amount: string | bigint, decimals: number = 7, displayDecimals: number = 4): string {
  const val = typeof amount === "bigint" ? amount : BigInt(amount);
  const neg = val < 0n;
  const abs = neg ? -val : val;
  const scale = 10n ** BigInt(decimals);
  const whole = abs / scale;
  const frac = (abs % scale).toString().padStart(decimals, "0").slice(0, displayDecimals);
  return `${neg ? "-" : ""}${whole.toString()}.${frac}`;
}
