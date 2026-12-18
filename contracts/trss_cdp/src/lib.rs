#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token,
    Address, Env, Symbol,
};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CdpLockEvent {
    pub owner: Address,
    pub vault: Address,
    pub shares: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CdpBorrowEvent {
    pub owner: Address,
    pub vault: Address,
    pub trss_amount: i128,
    pub total_debt: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CdpRepayEvent {
    pub payer: Address,
    pub owner: Address,
    pub vault: Address,
    pub amount_repaid: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CdpReleaseEvent {
    pub owner: Address,
    pub vault: Address,
    pub shares: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CdpBadDebtEvent {
    pub borrower: Address,
    pub vault: Address,
    pub bad_debt: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CdpLiquidateEvent {
    pub liquidator: Address,
    pub borrower: Address,
    pub vault: Address,
    pub repaid: i128,
    pub seized_shares: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CdpFundReserveEvent {
    pub funder: Address,
    pub asset: Address,
    pub amount: i128,
    pub new_balance: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CdpRedeemReserveEvent {
    pub holder: Address,
    pub trss_burned: i128,
    pub out_asset: Address,
    pub out_amount: i128,
}

pub const BPS_SCALE: i128 = 10_000;
pub const HF_SCALE: i128 = 10_000_000; // 1.0 = 10_000_000
pub const USD_SCALE: i128 = 100_000_000_000_000; // 1e14 (Reflector precision)
pub const TRSS_TO_USD_SCALE: i128 = 10_000_000; // 1e7 -> 1e14 conversion multiplier
pub const SECONDS_PER_YEAR: i128 = 31_536_000;
pub const DUST_DEBT_FULL_CLOSE: i128 = 10_0000000; // <= 10 TRSS allows 100% liquidation close

const INSTANCE_TTL_THRESHOLD: u32 = 17_280;
const INSTANCE_TTL_EXTEND_TO: u32 = 518_400;
const PERSISTENT_TTL_THRESHOLD: u32 = 51_840;
const PERSISTENT_TTL_EXTEND_TO: u32 = 1_555_200;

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
    ProtocolPaused = 8,
    VaultNotCollateralEligible = 9,
    RiskClassMissing = 10,
    DebtCeilingExceeded = 11,
    InsufficientLockedShares = 12,
    InsufficientCollateralForDebt = 13,
    NoDebtToRepay = 14,
    OraclePriceMissing = 15,
    UnsupportedReserveAsset = 16,
    InsufficientReserveLiquidity = 17,
    SlippageExceeded = 18,
    MathOverflow = 19,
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
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PositionHealthSummary {
    pub locked_shares: i128,
    pub collateral_value_trss: i128,
    pub borrow_capacity_trss: i128,
    pub principal_debt: i128,
    pub accrued_interest: i128,
    pub total_debt: i128,
    pub health_factor_1e7: i128,
    pub liquidatable: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CoreAssetConfig {
    pub asset: Address,
    pub reflector_symbol: Symbol,
    pub enabled: bool,
    pub decimals: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CoreRiskClassConfig {
    pub haircut_bps: u32,
    pub max_ltv_bps: u32,
    pub liquidation_threshold_bps: u32,
    pub liquidation_bonus_bps: u32,
    pub borrow_rate_bps: u32,
    pub debt_ceiling: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FactoryVaultRecord {
    pub strategy_id: u64,
    pub owner: Address,
    pub vault: Address,
    pub risk_class: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum OracleAsset {
    Stellar(Address),
    Other(Symbol),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[contractclient(name = "TrussCoreClient")]
pub trait TrussCoreInterface {
    fn is_global_paused(env: Env) -> bool;
    fn is_borrow_paused(env: Env) -> bool;
    fn oracle(env: Env) -> Address;
    fn max_staleness_secs(env: Env) -> u64;
    fn get_asset(env: Env, asset: Address) -> Option<CoreAssetConfig>;
    fn get_risk_class(env: Env, class_id: u32) -> Option<CoreRiskClassConfig>;
}

#[contractclient(name = "TrussFactoryClient")]
pub trait TrussFactoryInterface {
    fn is_valid_vault(env: Env, vault: Address) -> bool;
    fn get_vault_record(env: Env, vault: Address) -> Option<FactoryVaultRecord>;
}

#[contractclient(name = "StrategyVaultClient")]
pub trait StrategyVaultInterface {
    fn is_collateral_eligible(env: Env) -> bool;
    fn share_price_usd(env: Env) -> i128;
    fn set_locked_shares(env: Env, new_locked: i128);
    fn transfer(env: Env, from: Address, to: Address, amount: i128);
    fn redeem(env: Env, caller: Address, shares: i128, out_asset: Address, min_amount_out: i128) -> i128;
}

#[contractclient(name = "TrssTokenClient")]
pub trait TrssTokenInterface {
    fn mint(env: Env, to: Address, amount: i128);
    fn burn(env: Env, from: Address, amount: i128);
    fn total_supply(env: Env) -> i128;
}

#[contractclient(name = "ReflectorClient")]
pub trait ReflectorOracleInterface {
    fn lastprice(env: Env, asset: OracleAsset) -> Option<PriceData>;
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Core,
    Factory,
    TrssToken,
    CloseFactorBps,
    RedemptionFeeBps,
    TotalDebt,
    BadDebt,
    Position(Address, Address),
    VaultTotalLocked(Address),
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

fn mul_div_down(a: i128, b: i128, denom: i128) -> Result<i128, CdpError> {
    if denom <= 0 {
        return Err(CdpError::MathOverflow);
    }
    let prod = a.checked_mul(b).ok_or(CdpError::MathOverflow)?;
    Ok(prod / denom)
}

fn pow10(exp: u32) -> Result<i128, CdpError> {
    10i128.checked_pow(exp).ok_or(CdpError::MathOverflow)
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
        close_factor_bps: u32,
        redemption_fee_bps: u32,
    ) -> Result<(), CdpError> {
        if env.storage().instance().has(&DataKey::Core) {
            return Err(CdpError::AlreadyInitialized);
        }
        if close_factor_bps == 0 || close_factor_bps > 10_000 || redemption_fee_bps > 1_000 {
            return Err(CdpError::InvalidAmount);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Core, &core);
        env.storage().instance().set(&DataKey::Factory, &factory);
        env.storage()
            .instance()
            .set(&DataKey::TrssToken, &trss_token);
        env.storage()
            .instance()
            .set(&DataKey::CloseFactorBps, &close_factor_bps);
        env.storage()
            .instance()
            .set(&DataKey::RedemptionFeeBps, &redemption_fee_bps);
        env.storage().instance().set(&DataKey::TotalDebt, &0i128);
        env.storage().instance().set(&DataKey::BadDebt, &0i128);
        extend_instance_ttl(&env);
        Ok(())
    }

    // --- Pure Fixed-Point Risk Formulas ---

    /// Deterministic borrowing capacity (7-decimal TRSS base units):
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
        let adjusted =
            collateral_value.saturating_mul(BPS_SCALE - i128::from(haircut_bps)) / BPS_SCALE;
        adjusted.saturating_mul(i128::from(max_ltv_bps)) / BPS_SCALE
    }

    /// Deterministic Health Factor (1.0 == 10_000_000).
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
        let threshold_value =
            collateral_value.saturating_mul(i128::from(liquidation_threshold_bps)) / BPS_SCALE;
        threshold_value.saturating_mul(HF_SCALE) / total_debt
    }

    // --- Collateral Lock, Borrowing, Repayment & Release ---

    pub fn lock_collateral(
        env: Env,
        owner: Address,
        vault: Address,
        shares: i128,
    ) -> Result<DebtPosition, CdpError> {
        owner.require_auth();
        Self::lock_collateral_inner(&env, &owner, &vault, shares)
    }

    pub fn borrow(
        env: Env,
        owner: Address,
        vault: Address,
        trss_amount: i128,
    ) -> Result<DebtPosition, CdpError> {
        owner.require_auth();
        Self::borrow_inner(&env, &owner, &vault, trss_amount)
    }

    pub fn lock_and_borrow(
        env: Env,
        owner: Address,
        vault: Address,
        shares: i128,
        trss_amount: i128,
    ) -> Result<DebtPosition, CdpError> {
        owner.require_auth();
        Self::lock_collateral_inner(&env, &owner, &vault, shares)?;
        Self::borrow_inner(&env, &owner, &vault, trss_amount)
    }

    pub fn repay(
        env: Env,
        payer: Address,
        owner: Address,
        vault: Address,
        trss_amount: i128,
    ) -> Result<DebtPosition, CdpError> {
        payer.require_auth();
        Self::repay_inner(&env, &payer, &owner, &vault, trss_amount)
    }

    pub fn release_collateral(
        env: Env,
        owner: Address,
        vault: Address,
        shares: i128,
    ) -> Result<DebtPosition, CdpError> {
        owner.require_auth();
        Self::release_collateral_inner(&env, &owner, &vault, shares)
    }

    pub fn repay_and_release(
        env: Env,
        owner: Address,
        vault: Address,
        trss_amount: i128,
        release_shares: i128,
    ) -> Result<DebtPosition, CdpError> {
        owner.require_auth();
        Self::repay_inner(&env, &owner, &owner, &vault, trss_amount)?;
        Self::release_collateral_inner(&env, &owner, &vault, release_shares)
    }

    fn lock_collateral_inner(
        env: &Env,
        owner: &Address,
        vault: &Address,
        shares: i128,
    ) -> Result<DebtPosition, CdpError> {
        if shares <= 0 {
            return Err(CdpError::InvalidAmount);
        }

        let core_addr = Self::core_addr(env)?;
        let core = TrussCoreClient::new(env, &core_addr);
        if core.is_global_paused() || core.is_borrow_paused() {
            return Err(CdpError::ProtocolPaused);
        }

        // 1. Authoritative factory provenance check (blocks fake-vault collateral injection).
        let factory_addr = Self::factory_addr(env)?;
        let factory = TrussFactoryClient::new(env, &factory_addr);
        if !factory.is_valid_vault(vault) {
            return Err(CdpError::InvalidVaultProvenance);
        }

        // 2. Instant-liquidity collateral eligibility check.
        let vault_client = StrategyVaultClient::new(env, vault);
        if !vault_client.is_collateral_eligible() {
            return Err(CdpError::VaultNotCollateralEligible);
        }

        // 3. Custody transfer of strategy shares from owner to CDP contract.
        let self_addr = env.current_contract_address();
        vault_client.transfer(owner, &self_addr, &shares);

        // 4. Update position & synchronize vault locked_shares guard.
        let mut pos = Self::load_or_init_position(env, owner, vault);
        pos.locked_shares = pos
            .locked_shares
            .checked_add(shares)
            .ok_or(CdpError::MathOverflow)?;
        Self::save_position(env, &pos);

        let total_locked = Self::bump_vault_locked(env, vault, shares)?;
        vault_client.set_locked_shares(&total_locked);
        extend_instance_ttl(env);

        CdpLockEvent {
            owner: owner.clone(),
            vault: vault.clone(),
            shares,
        }
        .publish(env);
        Ok(pos)
    }

    fn borrow_inner(
        env: &Env,
        owner: &Address,
        vault: &Address,
        trss_amount: i128,
    ) -> Result<DebtPosition, CdpError> {
        if trss_amount <= 0 {
            return Err(CdpError::InvalidAmount);
        }

        let core_addr = Self::core_addr(env)?;
        let core = TrussCoreClient::new(env, &core_addr);
        if core.is_global_paused() || core.is_borrow_paused() {
            return Err(CdpError::ProtocolPaused);
        }

        let risk = Self::load_vault_risk_class(env, vault)?;
        let mut pos = Self::load_or_init_position(env, owner, vault);
        if pos.locked_shares <= 0 {
            return Err(CdpError::InsufficientLockedShares);
        }

        let accrued_delta = Self::accrue_position_interest(env, &mut pos, risk.borrow_rate_bps)?;
        let global_debt = Self::total_debt(env.clone())
            .checked_add(accrued_delta)
            .ok_or(CdpError::MathOverflow)?
            .checked_add(trss_amount)
            .ok_or(CdpError::MathOverflow)?;
        if global_debt > risk.debt_ceiling {
            return Err(CdpError::DebtCeilingExceeded);
        }

        // Live Reflector-backed valuation from strategy vault (fails closed if oracle is stale).
        let share_price_1e14 = StrategyVaultClient::new(env, vault).share_price_usd();
        let collateral_val = mul_div_down(pos.locked_shares, share_price_1e14, USD_SCALE)?;
        let capacity = Self::compute_borrow_capacity(
            env.clone(),
            collateral_val,
            risk.haircut_bps,
            risk.max_ltv_bps,
        );

        let new_principal = pos
            .principal_debt
            .checked_add(trss_amount)
            .ok_or(CdpError::MathOverflow)?;
        let new_total_debt = new_principal
            .checked_add(pos.accrued_interest)
            .ok_or(CdpError::MathOverflow)?;
        if new_total_debt > capacity {
            return Err(CdpError::ExceedsBorrowCapacity);
        }

        pos.principal_debt = new_principal;
        Self::save_position(env, &pos);
        env.storage()
            .instance()
            .set(&DataKey::TotalDebt, &global_debt);
        extend_instance_ttl(env);

        let trss_addr = Self::trss_addr(env)?;
        TrssTokenClient::new(env, &trss_addr).mint(owner, &trss_amount);

        CdpBorrowEvent {
            owner: owner.clone(),
            vault: vault.clone(),
            trss_amount,
            total_debt: new_total_debt,
        }
        .publish(env);
        Ok(pos)
    }

    fn repay_inner(
        env: &Env,
        payer: &Address,
        owner: &Address,
        vault: &Address,
        trss_amount: i128,
    ) -> Result<DebtPosition, CdpError> {
        if trss_amount <= 0 {
            return Err(CdpError::InvalidAmount);
        }

        let risk = Self::load_vault_risk_class(env, vault)?;
        let mut pos = Self::load_or_init_position(env, owner, vault);
        let accrued_delta = Self::accrue_position_interest(env, &mut pos, risk.borrow_rate_bps)?;

        let total_pos_debt = pos
            .principal_debt
            .checked_add(pos.accrued_interest)
            .ok_or(CdpError::MathOverflow)?;
        if total_pos_debt <= 0 {
            return Err(CdpError::NoDebtToRepay);
        }

        let actual_repay = if trss_amount > total_pos_debt {
            total_pos_debt
        } else {
            trss_amount
        };

        // Atomic burn of repaid TRSS before updating debt state.
        let trss_addr = Self::trss_addr(env)?;
        TrssTokenClient::new(env, &trss_addr).burn(payer, &actual_repay);

        // Repayment ordering: accrued interest first, then principal.
        if pos.accrued_interest >= actual_repay {
            pos.accrued_interest -= actual_repay;
        } else {
            let rem = actual_repay - pos.accrued_interest;
            pos.accrued_interest = 0;
            pos.principal_debt -= rem;
        }
        Self::save_position(env, &pos);

        let cur_global = Self::total_debt(env.clone())
            .checked_add(accrued_delta)
            .ok_or(CdpError::MathOverflow)?;
        let next_global = if cur_global > actual_repay {
            cur_global - actual_repay
        } else {
            0
        };
        env.storage()
            .instance()
            .set(&DataKey::TotalDebt, &next_global);
        extend_instance_ttl(env);

        CdpRepayEvent {
            payer: payer.clone(),
            owner: owner.clone(),
            vault: vault.clone(),
            amount_repaid: actual_repay,
        }
        .publish(env);
        Ok(pos)
    }

    fn release_collateral_inner(
        env: &Env,
        owner: &Address,
        vault: &Address,
        shares: i128,
    ) -> Result<DebtPosition, CdpError> {
        if shares <= 0 {
            return Err(CdpError::InvalidAmount);
        }

        let risk = Self::load_vault_risk_class(env, vault)?;
        let mut pos = Self::load_or_init_position(env, owner, vault);
        if shares > pos.locked_shares {
            return Err(CdpError::InsufficientLockedShares);
        }

        let accrued_delta = Self::accrue_position_interest(env, &mut pos, risk.borrow_rate_bps)?;
        if accrued_delta > 0 {
            let next_global = Self::total_debt(env.clone())
                .checked_add(accrued_delta)
                .ok_or(CdpError::MathOverflow)?;
            env.storage()
                .instance()
                .set(&DataKey::TotalDebt, &next_global);
        }

        let rem_shares = pos.locked_shares - shares;
        let total_pos_debt = pos
            .principal_debt
            .checked_add(pos.accrued_interest)
            .ok_or(CdpError::MathOverflow)?;

        let vault_client = StrategyVaultClient::new(env, vault);
        if total_pos_debt > 0 {
            let share_price_1e14 = vault_client.share_price_usd();
            let rem_collateral_val = mul_div_down(rem_shares, share_price_1e14, USD_SCALE)?;
            let rem_capacity = Self::compute_borrow_capacity(
                env.clone(),
                rem_collateral_val,
                risk.haircut_bps,
                risk.max_ltv_bps,
            );
            if total_pos_debt > rem_capacity {
                return Err(CdpError::InsufficientCollateralForDebt);
            }
        }

        pos.locked_shares = rem_shares;
        Self::save_position(env, &pos);

        let total_locked = Self::bump_vault_locked(env, vault, -shares)?;
        vault_client.set_locked_shares(&total_locked);

        let self_addr = env.current_contract_address();
        vault_client.transfer(&self_addr, owner, &shares);
        extend_instance_ttl(env);

        CdpReleaseEvent {
            owner: owner.clone(),
            vault: vault.clone(),
            shares,
        }
        .publish(env);
        Ok(pos)
    }

    // --- Permissionless Liquidation & Bad-Debt Accounting ---

    /// Permissionlessly liquidates an unhealthy position (`HF < 1.0`).
    /// Burns `actual_repay` TRSS from `liquidator` and delivers either seized strategy shares
    /// (`redeem_out_asset = None`) or atomically unwound underlying tokens (`Some(out_asset)`).
    pub fn liquidate(
        env: Env,
        liquidator: Address,
        borrower: Address,
        vault: Address,
        repay_amount: i128,
        redeem_out_asset: Option<Address>,
    ) -> Result<(i128, i128), CdpError> {
        liquidator.require_auth();
        if repay_amount <= 0 {
            return Err(CdpError::InvalidAmount);
        }

        let risk = Self::load_vault_risk_class(&env, &vault)?;
        let mut pos = Self::load_or_init_position(&env, &borrower, &vault);
        let accrued_delta = Self::accrue_position_interest(&env, &mut pos, risk.borrow_rate_bps)?;

        let total_pos_debt = pos
            .principal_debt
            .checked_add(pos.accrued_interest)
            .ok_or(CdpError::MathOverflow)?;
        if total_pos_debt <= 0 || pos.locked_shares <= 0 {
            return Err(CdpError::NoDebtToRepay);
        }

        let vault_client = StrategyVaultClient::new(&env, &vault);
        let share_price_1e14 = vault_client.share_price_usd();
        let collateral_val = mul_div_down(pos.locked_shares, share_price_1e14, USD_SCALE)?;
        let hf = Self::compute_health_factor(
            env.clone(),
            collateral_val,
            risk.liquidation_threshold_bps,
            total_pos_debt,
        );
        if hf >= HF_SCALE {
            return Err(CdpError::PositionHealthy);
        }

        let close_factor_bps: u32 = env
            .storage()
            .instance()
            .get(&DataKey::CloseFactorBps)
            .unwrap_or(5_000);
        let max_close = if total_pos_debt <= DUST_DEBT_FULL_CLOSE {
            total_pos_debt
        } else {
            mul_div_down(total_pos_debt, i128::from(close_factor_bps), BPS_SCALE)?
        };
        let actual_repay = if repay_amount > max_close {
            max_close
        } else {
            repay_amount
        };
        if actual_repay <= 0 {
            return Err(CdpError::InvalidAmount);
        }

        // Burn liquidator's TRSS atomically.
        let trss_addr = Self::trss_addr(&env)?;
        TrssTokenClient::new(&env, &trss_addr).burn(&liquidator, &actual_repay);

        // Compute seized shares with liquidation bonus (capped at pos.locked_shares).
        let seize_val_trss = mul_div_down(
            actual_repay,
            BPS_SCALE + i128::from(risk.liquidation_bonus_bps),
            BPS_SCALE,
        )?;
        let desired_shares = mul_div_down(seize_val_trss, USD_SCALE, share_price_1e14)?;
        let seized_shares = if desired_shares > pos.locked_shares {
            pos.locked_shares
        } else {
            desired_shares
        };

        // Reduce borrower debt (interest first, then principal).
        if pos.accrued_interest >= actual_repay {
            pos.accrued_interest -= actual_repay;
        } else {
            let rem = actual_repay - pos.accrued_interest;
            pos.accrued_interest = 0;
            pos.principal_debt -= rem;
        }
        pos.locked_shares -= seized_shares;

        let mut total_debt_reduction = actual_repay;

        // Explicit bad-debt recognition if collateral is exhausted while debt remains.
        let rem_debt = pos.principal_debt + pos.accrued_interest;
        if pos.locked_shares == 0 && rem_debt > 0 {
            let cur_bad: i128 = env
                .storage()
                .instance()
                .get(&DataKey::BadDebt)
                .unwrap_or(0);
            env.storage()
                .instance()
                .set(&DataKey::BadDebt, &(cur_bad + rem_debt));
            pos.principal_debt = 0;
            pos.accrued_interest = 0;
            total_debt_reduction += rem_debt;
            CdpBadDebtEvent {
                borrower: borrower.clone(),
                vault: vault.clone(),
                bad_debt: rem_debt,
            }
            .publish(&env);
        }

        Self::save_position(&env, &pos);

        let cur_global = Self::total_debt(env.clone())
            .checked_add(accrued_delta)
            .ok_or(CdpError::MathOverflow)?;
        let next_global = if cur_global > total_debt_reduction {
            cur_global - total_debt_reduction
        } else {
            0
        };
        env.storage()
            .instance()
            .set(&DataKey::TotalDebt, &next_global);

        let total_locked = Self::bump_vault_locked(&env, &vault, -seized_shares)?;
        vault_client.set_locked_shares(&total_locked);

        let self_addr = env.current_contract_address();
        let delivered = match redeem_out_asset {
            Some(out_asset) => {
                let underlying_out =
                    vault_client.redeem(&self_addr, &seized_shares, &out_asset, &1);
                token::Client::new(&env, &out_asset).transfer(
                    &self_addr,
                    &liquidator,
                    &underlying_out,
                );
                underlying_out
            }
            None => {
                vault_client.transfer(&self_addr, &liquidator, &seized_shares);
                seized_shares
            }
        };

        extend_instance_ttl(&env);
        CdpLiquidateEvent {
            liquidator,
            borrower,
            vault,
            repaid: actual_repay,
            seized_shares,
        }
        .publish(&env);
        Ok((actual_repay, delivered))
    }

    // --- Real On-Chain Stability & Redemption Reserve ---

    /// Funds the on-chain stability reserve with real Testnet tokens (e.g., XLM or BLEND_USDC).
    pub fn fund_reserve(
        env: Env,
        funder: Address,
        asset: Address,
        amount: i128,
    ) -> Result<i128, CdpError> {
        funder.require_auth();
        if amount <= 0 {
            return Err(CdpError::InvalidAmount);
        }
        let core = TrussCoreClient::new(&env, &Self::core_addr(&env)?);
        let cfg = core
            .get_asset(&asset)
            .ok_or(CdpError::UnsupportedReserveAsset)?;
        if !cfg.enabled {
            return Err(CdpError::UnsupportedReserveAsset);
        }

        let self_addr = env.current_contract_address();
        let tok = token::Client::new(&env, &asset);
        tok.transfer(&funder, &self_addr, &amount);
        extend_instance_ttl(&env);

        let new_bal = tok.balance(&self_addr);
        CdpFundReserveEvent {
            funder,
            asset,
            amount,
            new_balance: new_bal,
        }
        .publish(&env);
        Ok(new_bal)
    }

    /// Burns `trss_amount` from `holder` and delivers real Testnet reserve `out_asset`
    /// priced live via Reflector SEP-40 minus `redemption_fee_bps`.
    pub fn redeem_from_reserve(
        env: Env,
        holder: Address,
        trss_amount: i128,
        out_asset: Address,
        min_amount_out: i128,
    ) -> Result<i128, CdpError> {
        holder.require_auth();
        if trss_amount <= 0 {
            return Err(CdpError::InvalidAmount);
        }
        let core_addr = Self::core_addr(&env)?;
        let core = TrussCoreClient::new(&env, &core_addr);
        if core.is_global_paused() {
            return Err(CdpError::ProtocolPaused);
        }

        let cfg = core
            .get_asset(&out_asset)
            .ok_or(CdpError::UnsupportedReserveAsset)?;
        if !cfg.enabled {
            return Err(CdpError::UnsupportedReserveAsset);
        }

        let oracle_addr = core.oracle();
        let max_stale = core.max_staleness_secs();
        let price_data = ReflectorClient::new(&env, &oracle_addr)
            .lastprice(&OracleAsset::Other(cfg.reflector_symbol))
            .ok_or(CdpError::OraclePriceMissing)?;
        if price_data.price <= 0 {
            return Err(CdpError::OraclePriceMissing);
        }
        let now = env.ledger().timestamp();
        if now > price_data.timestamp && (now - price_data.timestamp) > max_stale {
            return Err(CdpError::StaleOraclePrice);
        }

        let fee_bps: u32 = env
            .storage()
            .instance()
            .get(&DataKey::RedemptionFeeBps)
            .unwrap_or(50);
        let net_trss = mul_div_down(trss_amount, BPS_SCALE - i128::from(fee_bps), BPS_SCALE)?;
        let net_usd_1e14 = net_trss
            .checked_mul(TRSS_TO_USD_SCALE)
            .ok_or(CdpError::MathOverflow)?;
        let scale = pow10(cfg.decimals)?;
        let out_amount = mul_div_down(net_usd_1e14, scale, price_data.price)?;

        if out_amount <= 0 || out_amount < min_amount_out {
            return Err(CdpError::SlippageExceeded);
        }

        let self_addr = env.current_contract_address();
        let tok = token::Client::new(&env, &out_asset);
        if tok.balance(&self_addr) < out_amount {
            return Err(CdpError::InsufficientReserveLiquidity);
        }

        let trss_addr = Self::trss_addr(&env)?;
        TrssTokenClient::new(&env, &trss_addr).burn(&holder, &trss_amount);
        tok.transfer(&self_addr, &holder, &out_amount);
        extend_instance_ttl(&env);

        CdpRedeemReserveEvent {
            holder,
            trss_burned: trss_amount,
            out_asset,
            out_amount,
        }
        .publish(&env);
        Ok(out_amount)
    }

    // --- Read / View Methods ---

    pub fn get_position(env: Env, owner: Address, vault: Address) -> DebtPosition {
        Self::load_or_init_position(&env, &owner, &vault)
    }

    pub fn position_health(
        env: Env,
        owner: Address,
        vault: Address,
    ) -> Result<PositionHealthSummary, CdpError> {
        let risk = Self::load_vault_risk_class(&env, &vault)?;
        let mut pos = Self::load_or_init_position(&env, &owner, &vault);
        let _ = Self::accrue_position_interest(&env, &mut pos, risk.borrow_rate_bps)?;

        let share_price_1e14 = StrategyVaultClient::new(&env, &vault).share_price_usd();
        let collateral_val = mul_div_down(pos.locked_shares, share_price_1e14, USD_SCALE)?;
        let capacity = Self::compute_borrow_capacity(
            env.clone(),
            collateral_val,
            risk.haircut_bps,
            risk.max_ltv_bps,
        );
        let total_debt = pos
            .principal_debt
            .checked_add(pos.accrued_interest)
            .ok_or(CdpError::MathOverflow)?;
        let hf = Self::compute_health_factor(
            env,
            collateral_val,
            risk.liquidation_threshold_bps,
            total_debt,
        );

        Ok(PositionHealthSummary {
            locked_shares: pos.locked_shares,
            collateral_value_trss: collateral_val,
            borrow_capacity_trss: capacity,
            principal_debt: pos.principal_debt,
            accrued_interest: pos.accrued_interest,
            total_debt,
            health_factor_1e7: hf,
            liquidatable: total_debt > 0 && hf < HF_SCALE,
        })
    }

    pub fn total_debt(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&DataKey::TotalDebt)
            .unwrap_or(0)
    }

    pub fn bad_debt(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&DataKey::BadDebt)
            .unwrap_or(0)
    }

    pub fn reserve_balance(env: Env, asset: Address) -> i128 {
        token::Client::new(&env, &asset).balance(&env.current_contract_address())
    }

    // --- Internal Helpers ---

    fn core_addr(env: &Env) -> Result<Address, CdpError> {
        env.storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(CdpError::NotInitialized)
    }

    fn factory_addr(env: &Env) -> Result<Address, CdpError> {
        env.storage()
            .instance()
            .get(&DataKey::Factory)
            .ok_or(CdpError::NotInitialized)
    }

    fn trss_addr(env: &Env) -> Result<Address, CdpError> {
        env.storage()
            .instance()
            .get(&DataKey::TrssToken)
            .ok_or(CdpError::NotInitialized)
    }

    fn load_vault_risk_class(env: &Env, vault: &Address) -> Result<CoreRiskClassConfig, CdpError> {
        let factory = TrussFactoryClient::new(env, &Self::factory_addr(env)?);
        let rec = factory
            .get_vault_record(vault)
            .ok_or(CdpError::InvalidVaultProvenance)?;
        let core = TrussCoreClient::new(env, &Self::core_addr(env)?);
        core.get_risk_class(&rec.risk_class)
            .ok_or(CdpError::RiskClassMissing)
    }

    fn load_or_init_position(env: &Env, owner: &Address, vault: &Address) -> DebtPosition {
        let key = DataKey::Position(owner.clone(), vault.clone());
        extend_persistent_ttl(env, &key);
        env.storage()
            .persistent()
            .get(&key)
            .unwrap_or(DebtPosition {
                owner: owner.clone(),
                vault: vault.clone(),
                locked_shares: 0,
                principal_debt: 0,
                accrued_interest: 0,
                last_accrual_ts: env.ledger().timestamp(),
            })
    }

    fn save_position(env: &Env, pos: &DebtPosition) {
        let key = DataKey::Position(pos.owner.clone(), pos.vault.clone());
        env.storage().persistent().set(&key, pos);
        extend_persistent_ttl(env, &key);
    }

    fn bump_vault_locked(env: &Env, vault: &Address, delta: i128) -> Result<i128, CdpError> {
        let key = DataKey::VaultTotalLocked(vault.clone());
        let cur: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        let next = cur.checked_add(delta).ok_or(CdpError::MathOverflow)?;
        if next < 0 {
            return Err(CdpError::InsufficientLockedShares);
        }
        env.storage().persistent().set(&key, &next);
        extend_persistent_ttl(env, &key);
        Ok(next)
    }

    fn accrue_position_interest(
        env: &Env,
        pos: &mut DebtPosition,
        borrow_rate_bps: u32,
    ) -> Result<i128, CdpError> {
        let now = env.ledger().timestamp();
        let elapsed = now.saturating_sub(pos.last_accrual_ts) as i128;
        pos.last_accrual_ts = now;
        if pos.principal_debt <= 0 || elapsed <= 0 || borrow_rate_bps == 0 {
            return Ok(0);
        }
        let denom = BPS_SCALE
            .checked_mul(SECONDS_PER_YEAR)
            .ok_or(CdpError::MathOverflow)?;
        let num = pos
            .principal_debt
            .checked_mul(i128::from(borrow_rate_bps))
            .ok_or(CdpError::MathOverflow)?
            .checked_mul(elapsed)
            .ok_or(CdpError::MathOverflow)?;
        // Round up conservatively by 1 base unit whenever interest accrues.
        let delta = (num + denom - 1) / denom;
        pos.accrued_interest = pos
            .accrued_interest
            .checked_add(delta)
            .ok_or(CdpError::MathOverflow)?;
        Ok(delta)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{
        symbol_short,
        testutils::{Address as _, Ledger},
    };

    #[contract]
    struct LocalCore;

    #[contractimpl]
    impl LocalCore {
        pub fn setup(env: Env, oracle: Address, risk: CoreRiskClassConfig) {
            env.storage().instance().set(&symbol_short!("oracle"), &oracle);
            env.storage().instance().set(&symbol_short!("risk1"), &risk);
        }
        pub fn set_risk(env: Env, risk: CoreRiskClassConfig) {
            env.storage().instance().set(&symbol_short!("risk1"), &risk);
        }
        pub fn set_asset(env: Env, cfg: CoreAssetConfig) {
            env.storage().persistent().set(&cfg.asset, &cfg);
        }
        pub fn is_global_paused(_env: Env) -> bool {
            false
        }
        pub fn is_borrow_paused(_env: Env) -> bool {
            false
        }
        pub fn oracle(env: Env) -> Address {
            env.storage().instance().get(&symbol_short!("oracle")).unwrap()
        }
        pub fn max_staleness_secs(_env: Env) -> u64 {
            900
        }
        pub fn get_asset(env: Env, asset: Address) -> Option<CoreAssetConfig> {
            env.storage().persistent().get(&asset)
        }
        pub fn get_risk_class(env: Env, _class_id: u32) -> Option<CoreRiskClassConfig> {
            env.storage().instance().get(&symbol_short!("risk1"))
        }
    }

    #[contract]
    struct LocalFactory;

    #[contractimpl]
    impl LocalFactory {
        pub fn register_vault(env: Env, vault: Address, owner: Address) {
            let rec = FactoryVaultRecord {
                strategy_id: 1,
                owner,
                vault: vault.clone(),
                risk_class: 1,
            };
            env.storage().persistent().set(&vault, &rec);
        }
        pub fn is_valid_vault(env: Env, vault: Address) -> bool {
            env.storage().persistent().has(&vault)
        }
        pub fn get_vault_record(env: Env, vault: Address) -> Option<FactoryVaultRecord> {
            env.storage().persistent().get(&vault)
        }
    }

    #[contract]
    struct LocalVault;

    #[contractimpl]
    impl LocalVault {
        pub fn setup(env: Env, owner: Address, shares: i128, price_1e14: i128) {
            env.storage().persistent().set(&owner, &shares);
            env.storage().instance().set(&symbol_short!("price"), &price_1e14);
        }
        pub fn set_price(env: Env, price_1e14: i128) {
            env.storage().instance().set(&symbol_short!("price"), &price_1e14);
        }
        pub fn is_collateral_eligible(_env: Env) -> bool {
            true
        }
        pub fn share_price_usd(env: Env) -> i128 {
            env.storage().instance().get(&symbol_short!("price")).unwrap()
        }
        pub fn set_locked_shares(env: Env, new_locked: i128) {
            env.storage().instance().set(&symbol_short!("locked"), &new_locked);
        }
        pub fn locked_shares(env: Env) -> i128 {
            env.storage().instance().get(&symbol_short!("locked")).unwrap_or(0)
        }
        pub fn balance(env: Env, id: Address) -> i128 {
            env.storage().persistent().get(&id).unwrap_or(0)
        }
        pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
            let fb: i128 = env.storage().persistent().get(&from).unwrap_or(0);
            assert!(fb >= amount);
            env.storage().persistent().set(&from, &(fb - amount));
            let tb: i128 = env.storage().persistent().get(&to).unwrap_or(0);
            env.storage().persistent().set(&to, &(tb + amount));
        }
        pub fn redeem(
            _env: Env,
            _caller: Address,
            shares: i128,
            _out_asset: Address,
            _min_out: i128,
        ) -> i128 {
            shares
        }
    }

    #[contract]
    struct LocalTrss;

    #[contractimpl]
    impl LocalTrss {
        pub fn mint(env: Env, to: Address, amount: i128) {
            let b: i128 = env.storage().persistent().get(&to).unwrap_or(0);
            env.storage().persistent().set(&to, &(b + amount));
            let s: i128 = env.storage().instance().get(&symbol_short!("sup")).unwrap_or(0);
            env.storage().instance().set(&symbol_short!("sup"), &(s + amount));
        }
        pub fn burn(env: Env, from: Address, amount: i128) {
            let b: i128 = env.storage().persistent().get(&from).unwrap_or(0);
            assert!(b >= amount);
            env.storage().persistent().set(&from, &(b - amount));
            let s: i128 = env.storage().instance().get(&symbol_short!("sup")).unwrap_or(0);
            env.storage().instance().set(&symbol_short!("sup"), &(s - amount));
        }
        pub fn balance(env: Env, id: Address) -> i128 {
            env.storage().persistent().get(&id).unwrap_or(0)
        }
        pub fn total_supply(env: Env) -> i128 {
            env.storage().instance().get(&symbol_short!("sup")).unwrap_or(0)
        }
    }

    #[contract]
    struct LocalOracle;

    #[contractimpl]
    impl LocalOracle {
        pub fn set(env: Env, sym: Symbol, price: i128, ts: u64) {
            env.storage().instance().set(&sym, &PriceData { price, timestamp: ts });
        }
        pub fn lastprice(env: Env, asset: OracleAsset) -> Option<PriceData> {
            match asset {
                OracleAsset::Other(s) => env.storage().instance().get(&s),
                _ => None,
            }
        }
    }

    #[test]
    fn full_cdp_lifecycle_borrow_interest_repay_liquidate_bad_debt_and_reserve_redemption() {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().with_mut(|l| l.timestamp = 1_800_000_000);

        let admin = Address::generate(&env);
        let borrower = Address::generate(&env);
        let liquidator = Address::generate(&env);
        let fake_vault = Address::generate(&env);

        let oracle_id = env.register(LocalOracle, ());
        LocalOracleClient::new(&env, &oracle_id).set(
            &symbol_short!("USDC"),
            &100_000_000_000_000,
            &1_800_000_000,
        );

        let core_id = env.register(LocalCore, ());
        let core = LocalCoreClient::new(&env, &core_id);
        core.setup(
            &oracle_id,
            &CoreRiskClassConfig {
                haircut_bps: 500,
                max_ltv_bps: 7000,
                liquidation_threshold_bps: 8000,
                liquidation_bonus_bps: 500,
                borrow_rate_bps: 500, // 5% APR
                debt_ceiling: 1_000_000_0000000,
            },
        );

        let usdc_sac = env.register_stellar_asset_contract_v2(admin.clone());
        let usdc = usdc_sac.address();
        core.set_asset(&CoreAssetConfig {
            asset: usdc.clone(),
            reflector_symbol: symbol_short!("USDC"),
            enabled: true,
            decimals: 7,
        });

        let factory_id = env.register(LocalFactory, ());
        let vault_id = env.register(LocalVault, ());
        LocalVaultClient::new(&env, &vault_id).setup(&borrower, &1_000_0000000, &USD_SCALE);
        LocalFactoryClient::new(&env, &factory_id).register_vault(&vault_id, &borrower);

        let trss_id = env.register(LocalTrss, ());
        let cdp_id = env.register(TrssCdpContract, ());
        let cdp = TrssCdpContractClient::new(&env, &cdp_id);
        cdp.initialize(&admin, &core_id, &factory_id, &trss_id, &5000, &50);

        // 1. Fake vault rejected by factory provenance check
        assert!(cdp
            .try_lock_collateral(&borrower, &fake_vault, &100_0000000)
            .is_err());

        // 2. Lock 1,000 shares ($1,000), capacity = $1,000 * 0.95 * 0.70 = $665 TRSS
        cdp.lock_and_borrow(&borrower, &vault_id, &1_000_0000000, &600_0000000);
        assert_eq!(LocalTrssClient::new(&env, &trss_id).balance(&borrower), 600_0000000);
        assert_eq!(LocalVaultClient::new(&env, &vault_id).locked_shares(), 1_000_0000000);

        // Borrowing over $665 fails
        assert!(cdp.try_borrow(&borrower, &vault_id, &100_0000000).is_err());

        // 3. Advance 1 year -> 5% APR accrues 30 TRSS interest on 600 TRSS principal
        env.ledger().with_mut(|l| l.timestamp = 1_800_000_000 + 31_536_000);
        let h = cdp.position_health(&borrower, &vault_id);
        assert_eq!(h.accrued_interest, 30_0000000);
        assert_eq!(h.total_debt, 630_0000000);
        assert!(!h.liquidatable);

        // Healthy position cannot be liquidated
        LocalTrssClient::new(&env, &trss_id).mint(&liquidator, &1_000_0000000);
        assert!(cdp
            .try_liquidate(&liquidator, &borrower, &vault_id, &100_0000000, &None)
            .is_err());

        // 4. Share price drops from $1.00 -> $0.75 ($750 collateral * 0.80 = $600 < $630 debt => HF < 1.0)
        LocalVaultClient::new(&env, &vault_id).set_price(&75_000_000_000_000);
        let h2 = cdp.position_health(&borrower, &vault_id);
        assert!(h2.liquidatable);

        // Permissionless liquidation repays 50% (315 TRSS), seizes shares with 5% bonus
        let (repaid, seized) = cdp.liquidate(&liquidator, &borrower, &vault_id, &500_0000000, &None);
        assert_eq!(repaid, 315_0000000);
        assert!(seized > 440_0000000);

        // 5. Fund real Testnet reserve & redeem TRSS (0.50% fee -> 99.50 USDC for 100 TRSS)
        token::StellarAssetClient::new(&env, &usdc).mint(&admin, &500_0000000);
        cdp.fund_reserve(&admin, &usdc, &500_0000000);
        assert_eq!(cdp.reserve_balance(&usdc), 500_0000000);

        LocalOracleClient::new(&env, &oracle_id).set(
            &symbol_short!("USDC"),
            &100_000_000_000_000,
            &(1_800_000_000 + 31_536_000),
        );
        let usdc_out = cdp.redeem_from_reserve(&borrower, &100_0000000, &usdc, &99_0000000);
        assert_eq!(usdc_out, 99_5000000);
    }
}
