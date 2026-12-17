#![no_std]

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, Address, Env};

pub const BPS_SCALE: i128 = 10_000;
pub const HF_SCALE: i128 = 10_000_000; // 1.0 = 10_000_000
const INSTANCE_TTL_THRESHOLD: u32 = 17_280;
const INSTANCE_TTL_EXTEND_TO: u32 = 518_400;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum CdpError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidVaultProvenance = 3,
    StaleOraclePrice = 4,
    ExceedsBorrowCapacity = 5,
    PositionHealthy = 6,
    InvalidAmount = 7,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DebtPosition {
    pub owner: Address,
    pub vault: Address,
    pub locked_shares: i128,
    pub principal_debt: i128,
    pub accrued_interest: i128,
    pub last_accrual_ts: u64,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Core,
    Factory,
    TrssToken,
    MaxStalenessSecs,
    TotalDebt,
    BadDebt,
    Position(Address, Address),
}

fn extend_instance_ttl(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
}

#[contract]
pub struct TrssCdpContract;

#[contractimpl]
impl TrssCdpContract {
    pub fn initialize(
        env: Env,
        admin: Address,
        core: Address,
        factory: Address,
        trss_token: Address,
        max_staleness_secs: u64,
    ) -> Result<(), CdpError> {
        if env.storage().instance().has(&DataKey::Core) {
            return Err(CdpError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Core, &core);
        env.storage().instance().set(&DataKey::Factory, &factory);
        env.storage().instance().set(&DataKey::TrssToken, &trss_token);
        env.storage()
            .instance()
            .set(&DataKey::MaxStalenessSecs, &max_staleness_secs);
        env.storage().instance().set(&DataKey::TotalDebt, &0i128);
        env.storage().instance().set(&DataKey::BadDebt, &0i128);
        extend_instance_ttl(&env);
        Ok(())
    }

    /// Deterministic fixed-point borrowing capacity:
    /// adjusted = collateral_value * (10_000 - haircut_bps) / 10_000
    /// capacity = adjusted * max_ltv_bps / 10_000
    pub fn compute_borrow_capacity(
        _env: Env,
        collateral_value: i128,
        haircut_bps: u32,
        max_ltv_bps: u32,
    ) -> i128 {
        if collateral_value <= 0 {
            return 0;
        }
        let adjusted = collateral_value
            .saturating_mul(BPS_SCALE - i128::from(haircut_bps))
            / BPS_SCALE;
        adjusted.saturating_mul(i128::from(max_ltv_bps)) / BPS_SCALE
    }

    /// Deterministic fixed-point Health Factor (1.0 == 10_000_000).
    pub fn compute_health_factor(
        _env: Env,
        collateral_value: i128,
        liquidation_threshold_bps: u32,
        total_debt: i128,
    ) -> i128 {
        if total_debt <= 0 {
            return i128::MAX;
        }
        if collateral_value <= 0 {
            return 0;
        }
        let threshold_value = collateral_value
            .saturating_mul(i128::from(liquidation_threshold_bps))
            / BPS_SCALE;
        threshold_value.saturating_mul(HF_SCALE) / total_debt
    }

    pub fn validate_oracle_freshness(
        env: Env,
        price_timestamp: u64,
    ) -> Result<(), CdpError> {
        let max_stale: u64 = env
            .storage()
            .instance()
            .get(&DataKey::MaxStalenessSecs)
            .ok_or(CdpError::NotInitialized)?;
        let now = env.ledger().timestamp();
        if now > price_timestamp && (now - price_timestamp) > max_stale {
            return Err(CdpError::StaleOraclePrice);
        }
        Ok(())
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::{Address as _, Ledger};

    #[test]
    fn computes_capacity_health_factor_and_rejects_stale_oracle() {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().with_mut(|l| l.timestamp = 1_797_546_649);

        let id = env.register(TrssCdpContract, ());
        let client = TrssCdpContractClient::new(&env, &id);

        client.initialize(
            &Address::generate(&env),
            &Address::generate(&env),
            &Address::generate(&env),
            &Address::generate(&env),
            &900, // 15-min max oracle staleness
        );

        // $1,000 collateral, 5% haircut -> $950 adjusted, 70% max LTV -> $665 capacity
        let cap = client.compute_borrow_capacity(&1_000_0000000, &500, &7000);
        assert_eq!(cap, 665_0000000);

        // $1,000 collateral, 80% liq threshold, $800 debt -> HF = 1.0 (10_000_000)
        let hf = client.compute_health_factor(&1_000_0000000, &8000, &800_0000000);
        assert_eq!(hf, 10_000_000);

        // Fresh Reflector timestamp (49s old) passes
        client.validate_oracle_freshness(&1_797_546_600);

        // Stale timestamp (1200s old) fails closed
        assert!(client.try_validate_oracle_freshness(&1_797_545_449).is_err());
    }
}
