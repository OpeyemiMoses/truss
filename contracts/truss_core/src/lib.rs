#![no_std]

use soroban_sdk::{contract, contracterror, contractevent, contractimpl, contracttype, Address, Env, Symbol};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CoreInitEvent {
    pub admin: Address,
    pub guardian: Address,
    pub oracle: Address,
    pub max_staleness_secs: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CoreStalenessEvent {
    pub max_staleness_secs: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CoreAssetEvent {
    pub asset: Address,
    pub reflector_symbol: Symbol,
    pub enabled: bool,
    pub decimals: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CoreAdapterEvent {
    pub adapter: Address,
    pub protocol_id: Symbol,
    pub instant_withdrawal: bool,
    pub collateral_eligible: bool,
    pub enabled: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CoreRiskEvent {
    pub class_id: u32,
    pub max_ltv_bps: u32,
    pub liquidation_threshold_bps: u32,
    pub debt_ceiling: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CorePauseEvent {
    pub caller: Address,
    pub global_paused: bool,
    pub borrow_paused: bool,
}

const INSTANCE_TTL_THRESHOLD: u32 = 17_280; // ~1 day
const INSTANCE_TTL_EXTEND_TO: u32 = 518_400; // ~30 days
const PERSISTENT_TTL_THRESHOLD: u32 = 51_840; // ~3 days
const PERSISTENT_TTL_EXTEND_TO: u32 = 1_555_200; // ~90 days

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum CoreError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Unauthorized = 3,
    ProtocolPaused = 4,
    InvalidRiskParams = 5,
    InvalidConfig = 6,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AssetConfig {
    pub asset: Address,
    pub reflector_symbol: Symbol,
    pub enabled: bool,
    pub decimals: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AdapterConfig {
    pub adapter: Address,
    pub protocol_id: Symbol,
    pub instant_withdrawal: bool,
    pub collateral_eligible: bool,
    pub enabled: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RiskClassConfig {
    pub haircut_bps: u32,
    pub max_ltv_bps: u32,
    pub liquidation_threshold_bps: u32,
    pub liquidation_bonus_bps: u32,
    pub borrow_rate_bps: u32,
    pub debt_ceiling: i128,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Guardian,
    Oracle,
    MaxStalenessSecs,
    GlobalPaused,
    BorrowPaused,
    Asset(Address),
    Adapter(Address),
    RiskClass(u32),
}

fn extend_instance_ttl(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
}

fn extend_persistent_ttl(env: &Env, key: &DataKey) {
    if env.storage().persistent().has(key) {
        env.storage()
            .persistent()
            .extend_ttl(key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND_TO);
    }
}

#[contract]
pub struct TrussCoreContract;

#[contractimpl]
impl TrussCoreContract {
    pub fn initialize(
        env: Env,
        admin: Address,
        guardian: Address,
        reflector_oracle: Address,
        max_staleness_secs: u64,
    ) -> Result<(), CoreError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(CoreError::AlreadyInitialized);
        }
        if max_staleness_secs == 0 || max_staleness_secs > 86_400 {
            return Err(CoreError::InvalidConfig);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Guardian, &guardian);
        env.storage().instance().set(&DataKey::Oracle, &reflector_oracle);
        env.storage()
            .instance()
            .set(&DataKey::MaxStalenessSecs, &max_staleness_secs);
        env.storage().instance().set(&DataKey::GlobalPaused, &false);
        env.storage().instance().set(&DataKey::BorrowPaused, &false);
        extend_instance_ttl(&env);

        CoreInitEvent {
            admin,
            guardian,
            oracle: reflector_oracle,
            max_staleness_secs,
        }
        .publish(&env);
        Ok(())
    }

    pub fn set_max_staleness(env: Env, max_staleness_secs: u64) -> Result<(), CoreError> {
        Self::require_admin(&env)?;
        if max_staleness_secs == 0 || max_staleness_secs > 86_400 {
            return Err(CoreError::InvalidConfig);
        }
        env.storage()
            .instance()
            .set(&DataKey::MaxStalenessSecs, &max_staleness_secs);
        extend_instance_ttl(&env);
        CoreStalenessEvent { max_staleness_secs }.publish(&env);
        Ok(())
    }

    pub fn max_staleness_secs(env: Env) -> Result<u64, CoreError> {
        env.storage()
            .instance()
            .get(&DataKey::MaxStalenessSecs)
            .ok_or(CoreError::NotInitialized)
    }

    pub fn set_asset(env: Env, cfg: AssetConfig) -> Result<(), CoreError> {
        Self::require_admin(&env)?;
        if cfg.decimals > 18 {
            return Err(CoreError::InvalidConfig);
        }
        let key = DataKey::Asset(cfg.asset.clone());
        env.storage().persistent().set(&key, &cfg);
        extend_persistent_ttl(&env, &key);
        extend_instance_ttl(&env);
        CoreAssetEvent {
            asset: cfg.asset,
            reflector_symbol: cfg.reflector_symbol,
            enabled: cfg.enabled,
            decimals: cfg.decimals,
        }
        .publish(&env);
        Ok(())
    }

    pub fn get_asset(env: Env, asset: Address) -> Option<AssetConfig> {
        let key = DataKey::Asset(asset);
        extend_persistent_ttl(&env, &key);
        env.storage().persistent().get(&key)
    }

    pub fn set_adapter(env: Env, cfg: AdapterConfig) -> Result<(), CoreError> {
        Self::require_admin(&env)?;
        let key = DataKey::Adapter(cfg.adapter.clone());
        env.storage().persistent().set(&key, &cfg);
        extend_persistent_ttl(&env, &key);
        extend_instance_ttl(&env);
        CoreAdapterEvent {
            adapter: cfg.adapter,
            protocol_id: cfg.protocol_id,
            instant_withdrawal: cfg.instant_withdrawal,
            collateral_eligible: cfg.collateral_eligible,
            enabled: cfg.enabled,
        }
        .publish(&env);
        Ok(())
    }

    pub fn get_adapter(env: Env, adapter: Address) -> Option<AdapterConfig> {
        let key = DataKey::Adapter(adapter);
        extend_persistent_ttl(&env, &key);
        env.storage().persistent().get(&key)
    }

    pub fn is_adapter_allowed(env: Env, adapter: Address) -> bool {
        match Self::get_adapter(env, adapter) {
            Some(cfg) => cfg.enabled,
            None => false,
        }
    }

    pub fn is_adapter_collateral_eligible(env: Env, adapter: Address) -> bool {
        match Self::get_adapter(env, adapter) {
            Some(cfg) => cfg.enabled && cfg.instant_withdrawal && cfg.collateral_eligible,
            None => false,
        }
    }

    pub fn set_risk_class(env: Env, class_id: u32, cfg: RiskClassConfig) -> Result<(), CoreError> {
        Self::require_admin(&env)?;
        if cfg.haircut_bps > 5_000
            || cfg.max_ltv_bps == 0
            || cfg.max_ltv_bps >= cfg.liquidation_threshold_bps
            || cfg.liquidation_threshold_bps > 9_500
            || cfg.liquidation_bonus_bps > 2_000
            || cfg.debt_ceiling < 0
        {
            return Err(CoreError::InvalidRiskParams);
        }
        let key = DataKey::RiskClass(class_id);
        env.storage().persistent().set(&key, &cfg);
        extend_persistent_ttl(&env, &key);
        extend_instance_ttl(&env);
        CoreRiskEvent {
            class_id,
            max_ltv_bps: cfg.max_ltv_bps,
            liquidation_threshold_bps: cfg.liquidation_threshold_bps,
            debt_ceiling: cfg.debt_ceiling,
        }
        .publish(&env);
        Ok(())
    }

    pub fn get_risk_class(env: Env, class_id: u32) -> Option<RiskClassConfig> {
        let key = DataKey::RiskClass(class_id);
        extend_persistent_ttl(&env, &key);
        env.storage().persistent().get(&key)
    }

    pub fn set_paused(
        env: Env,
        caller: Address,
        global_paused: bool,
        borrow_paused: bool,
    ) -> Result<(), CoreError> {
        caller.require_auth();
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(CoreError::NotInitialized)?;
        let guardian: Address = env
            .storage()
            .instance()
            .get(&DataKey::Guardian)
            .ok_or(CoreError::NotInitialized)?;

        // Guardian may trigger emergency pause; only admin may unpause.
        if caller == admin {
            env.storage()
                .instance()
                .set(&DataKey::GlobalPaused, &global_paused);
            env.storage()
                .instance()
                .set(&DataKey::BorrowPaused, &borrow_paused);
        } else if caller == guardian && (global_paused || borrow_paused) {
            if global_paused {
                env.storage().instance().set(&DataKey::GlobalPaused, &true);
            }
            if borrow_paused {
                env.storage().instance().set(&DataKey::BorrowPaused, &true);
            }
        } else {
            return Err(CoreError::Unauthorized);
        }
        extend_instance_ttl(&env);
        CorePauseEvent {
            caller,
            global_paused,
            borrow_paused,
        }
        .publish(&env);
        Ok(())
    }

    pub fn is_global_paused(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&DataKey::GlobalPaused)
            .unwrap_or(false)
    }

    pub fn is_borrow_paused(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&DataKey::BorrowPaused)
            .unwrap_or(false)
    }

    pub fn oracle(env: Env) -> Result<Address, CoreError> {
        env.storage()
            .instance()
            .get(&DataKey::Oracle)
            .ok_or(CoreError::NotInitialized)
    }

    pub fn admin(env: Env) -> Result<Address, CoreError> {
        env.storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(CoreError::NotInitialized)
    }

    fn require_admin(env: &Env) -> Result<(), CoreError> {
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(CoreError::NotInitialized)?;
        admin.require_auth();
        Ok(())
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{symbol_short, testutils::Address as _};

    #[test]
    fn initializes_and_enforces_pause_staleness_and_risk_rules() {
        let env = Env::default();
        env.mock_all_auths();
        let id = env.register(TrussCoreContract, ());
        let client = TrussCoreContractClient::new(&env, &id);

        let admin = Address::generate(&env);
        let guardian = Address::generate(&env);
        let oracle = Address::generate(&env);
        let asset = Address::generate(&env);
        let adapter = Address::generate(&env);

        client.initialize(&admin, &guardian, &oracle, &900);
        assert_eq!(client.oracle(), oracle);
        assert_eq!(client.max_staleness_secs(), 900);
        assert!(!client.is_global_paused());

        client.set_asset(&AssetConfig {
            asset: asset.clone(),
            reflector_symbol: symbol_short!("USDC"),
            enabled: true,
            decimals: 7,
        });
        assert!(client.get_asset(&asset).unwrap().enabled);

        client.set_adapter(&AdapterConfig {
            adapter: adapter.clone(),
            protocol_id: symbol_short!("blend_v2"),
            instant_withdrawal: true,
            collateral_eligible: true,
            enabled: true,
        });
        assert!(client.is_adapter_allowed(&adapter));
        assert!(client.is_adapter_collateral_eligible(&adapter));

        // Guardian can trigger emergency pause
        client.set_paused(&guardian, &true, &true);
        assert!(client.is_global_paused());
        assert!(client.is_borrow_paused());

        // Guardian cannot unpause
        let unpause_attempt = client.try_set_paused(&guardian, &false, &false);
        assert!(unpause_attempt.is_err());

        // Admin can unpause
        client.set_paused(&admin, &false, &false);
        assert!(!client.is_global_paused());

        // Invalid risk params (max_ltv >= liquidation_threshold) rejected
        let bad_risk = client.try_set_risk_class(
            &1,
            &RiskClassConfig {
                haircut_bps: 500,
                max_ltv_bps: 8000,
                liquidation_threshold_bps: 8000,
                liquidation_bonus_bps: 500,
                borrow_rate_bps: 400,
                debt_ceiling: 1_000_000_0000000,
            },
        );
        assert!(bad_risk.is_err());
    }
}
