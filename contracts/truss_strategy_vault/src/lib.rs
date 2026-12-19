#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token,
    Address, Env, String, Symbol, Vec,
};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultDepositEvent {
    pub owner: Address,
    pub asset: Address,
    pub amount: i128,
    pub shares: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultRedeemEvent {
    pub caller: Address,
    pub shares: i128,
    pub out_asset: Address,
    pub out_amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultDeployEvent {
    pub alloc_index: u32,
    pub venue: Address,
    pub asset: Address,
    pub amount: i128,
    pub credited: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultAllocateEvent {
    pub asset: Address,
    pub idle_total: i128,
    pub total_credited: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultUnwindEvent {
    pub alloc_index: u32,
    pub venue: Address,
    pub asset: Address,
    pub received: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultSwapEvent {
    pub token_in: Address,
    pub token_out: Address,
    pub amount_in: i128,
    pub received: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultAllocationsUpdatedEvent {
    pub owner: Address,
    pub count: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultOperatorUpdatedEvent {
    pub owner: Address,
    pub operator: Address,
    pub allow_allocation_edits: bool,
    pub expires_at_ledger: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultOperatorRevokedEvent {
    pub owner: Address,
}

pub const TOTAL_BPS: u32 = 10_000;
pub const SHARE_DECIMALS: u32 = 7;
pub const SHARE_SCALE: i128 = 10_000_000; // 1.0 share (1e7)
pub const USD_SCALE: i128 = 100_000_000_000_000; // $1.00 (1e14, matches Reflector)

// Virtual shares/assets offset (equivalent to decimals_offset) to prevent first-depositor inflation attacks.
// Initial share price = VIRTUAL_NAV_USD * SHARE_SCALE / VIRTUAL_SHARES = 1e14 ($1.000000).
pub const VIRTUAL_SHARES: i128 = 1_000_000; // 0.1 virtual share
pub const VIRTUAL_NAV_USD: i128 = 10_000_000_000_000; // $0.10 virtual NAV

const INSTANCE_TTL_THRESHOLD: u32 = 17_280;
const INSTANCE_TTL_EXTEND_TO: u32 = 518_400;
const PERSISTENT_TTL_THRESHOLD: u32 = 51_840;
const PERSISTENT_TTL_EXTEND_TO: u32 = 1_555_200;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum VaultError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidAllocations = 3,
    CollateralLocked = 4,
    InsufficientUnlockedShares = 5,
    Unauthorized = 6,
    InvalidAmount = 7,
    ProtocolPaused = 8,
    UnsupportedAsset = 9,
    UnsupportedAdapter = 10,
    OraclePriceMissing = 11,
    StaleOraclePrice = 12,
    SlippageExceeded = 13,
    InsufficientBalance = 14,
    InsufficientAllowance = 15,
    AllowanceExpired = 16,
    InsufficientLiquidity = 17,
    MathOverflow = 18,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AllocationTarget {
    pub adapter: Address,
    pub venue: Address,
    pub asset: Address,
    pub target_bps: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AllowanceValue {
    pub amount: i128,
    pub expiration_ledger: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OperatorConfig {
    pub operator: Address,
    pub allow_allocation_edits: bool,
    pub expires_at_ledger: u32,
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
    fn oracle(env: Env) -> Address;
    fn max_staleness_secs(env: Env) -> u64;
    fn get_asset(env: Env, asset: Address) -> Option<CoreAssetConfig>;
    fn is_adapter_allowed(env: Env, adapter: Address) -> bool;
    fn is_adapter_collateral_eligible(env: Env, adapter: Address) -> bool;
}

#[contractclient(name = "ReflectorClient")]
pub trait ReflectorOracleInterface {
    fn decimals(env: Env) -> u32;
    fn lastprice(env: Env, asset: OracleAsset) -> Option<PriceData>;
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PositionSnapshot {
    pub adapter: Address,
    pub venue: Address,
    pub asset: Address,
    pub target_bps: u32,
    pub deployed_amount: i128,
}

#[contractclient(name = "YieldAdapterClient")]
pub trait YieldAdapterInterface {
    fn deposit(
        env: Env,
        vault: Address,
        venue: Address,
        asset: Address,
        amount: i128,
        min_out: i128,
    ) -> i128;
    fn withdraw(
        env: Env,
        vault: Address,
        venue: Address,
        asset: Address,
        amount: i128,
        min_out: i128,
    ) -> i128;
    fn underlying_value(env: Env, vault: Address, venue: Address, asset: Address) -> i128;
    fn liquidity_available(env: Env, venue: Address, asset: Address) -> i128;
    fn is_instant_withdrawal(env: Env, venue: Address) -> bool;
}

#[contractclient(name = "SoroswapAdapterClient")]
pub trait SoroswapAdapterInterface {
    fn swap_exact_in(
        env: Env,
        router: Address,
        amount_in: i128,
        amount_out_min: i128,
        path: Vec<Address>,
        recipient: Address,
        deadline: u64,
    ) -> i128;
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Owner,
    Core,
    Cdp,
    Name,
    Symbol,
    BaseAsset,
    Allocations,
    TotalShares,
    LockedShares,
    Operator,
    Balance(Address),
    Allowance(Address, Address),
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

fn pow10(exp: u32) -> Result<i128, VaultError> {
    10i128.checked_pow(exp).ok_or(VaultError::MathOverflow)
}

fn mul_div_down(a: i128, b: i128, denom: i128) -> Result<i128, VaultError> {
    if denom <= 0 {
        return Err(VaultError::MathOverflow);
    }
    let prod = a.checked_mul(b).ok_or(VaultError::MathOverflow)?;
    Ok(prod / denom)
}

fn validate_allocations(
    env: &Env,
    core_addr: &Address,
    allocations: &Vec<AllocationTarget>,
) -> Result<(), VaultError> {
    if allocations.is_empty() || allocations.len() > 8 {
        return Err(VaultError::InvalidAllocations);
    }
    let core = TrussCoreClient::new(env, core_addr);
    let self_addr = env.current_contract_address();
    let mut total: u32 = 0;

    for a in allocations.iter() {
        if a.target_bps == 0 {
            return Err(VaultError::InvalidAllocations);
        }
        total = total
            .checked_add(a.target_bps)
            .ok_or(VaultError::InvalidAllocations)?;

        let asset_cfg = core
            .get_asset(&a.asset)
            .ok_or(VaultError::UnsupportedAsset)?;
        if !asset_cfg.enabled {
            return Err(VaultError::UnsupportedAsset);
        }

        // Allow self-custody idle allocation (adapter == vault) or allowlisted external adapter.
        if a.adapter != self_addr && !core.is_adapter_allowed(&a.adapter) {
            return Err(VaultError::UnsupportedAdapter);
        }
    }

    if total != TOTAL_BPS {
        return Err(VaultError::InvalidAllocations);
    }
    Ok(())
}

#[contract]
pub struct TrussStrategyVaultContract;

#[contractimpl]
impl TrussStrategyVaultContract {
    pub fn __constructor(
        env: Env,
        owner: Address,
        core: Address,
        cdp: Address,
        name: String,
        symbol: String,
        base_asset: Address,
        allocations: Vec<AllocationTarget>,
    ) {
        let core_client = TrussCoreClient::new(&env, &core);
        if core_client.is_global_paused() {
            panic!("protocol paused");
        }
        let base_cfg = core_client
            .get_asset(&base_asset)
            .expect("unsupported base asset");
        if !base_cfg.enabled {
            panic!("base asset disabled");
        }
        validate_allocations(&env, &core, &allocations).expect("invalid allocations");

        env.storage().instance().set(&DataKey::Owner, &owner);
        env.storage().instance().set(&DataKey::Core, &core);
        env.storage().instance().set(&DataKey::Cdp, &cdp);
        env.storage().instance().set(&DataKey::Name, &name);
        env.storage().instance().set(&DataKey::Symbol, &symbol);
        env.storage().instance().set(&DataKey::BaseAsset, &base_asset);
        env.storage().instance().set(&DataKey::Allocations, &allocations);
        env.storage().instance().set(&DataKey::TotalShares, &0i128);
        env.storage().instance().set(&DataKey::LockedShares, &0i128);
        extend_instance_ttl(&env);
    }

    // --- SEP-41 Strategy Share Token Interface ---

    pub fn decimals(_env: Env) -> u32 {
        SHARE_DECIMALS
    }

    pub fn name(env: Env) -> String {
        env.storage()
            .instance()
            .get(&DataKey::Name)
            .unwrap_or_else(|| String::from_str(&env, "TRUSS Strategy Share"))
    }

    pub fn symbol(env: Env) -> String {
        env.storage()
            .instance()
            .get(&DataKey::Symbol)
            .unwrap_or_else(|| String::from_str(&env, "tSHARE"))
    }

    pub fn total_supply(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&DataKey::TotalShares)
            .unwrap_or(0)
    }

    pub fn balance(env: Env, id: Address) -> i128 {
        let key = DataKey::Balance(id);
        extend_persistent_ttl(&env, &key);
        env.storage().persistent().get(&key).unwrap_or(0)
    }

    pub fn allowance(env: Env, from: Address, spender: Address) -> i128 {
        let key = DataKey::Allowance(from, spender);
        match env.storage().temporary().get::<DataKey, AllowanceValue>(&key) {
            Some(val) if val.expiration_ledger >= env.ledger().sequence() => val.amount,
            _ => 0,
        }
    }

    pub fn approve(
        env: Env,
        from: Address,
        spender: Address,
        amount: i128,
        expiration_ledger: u32,
    ) -> Result<(), VaultError> {
        from.require_auth();
        if amount < 0 {
            return Err(VaultError::InvalidAmount);
        }
        if amount > 0 && expiration_ledger < env.ledger().sequence() {
            return Err(VaultError::AllowanceExpired);
        }
        let key = DataKey::Allowance(from, spender);
        env.storage().temporary().set(
            &key,
            &AllowanceValue {
                amount,
                expiration_ledger,
            },
        );
        extend_instance_ttl(&env);
        Ok(())
    }

    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) -> Result<(), VaultError> {
        from.require_auth();
        Self::move_shares(&env, &from, &to, amount)
    }

    pub fn transfer_from(
        env: Env,
        spender: Address,
        from: Address,
        to: Address,
        amount: i128,
    ) -> Result<(), VaultError> {
        spender.require_auth();
        if amount < 0 {
            return Err(VaultError::InvalidAmount);
        }
        let allowed = Self::allowance(env.clone(), from.clone(), spender.clone());
        if allowed < amount {
            return Err(VaultError::InsufficientAllowance);
        }
        let key = DataKey::Allowance(from.clone(), spender);
        if let Some(mut val) = env.storage().temporary().get::<DataKey, AllowanceValue>(&key) {
            val.amount -= amount;
            env.storage().temporary().set(&key, &val);
        }
        Self::move_shares(&env, &from, &to, amount)
    }

    // --- Strategy NAV, Share Pricing, Deposit & Redemption ---

    /// Computes live 14-decimal USD NAV directly from on-chain token balances,
    /// allowlisted adapter positions, and live Reflector SEP-40 oracle prices.
    pub fn nav_usd(env: Env) -> Result<i128, VaultError> {
        let core_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(VaultError::NotInitialized)?;
        let base_asset: Address = env
            .storage()
            .instance()
            .get(&DataKey::BaseAsset)
            .ok_or(VaultError::NotInitialized)?;
        let allocations: Vec<AllocationTarget> = env
            .storage()
            .instance()
            .get(&DataKey::Allocations)
            .unwrap_or(Vec::new(&env));

        let self_addr = env.current_contract_address();

        // Collect unique tracked assets (base_asset + allocation assets)
        let mut unique_assets: Vec<Address> = Vec::new(&env);
        unique_assets.push_back(base_asset);
        for a in allocations.iter() {
            if !unique_assets.contains(&a.asset) {
                unique_assets.push_back(a.asset.clone());
            }
        }

        let mut total_nav_usd: i128 = 0;

        // 1. Value idle on-chain asset balances held by this vault
        for asset in unique_assets.iter() {
            let idle_bal = token::Client::new(&env, &asset).balance(&self_addr);
            if idle_bal > 0 {
                let usd = Self::asset_amount_to_usd(&env, &core_addr, &asset, idle_bal)?;
                total_nav_usd = total_nav_usd
                    .checked_add(usd)
                    .ok_or(VaultError::MathOverflow)?;
            }
        }

        // 2. Value external positions through allowlisted adapters
        for alloc in allocations.iter() {
            if alloc.adapter != self_addr {
                let ext_amount = YieldAdapterClient::new(&env, &alloc.adapter)
                    .underlying_value(&self_addr, &alloc.venue, &alloc.asset);
                if ext_amount > 0 {
                    let usd =
                        Self::asset_amount_to_usd(&env, &core_addr, &alloc.asset, ext_amount)?;
                    total_nav_usd = total_nav_usd
                        .checked_add(usd)
                        .ok_or(VaultError::MathOverflow)?;
                }
            }
        }

        Ok(total_nav_usd)
    }

    /// Returns current share price in 14-decimal USD per 1.0 share (1e7 base units).
    pub fn share_price_usd(env: Env) -> Result<i128, VaultError> {
        let nav = Self::nav_usd(env.clone())?;
        let supply = Self::total_supply(env);
        let eff_nav = nav
            .checked_add(VIRTUAL_NAV_USD)
            .ok_or(VaultError::MathOverflow)?;
        let eff_shares = supply
            .checked_add(VIRTUAL_SHARES)
            .ok_or(VaultError::MathOverflow)?;
        mul_div_down(eff_nav, SHARE_SCALE, eff_shares)
    }

    /// Preview shares minted for depositing `amount` of `asset` (rounds down conservatively).
    pub fn preview_deposit(env: Env, asset: Address, amount: i128) -> Result<i128, VaultError> {
        if amount <= 0 {
            return Err(VaultError::InvalidAmount);
        }
        let core_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(VaultError::NotInitialized)?;
        let nav_before = Self::nav_usd(env.clone())?;
        let deposit_usd = Self::asset_amount_to_usd(&env, &core_addr, &asset, amount)?;
        let supply = Self::total_supply(env);

        let eff_shares = supply
            .checked_add(VIRTUAL_SHARES)
            .ok_or(VaultError::MathOverflow)?;
        let eff_nav = nav_before
            .checked_add(VIRTUAL_NAV_USD)
            .ok_or(VaultError::MathOverflow)?;
        mul_div_down(deposit_usd, eff_shares, eff_nav)
    }

    /// Owner deposits an approved Testnet asset and receives unified strategy shares
    /// valued via live Reflector SEP-40 prices with virtual-share inflation protection.
    pub fn deposit(
        env: Env,
        asset: Address,
        amount: i128,
        min_shares_out: i128,
    ) -> Result<i128, VaultError> {
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        owner.require_auth();

        let core_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(VaultError::NotInitialized)?;
        if TrussCoreClient::new(&env, &core_addr).is_global_paused() {
            return Err(VaultError::ProtocolPaused);
        }
        if amount <= 0 {
            return Err(VaultError::InvalidAmount);
        }
        if !Self::is_tracked_asset(&env, &asset)? {
            return Err(VaultError::UnsupportedAsset);
        }

        // Calculate shares BEFORE transferring tokens in so nav_before excludes this deposit.
        let shares = Self::preview_deposit(env.clone(), asset.clone(), amount)?;
        if shares <= 0 || shares < min_shares_out {
            return Err(VaultError::SlippageExceeded);
        }

        // Transfer real Testnet token from owner into this isolated vault.
        let vault_addr = env.current_contract_address();
        token::Client::new(&env, &asset).transfer(&owner, &vault_addr, &amount);

        // Mint strategy shares to owner.
        let bal_key = DataKey::Balance(owner.clone());
        let cur_bal: i128 = env.storage().persistent().get(&bal_key).unwrap_or(0);
        let new_bal = cur_bal.checked_add(shares).ok_or(VaultError::MathOverflow)?;
        env.storage().persistent().set(&bal_key, &new_bal);
        extend_persistent_ttl(&env, &bal_key);

        let new_supply = Self::total_supply(env.clone())
            .checked_add(shares)
            .ok_or(VaultError::MathOverflow)?;
        env.storage()
            .instance()
            .set(&DataKey::TotalShares, &new_supply);
        extend_instance_ttl(&env);

        VaultDepositEvent {
            owner,
            asset,
            amount,
            shares,
        }
        .publish(&env);
        Ok(shares)
    }

    /// Redeems `shares` for idle `out_asset` at live Reflector valuation (rounds down).
    /// Callable by the owner (for unlocked shares) or by `trss_cdp` (for liquidated shares).
    pub fn redeem(
        env: Env,
        caller: Address,
        shares: i128,
        out_asset: Address,
        min_amount_out: i128,
    ) -> Result<i128, VaultError> {
        caller.require_auth();
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        let cdp: Address = env
            .storage()
            .instance()
            .get(&DataKey::Cdp)
            .ok_or(VaultError::NotInitialized)?;
        if caller != owner && caller != cdp {
            return Err(VaultError::Unauthorized);
        }
        if shares <= 0 {
            return Err(VaultError::InvalidAmount);
        }

        let caller_bal = Self::balance(env.clone(), caller.clone());
        if caller_bal < shares {
            return Err(VaultError::InsufficientBalance);
        }
        if caller == owner {
            let locked = Self::locked_shares(env.clone());
            if caller_bal - shares < locked {
                return Err(VaultError::InsufficientUnlockedShares);
            }
        }

        let core_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(VaultError::NotInitialized)?;
        let nav = Self::nav_usd(env.clone())?;
        let supply = Self::total_supply(env.clone());

        let eff_nav = nav
            .checked_add(VIRTUAL_NAV_USD)
            .ok_or(VaultError::MathOverflow)?;
        let eff_shares = supply
            .checked_add(VIRTUAL_SHARES)
            .ok_or(VaultError::MathOverflow)?;
        let redeem_usd = mul_div_down(shares, eff_nav, eff_shares)?;
        let out_amount = Self::usd_to_asset_amount(&env, &core_addr, &out_asset, redeem_usd)?;

        if out_amount <= 0 || out_amount < min_amount_out {
            return Err(VaultError::SlippageExceeded);
        }

        let vault_addr = env.current_contract_address();
        let token_client = token::Client::new(&env, &out_asset);
        let mut idle_available = token_client.balance(&vault_addr);

        // Automatically unwind external yield venues if idle balance is insufficient.
        if idle_available < out_amount {
            let allocations: Vec<AllocationTarget> = env
                .storage()
                .instance()
                .get(&DataKey::Allocations)
                .unwrap_or(Vec::new(&env));
            for alloc in allocations.iter() {
                if idle_available >= out_amount {
                    break;
                }
                if alloc.asset == out_asset && alloc.adapter != vault_addr {
                    let adapter_client = YieldAdapterClient::new(&env, &alloc.adapter);
                    let ext_val =
                        adapter_client.underlying_value(&vault_addr, &alloc.venue, &alloc.asset);
                    if ext_val > 0 {
                        let shortfall = out_amount - idle_available;
                        let pull = if shortfall < ext_val {
                            shortfall
                        } else {
                            ext_val
                        };
                        let received = adapter_client.withdraw(
                            &vault_addr,
                            &alloc.venue,
                            &alloc.asset,
                            &pull,
                            &1,
                        );
                        idle_available = idle_available
                            .checked_add(received)
                            .ok_or(VaultError::MathOverflow)?;
                    }
                }
            }
        }

        let final_out = if idle_available < out_amount {
            idle_available
        } else {
            out_amount
        };
        if final_out < min_amount_out || final_out <= 0 {
            return Err(VaultError::InsufficientLiquidity);
        }

        // Burn shares before external token transfer.
        let bal_key = DataKey::Balance(caller.clone());
        env.storage()
            .persistent()
            .set(&bal_key, &(caller_bal - shares));
        extend_persistent_ttl(&env, &bal_key);

        env.storage()
            .instance()
            .set(&DataKey::TotalShares, &(supply - shares));
        extend_instance_ttl(&env);

        token_client.transfer(&vault_addr, &caller, &final_out);

        VaultRedeemEvent {
            caller,
            shares,
            out_asset,
            out_amount: final_out,
        }
        .publish(&env);
        Ok(final_out)
    }

    // --- Multi-Venue Allocation, Unwind & Soroswap Swaps ---

    /// Deploys `amount` of idle asset from this vault into a specific allowlisted allocation slot.
    pub fn deploy_to_venue(
        env: Env,
        alloc_index: u32,
        amount: i128,
        min_out: i128,
    ) -> Result<i128, VaultError> {
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        owner.require_auth();

        let core_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(VaultError::NotInitialized)?;
        let core = TrussCoreClient::new(&env, &core_addr);
        if core.is_global_paused() {
            return Err(VaultError::ProtocolPaused);
        }
        if amount <= 0 {
            return Err(VaultError::InvalidAmount);
        }

        let allocations: Vec<AllocationTarget> = env
            .storage()
            .instance()
            .get(&DataKey::Allocations)
            .unwrap_or(Vec::new(&env));
        let alloc = allocations
            .get(alloc_index)
            .ok_or(VaultError::InvalidAllocations)?;

        let vault_addr = env.current_contract_address();
        if alloc.adapter == vault_addr || !core.is_adapter_allowed(&alloc.adapter) {
            return Err(VaultError::UnsupportedAdapter);
        }

        let tok = token::Client::new(&env, &alloc.asset);
        if tok.balance(&vault_addr) < amount {
            return Err(VaultError::InsufficientLiquidity);
        }

        tok.transfer(&vault_addr, &alloc.adapter, &amount);
        let credited = YieldAdapterClient::new(&env, &alloc.adapter).deposit(
            &vault_addr,
            &alloc.venue,
            &alloc.asset,
            &amount,
            &min_out,
        );
        extend_instance_ttl(&env);

        VaultDeployEvent {
            alloc_index,
            venue: alloc.venue,
            asset: alloc.asset,
            amount,
            credited,
        }
        .publish(&env);
        Ok(credited)
    }

    /// Splits all idle balance of `asset` proportionally across matching external allocations
    /// by their configured `target_bps` in one atomic transaction.
    pub fn allocate_idle(
        env: Env,
        asset: Address,
        min_out_bps: u32,
    ) -> Result<i128, VaultError> {
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        owner.require_auth();

        let core_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(VaultError::NotInitialized)?;
        let core = TrussCoreClient::new(&env, &core_addr);
        if core.is_global_paused() {
            return Err(VaultError::ProtocolPaused);
        }
        if min_out_bps > TOTAL_BPS {
            return Err(VaultError::InvalidAmount);
        }

        let vault_addr = env.current_contract_address();
        let tok = token::Client::new(&env, &asset);
        let idle_total = tok.balance(&vault_addr);
        if idle_total <= 0 {
            return Err(VaultError::InsufficientLiquidity);
        }

        let allocations: Vec<AllocationTarget> = env
            .storage()
            .instance()
            .get(&DataKey::Allocations)
            .unwrap_or(Vec::new(&env));

        let mut matching_indices: Vec<u32> = Vec::new(&env);
        let mut total_matching_bps: u32 = 0;
        for i in 0..allocations.len() {
            let a = allocations.get(i).unwrap();
            if a.asset == asset && a.adapter != vault_addr {
                if !core.is_adapter_allowed(&a.adapter) {
                    return Err(VaultError::UnsupportedAdapter);
                }
                matching_indices.push_back(i);
                total_matching_bps = total_matching_bps
                    .checked_add(a.target_bps)
                    .ok_or(VaultError::MathOverflow)?;
            }
        }
        if matching_indices.is_empty() || total_matching_bps == 0 {
            return Err(VaultError::InvalidAllocations);
        }

        let mut remaining = idle_total;
        let mut total_credited: i128 = 0;
        let count = matching_indices.len();

        for idx_pos in 0..count {
            let alloc_idx = matching_indices.get(idx_pos).unwrap();
            let alloc = allocations.get(alloc_idx).unwrap();
            let slice = if idx_pos + 1 == count {
                remaining
            } else {
                mul_div_down(
                    idle_total,
                    i128::from(alloc.target_bps),
                    i128::from(total_matching_bps),
                )?
            };
            if slice <= 0 {
                continue;
            }
            remaining -= slice;

            let min_out = mul_div_down(slice, i128::from(min_out_bps), i128::from(TOTAL_BPS))?;
            tok.transfer(&vault_addr, &alloc.adapter, &slice);
            let credited = YieldAdapterClient::new(&env, &alloc.adapter).deposit(
                &vault_addr,
                &alloc.venue,
                &alloc.asset,
                &slice,
                &min_out,
            );
            total_credited = total_credited
                .checked_add(credited)
                .ok_or(VaultError::MathOverflow)?;
        }

        extend_instance_ttl(&env);
        VaultAllocateEvent {
            asset,
            idle_total,
            total_credited,
        }
        .publish(&env);
        Ok(total_credited)
    }

    /// Deposits `amount` of `asset`, mints shares, and automatically converts the target
    /// slices for any non-matching allocation assets via Soroswap inside the vault.
    pub fn deposit_and_convert(
        env: Env,
        asset: Address,
        amount: i128,
        min_shares_out: i128,
        soroswap_adapter: Address,
        router: Address,
        swap_min_outs: Vec<i128>,
        deadline: u64,
    ) -> Result<i128, VaultError> {
        let shares = Self::deposit(env.clone(), asset.clone(), amount, min_shares_out)?;

        let core_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(VaultError::NotInitialized)?;
        let core = TrussCoreClient::new(&env, &core_addr);

        let allocations: Vec<AllocationTarget> = env
            .storage()
            .instance()
            .get(&DataKey::Allocations)
            .unwrap_or(Vec::new(&env));
        let vault_addr = env.current_contract_address();

        // Collect unique external target assets that differ from the deposit asset
        let mut target_assets: Vec<Address> = Vec::new(&env);
        let mut target_bps_list: Vec<u32> = Vec::new(&env);
        for alloc in allocations.iter() {
            if alloc.adapter == vault_addr || alloc.asset == asset {
                continue;
            }
            let mut found_idx: Option<u32> = None;
            for i in 0..target_assets.len() {
                if target_assets.get(i).unwrap() == alloc.asset {
                    found_idx = Some(i);
                    break;
                }
            }
            if let Some(idx) = found_idx {
                let prev = target_bps_list.get(idx).unwrap();
                target_bps_list.set(
                    idx,
                    prev.checked_add(alloc.target_bps)
                        .ok_or(VaultError::MathOverflow)?,
                );
            } else {
                target_assets.push_back(alloc.asset.clone());
                target_bps_list.push_back(alloc.target_bps);
            }
        }

        if !target_assets.is_empty() {
            if !core.is_adapter_allowed(&soroswap_adapter) {
                return Err(VaultError::UnsupportedAdapter);
            }
            let tok_in = token::Client::new(&env, &asset);
            for i in 0..target_assets.len() {
                let target_asset = target_assets.get(i).unwrap();
                let target_bps = target_bps_list.get(i).unwrap();
                let swap_in = mul_div_down(amount, i128::from(target_bps), i128::from(TOTAL_BPS))?;
                if swap_in <= 0 {
                    continue;
                }
                let min_out = if i < swap_min_outs.len() {
                    swap_min_outs.get(i).unwrap()
                } else {
                    1
                };
                if min_out <= 0 {
                    return Err(VaultError::InvalidAmount);
                }

                let mut path: Vec<Address> = Vec::new(&env);
                path.push_back(asset.clone());
                path.push_back(target_asset.clone());

                tok_in.transfer(&vault_addr, &soroswap_adapter, &swap_in);
                let received = SoroswapAdapterClient::new(&env, &soroswap_adapter).swap_exact_in(
                    &router,
                    &swap_in,
                    &min_out,
                    &path,
                    &vault_addr,
                    &deadline,
                );
                VaultSwapEvent {
                    token_in: asset.clone(),
                    token_out: target_asset,
                    amount_in: swap_in,
                    received,
                }
                .publish(&env);
            }
        }

        extend_instance_ttl(&env);
        Ok(shares)
    }

    /// Deploys all idle balances across every configured external yield venue in one transaction.
    pub fn deploy_all_idle(env: Env, min_out_bps: u32) -> Result<i128, VaultError> {
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        owner.require_auth();
        Self::do_deploy_all_idle(&env, min_out_bps)
    }

    /// Delegated Operator entry point to deploy idle balances into allowlisted venues.
    /// Cannot withdraw or transfer funds out of the vault.
    pub fn operator_deploy_all_idle(env: Env, min_out_bps: u32) -> Result<i128, VaultError> {
        Self::require_active_operator(&env, false)?;
        Self::do_deploy_all_idle(&env, min_out_bps)
    }

    fn do_deploy_all_idle(env: &Env, min_out_bps: u32) -> Result<i128, VaultError> {
        let core_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(VaultError::NotInitialized)?;
        let core = TrussCoreClient::new(env, &core_addr);
        if core.is_global_paused() {
            return Err(VaultError::ProtocolPaused);
        }
        if min_out_bps > TOTAL_BPS {
            return Err(VaultError::InvalidAmount);
        }

        let vault_addr = env.current_contract_address();
        let allocations: Vec<AllocationTarget> = env
            .storage()
            .instance()
            .get(&DataKey::Allocations)
            .unwrap_or(Vec::new(env));

        let mut unique_assets: Vec<Address> = Vec::new(env);
        for alloc in allocations.iter() {
            if alloc.adapter != vault_addr && !unique_assets.contains(&alloc.asset) {
                unique_assets.push_back(alloc.asset.clone());
            }
        }

        let mut grand_total_credited: i128 = 0;

        for asset in unique_assets.iter() {
            let tok = token::Client::new(env, &asset);
            let idle_total = tok.balance(&vault_addr);
            if idle_total <= 0 {
                continue;
            }

            let mut matching_indices: Vec<u32> = Vec::new(env);
            let mut total_matching_bps: u32 = 0;
            for i in 0..allocations.len() {
                let a = allocations.get(i).unwrap();
                if a.asset == asset && a.adapter != vault_addr {
                    if !core.is_adapter_allowed(&a.adapter) {
                        return Err(VaultError::UnsupportedAdapter);
                    }
                    matching_indices.push_back(i);
                    total_matching_bps = total_matching_bps
                        .checked_add(a.target_bps)
                        .ok_or(VaultError::MathOverflow)?;
                }
            }
            if matching_indices.is_empty() || total_matching_bps == 0 {
                continue;
            }

            let mut remaining = idle_total;
            let mut asset_credited: i128 = 0;
            let count = matching_indices.len();

            for idx_pos in 0..count {
                let alloc_idx = matching_indices.get(idx_pos).unwrap();
                let alloc = allocations.get(alloc_idx).unwrap();
                let slice = if idx_pos + 1 == count {
                    remaining
                } else {
                    mul_div_down(
                        idle_total,
                        i128::from(alloc.target_bps),
                        i128::from(total_matching_bps),
                    )?
                };
                if slice <= 0 {
                    continue;
                }
                remaining -= slice;

                let min_out = mul_div_down(slice, i128::from(min_out_bps), i128::from(TOTAL_BPS))?;
                tok.transfer(&vault_addr, &alloc.adapter, &slice);
                let credited = YieldAdapterClient::new(env, &alloc.adapter).deposit(
                    &vault_addr,
                    &alloc.venue,
                    &alloc.asset,
                    &slice,
                    &min_out,
                );
                asset_credited = asset_credited
                    .checked_add(credited)
                    .ok_or(VaultError::MathOverflow)?;
            }

            grand_total_credited = grand_total_credited
                .checked_add(asset_credited)
                .ok_or(VaultError::MathOverflow)?;

            VaultAllocateEvent {
                asset,
                idle_total,
                total_credited: asset_credited,
            }
            .publish(env);
        }

        if grand_total_credited <= 0 {
            return Err(VaultError::InsufficientLiquidity);
        }

        extend_instance_ttl(env);
        Ok(grand_total_credited)
    }

    /// Single-transaction deposit and immediate multi-venue deployment for vaults whose
    /// allocations match the deposit asset (no swap required).
    pub fn deposit_and_deploy_all(
        env: Env,
        asset: Address,
        amount: i128,
        min_shares_out: i128,
        min_out_bps: u32,
    ) -> Result<i128, VaultError> {
        let shares = Self::deposit(env.clone(), asset, amount, min_shares_out)?;
        Self::deploy_all_idle(env, min_out_bps)?;
        Ok(shares)
    }

    /// Unwinds non-matching asset venues proportionally to `shares` and swaps them into
    /// `out_asset` via Soroswap so a subsequent `redeem` exits cleanly in `out_asset`.
    pub fn prepare_exit(
        env: Env,
        out_asset: Address,
        shares: i128,
        soroswap_adapter: Address,
        router: Address,
        min_out: i128,
        deadline: u64,
    ) -> Result<i128, VaultError> {
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        owner.require_auth();

        let core_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(VaultError::NotInitialized)?;
        let core = TrussCoreClient::new(&env, &core_addr);
        if core.is_global_paused() {
            return Err(VaultError::ProtocolPaused);
        }
        if !core.is_adapter_allowed(&soroswap_adapter) {
            return Err(VaultError::UnsupportedAdapter);
        }
        if shares <= 0 || min_out <= 0 {
            return Err(VaultError::InvalidAmount);
        }
        if !Self::is_tracked_asset(&env, &out_asset)? {
            return Err(VaultError::UnsupportedAsset);
        }

        let owner_bal = Self::balance(env.clone(), owner.clone());
        let locked = Self::locked_shares(env.clone());
        if owner_bal < shares {
            return Err(VaultError::InsufficientBalance);
        }
        if owner_bal - shares < locked {
            return Err(VaultError::InsufficientUnlockedShares);
        }

        let supply = Self::total_supply(env.clone());
        if supply <= 0 {
            return Err(VaultError::InsufficientBalance);
        }
        let full_exit = shares >= supply;
        let ratio_bps: i128 = if full_exit {
            i128::from(TOTAL_BPS)
        } else {
            mul_div_down(shares, i128::from(TOTAL_BPS), supply)?.max(1)
        };

        let vault_addr = env.current_contract_address();
        let allocations: Vec<AllocationTarget> = env
            .storage()
            .instance()
            .get(&DataKey::Allocations)
            .unwrap_or(Vec::new(&env));

        // 1. Unwind external venues whose asset differs from out_asset
        let mut other_assets: Vec<Address> = Vec::new(&env);
        for alloc in allocations.iter() {
            if alloc.asset == out_asset {
                continue;
            }
            if !other_assets.contains(&alloc.asset) {
                other_assets.push_back(alloc.asset.clone());
            }
            if alloc.adapter != vault_addr {
                let adapter_client = YieldAdapterClient::new(&env, &alloc.adapter);
                let ext_val =
                    adapter_client.underlying_value(&vault_addr, &alloc.venue, &alloc.asset);
                if ext_val > 0 {
                    let pull = if full_exit {
                        ext_val
                    } else {
                        mul_div_down(ext_val, ratio_bps, i128::from(TOTAL_BPS))?
                    };
                    if pull > 0 {
                        adapter_client.withdraw(
                            &vault_addr,
                            &alloc.venue,
                            &alloc.asset,
                            &pull,
                            &1,
                        );
                    }
                }
            }
        }

        // Also include base_asset if it differs from out_asset
        let base_asset: Address = env
            .storage()
            .instance()
            .get(&DataKey::BaseAsset)
            .ok_or(VaultError::NotInitialized)?;
        if base_asset != out_asset && !other_assets.contains(&base_asset) {
            other_assets.push_back(base_asset);
        }

        // 2. Convert unwound/idle non-out_asset balances into out_asset via Soroswap
        let mut total_received: i128 = 0;
        for other in other_assets.iter() {
            let tok_in = token::Client::new(&env, &other);
            let idle = tok_in.balance(&vault_addr);
            if idle <= 0 {
                continue;
            }
            let swap_in = if full_exit {
                idle
            } else {
                mul_div_down(idle, ratio_bps, i128::from(TOTAL_BPS))?
            };
            if swap_in <= 0 {
                continue;
            }
            let mut path: Vec<Address> = Vec::new(&env);
            path.push_back(other.clone());
            path.push_back(out_asset.clone());

            tok_in.transfer(&vault_addr, &soroswap_adapter, &swap_in);
            let received = SoroswapAdapterClient::new(&env, &soroswap_adapter).swap_exact_in(
                &router,
                &swap_in,
                &min_out,
                &path,
                &vault_addr,
                &deadline,
            );
            total_received = total_received
                .checked_add(received)
                .ok_or(VaultError::MathOverflow)?;
            VaultSwapEvent {
                token_in: other,
                token_out: out_asset.clone(),
                amount_in: swap_in,
                received,
            }
            .publish(&env);
        }

        extend_instance_ttl(&env);
        Ok(total_received)
    }

    /// Step 1 of Rebalance: unwinds external venues and swaps overweight idle assets
    /// into underweight target assets using live Reflector prices and Soroswap.
    /// Follow with `deploy_all_idle` to deploy rebalanced balances into all venues.
    pub fn rebalance_prepare(
        env: Env,
        soroswap_adapter: Address,
        router: Address,
        deadline: u64,
    ) -> Result<i128, VaultError> {
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        owner.require_auth();
        Self::do_rebalance_prepare(&env, soroswap_adapter, router, deadline)
    }

    /// Delegated Operator entry point to rebalance vault positions strictly inside the vault.
    /// Funds never leave the vault contract and locked collateral cannot be mutated.
    pub fn operator_rebalance_prepare(
        env: Env,
        soroswap_adapter: Address,
        router: Address,
        deadline: u64,
    ) -> Result<i128, VaultError> {
        Self::require_active_operator(&env, false)?;
        Self::do_rebalance_prepare(&env, soroswap_adapter, router, deadline)
    }

    fn do_rebalance_prepare(
        env: &Env,
        soroswap_adapter: Address,
        router: Address,
        deadline: u64,
    ) -> Result<i128, VaultError> {
        if Self::locked_shares(env.clone()) > 0 {
            return Err(VaultError::CollateralLocked);
        }

        let core_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(VaultError::NotInitialized)?;
        let core = TrussCoreClient::new(env, &core_addr);
        if core.is_global_paused() {
            return Err(VaultError::ProtocolPaused);
        }
        if !core.is_adapter_allowed(&soroswap_adapter) {
            return Err(VaultError::UnsupportedAdapter);
        }

        let vault_addr = env.current_contract_address();
        let allocations: Vec<AllocationTarget> = env
            .storage()
            .instance()
            .get(&DataKey::Allocations)
            .unwrap_or(Vec::new(env));

        // 1. Unwind all external deployed positions into vault idle balances
        for alloc in allocations.iter() {
            if alloc.adapter != vault_addr {
                let adapter_client = YieldAdapterClient::new(env, &alloc.adapter);
                let ext_val =
                    adapter_client.underlying_value(&vault_addr, &alloc.venue, &alloc.asset);
                if ext_val > 0 {
                    adapter_client.withdraw(
                        &vault_addr,
                        &alloc.venue,
                        &alloc.asset,
                        &ext_val,
                        &1,
                    );
                }
            }
        }

        // 2. Collect unique tracked assets and their target_bps sums
        let base_asset: Address = env
            .storage()
            .instance()
            .get(&DataKey::BaseAsset)
            .ok_or(VaultError::NotInitialized)?;
        let mut assets: Vec<Address> = Vec::new(env);
        let mut target_bps_vec: Vec<u32> = Vec::new(env);
        assets.push_back(base_asset);
        target_bps_vec.push_back(0);

        for alloc in allocations.iter() {
            let mut found: Option<u32> = None;
            for i in 0..assets.len() {
                if assets.get(i).unwrap() == alloc.asset {
                    found = Some(i);
                    break;
                }
            }
            if let Some(idx) = found {
                let prev = target_bps_vec.get(idx).unwrap();
                target_bps_vec.set(idx, prev + alloc.target_bps);
            } else {
                assets.push_back(alloc.asset.clone());
                target_bps_vec.push_back(alloc.target_bps);
            }
        }

        // 3. Value each idle asset in USD via Reflector
        let mut idle_usd_vec: Vec<i128> = Vec::new(env);
        let mut total_usd: i128 = 0;
        for i in 0..assets.len() {
            let asset = assets.get(i).unwrap();
            let bal = token::Client::new(env, &asset).balance(&vault_addr);
            let usd = if bal > 0 {
                Self::asset_amount_to_usd(env, &core_addr, &asset, bal)?
            } else {
                0
            };
            idle_usd_vec.push_back(usd);
            total_usd = total_usd.checked_add(usd).ok_or(VaultError::MathOverflow)?;
        }

        if total_usd <= 0 {
            return Err(VaultError::InsufficientLiquidity);
        }

        // 4. Swap excess USD from overweight assets into underweight assets
        let mut swapped_usd_total: i128 = 0;
        for i in 0..assets.len() {
            let target_i = mul_div_down(
                total_usd,
                i128::from(target_bps_vec.get(i).unwrap()),
                i128::from(TOTAL_BPS),
            )?;
            let mut excess_i = idle_usd_vec.get(i).unwrap() - target_i;
            if excess_i <= 0 {
                continue;
            }
            let over_asset = assets.get(i).unwrap();

            for j in 0..assets.len() {
                if i == j || excess_i <= 0 {
                    continue;
                }
                let target_j = mul_div_down(
                    total_usd,
                    i128::from(target_bps_vec.get(j).unwrap()),
                    i128::from(TOTAL_BPS),
                )?;
                let deficit_j = target_j - idle_usd_vec.get(j).unwrap();
                if deficit_j <= 0 {
                    continue;
                }
                let move_usd = if excess_i < deficit_j {
                    excess_i
                } else {
                    deficit_j
                };
                // Skip negligible dust (< $0.05)
                if move_usd < 5_000_000_000_000 {
                    continue;
                }

                let under_asset = assets.get(j).unwrap();
                let mut amount_in =
                    Self::usd_to_asset_amount(env, &core_addr, &over_asset, move_usd)?;
                let tok_over = token::Client::new(env, &over_asset);
                let avail = tok_over.balance(&vault_addr);
                if amount_in > avail {
                    amount_in = avail;
                }
                if amount_in <= 0 {
                    continue;
                }

                let mut path: Vec<Address> = Vec::new(env);
                path.push_back(over_asset.clone());
                path.push_back(under_asset.clone());

                tok_over.transfer(&vault_addr, &soroswap_adapter, &amount_in);
                let received = SoroswapAdapterClient::new(env, &soroswap_adapter).swap_exact_in(
                    &router,
                    &amount_in,
                    &1,
                    &path,
                    &vault_addr,
                    &deadline,
                );
                VaultSwapEvent {
                    token_in: over_asset.clone(),
                    token_out: under_asset,
                    amount_in,
                    received,
                }
                .publish(env);

                excess_i -= move_usd;
                idle_usd_vec.set(i, idle_usd_vec.get(i).unwrap() - move_usd);
                idle_usd_vec.set(j, idle_usd_vec.get(j).unwrap() + move_usd);
                swapped_usd_total = swapped_usd_total
                    .checked_add(move_usd)
                    .ok_or(VaultError::MathOverflow)?;
            }
        }

        extend_instance_ttl(env);
        Ok(swapped_usd_total)
    }

    /// Withdraws `amount` of underlying asset from an external allocation back into vault idle balance.
    pub fn withdraw_from_venue(
        env: Env,
        caller: Address,
        alloc_index: u32,
        amount: i128,
        min_out: i128,
    ) -> Result<i128, VaultError> {
        caller.require_auth();
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        let cdp: Address = env
            .storage()
            .instance()
            .get(&DataKey::Cdp)
            .ok_or(VaultError::NotInitialized)?;
        if caller != owner && caller != cdp {
            return Err(VaultError::Unauthorized);
        }
        if amount <= 0 {
            return Err(VaultError::InvalidAmount);
        }

        let allocations: Vec<AllocationTarget> = env
            .storage()
            .instance()
            .get(&DataKey::Allocations)
            .unwrap_or(Vec::new(&env));
        let alloc = allocations
            .get(alloc_index)
            .ok_or(VaultError::InvalidAllocations)?;
        let vault_addr = env.current_contract_address();
        if alloc.adapter == vault_addr {
            return Err(VaultError::UnsupportedAdapter);
        }

        let received = YieldAdapterClient::new(&env, &alloc.adapter).withdraw(
            &vault_addr,
            &alloc.venue,
            &alloc.asset,
            &amount,
            &min_out,
        );
        extend_instance_ttl(&env);
        VaultUnwindEvent {
            alloc_index,
            venue: alloc.venue,
            asset: alloc.asset,
            received,
        }
        .publish(&env);
        Ok(received)
    }

    /// Swaps idle `path[0]` into `path[last]` via an allowlisted Soroswap adapter.
    /// Blocked while any shares are locked as TRSS collateral.
    pub fn swap_idle(
        env: Env,
        soroswap_adapter: Address,
        router: Address,
        path: Vec<Address>,
        amount_in: i128,
        amount_out_min: i128,
        deadline: u64,
    ) -> Result<i128, VaultError> {
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        owner.require_auth();

        if Self::locked_shares(env.clone()) > 0 {
            return Err(VaultError::CollateralLocked);
        }

        let core_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(VaultError::NotInitialized)?;
        let core = TrussCoreClient::new(&env, &core_addr);
        if core.is_global_paused() {
            return Err(VaultError::ProtocolPaused);
        }
        if !core.is_adapter_allowed(&soroswap_adapter) {
            return Err(VaultError::UnsupportedAdapter);
        }
        if amount_in <= 0 || path.len() < 2 {
            return Err(VaultError::InvalidAmount);
        }

        let token_in = path.get(0).ok_or(VaultError::InvalidAmount)?;
        let token_out = path.get(path.len() - 1).ok_or(VaultError::InvalidAmount)?;
        if !Self::is_tracked_asset(&env, &token_in)? || !Self::is_tracked_asset(&env, &token_out)? {
            return Err(VaultError::UnsupportedAsset);
        }

        let vault_addr = env.current_contract_address();
        let tok_in = token::Client::new(&env, &token_in);
        if tok_in.balance(&vault_addr) < amount_in {
            return Err(VaultError::InsufficientLiquidity);
        }

        tok_in.transfer(&vault_addr, &soroswap_adapter, &amount_in);
        let received = SoroswapAdapterClient::new(&env, &soroswap_adapter).swap_exact_in(
            &router,
            &amount_in,
            &amount_out_min,
            &path,
            &vault_addr,
            &deadline,
        );
        extend_instance_ttl(&env);

        VaultSwapEvent {
            token_in,
            token_out,
            amount_in,
            received,
        }
        .publish(&env);
        Ok(received)
    }

    /// Returns live on-chain deployed underlying amount for each configured allocation slot.
    pub fn position_breakdown(env: Env) -> Vec<PositionSnapshot> {
        let vault_addr = env.current_contract_address();
        let allocations: Vec<AllocationTarget> = env
            .storage()
            .instance()
            .get(&DataKey::Allocations)
            .unwrap_or(Vec::new(&env));
        let mut out: Vec<PositionSnapshot> = Vec::new(&env);
        for alloc in allocations.iter() {
            let deployed = if alloc.adapter == vault_addr {
                0
            } else {
                YieldAdapterClient::new(&env, &alloc.adapter).underlying_value(
                    &vault_addr,
                    &alloc.venue,
                    &alloc.asset,
                )
            };
            out.push_back(PositionSnapshot {
                adapter: alloc.adapter,
                venue: alloc.venue,
                asset: alloc.asset,
                target_bps: alloc.target_bps,
                deployed_amount: deployed,
            });
        }
        out
    }

    // --- Allocation Management & Collateral-Lock Safety ---

    /// Updating allocations is blocked while any shares are locked as TRSS collateral.
    pub fn set_allocations(env: Env, allocations: Vec<AllocationTarget>) -> Result<(), VaultError> {
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        owner.require_auth();
        Self::do_set_allocations(&env, owner, allocations)
    }

    /// Delegated Operator entry point to update target allocations when explicitly permitted by owner.
    /// Still blocked while any shares are locked as TRSS collateral.
    pub fn operator_set_allocations(
        env: Env,
        allocations: Vec<AllocationTarget>,
    ) -> Result<(), VaultError> {
        let operator = Self::require_active_operator(&env, true)?;
        Self::do_set_allocations(&env, operator, allocations)
    }

    fn do_set_allocations(
        env: &Env,
        actor: Address,
        allocations: Vec<AllocationTarget>,
    ) -> Result<(), VaultError> {
        let locked = Self::locked_shares(env.clone());
        if locked > 0 {
            return Err(VaultError::CollateralLocked);
        }

        let core_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(VaultError::NotInitialized)?;
        validate_allocations(env, &core_addr, &allocations)?;

        env.storage()
            .instance()
            .set(&DataKey::Allocations, &allocations);
        extend_instance_ttl(env);
        VaultAllocationsUpdatedEvent {
            owner: actor,
            count: allocations.len(),
        }
        .publish(env);
        Ok(())
    }

    // --- Scoped AI Agent / Operator Delegation (Non-Custodial) ---

    /// Authorizes a scoped, expiring operator address (for example an MCP agent key)
    /// that can only deploy idle funds, rebalance inside the vault, and optionally update
    /// allowlisted target weights. Operators can never redeem, transfer, or borrow.
    pub fn set_operator(
        env: Env,
        operator: Address,
        allow_allocation_edits: bool,
        expires_at_ledger: u32,
    ) -> Result<(), VaultError> {
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        owner.require_auth();

        if expires_at_ledger <= env.ledger().sequence() {
            return Err(VaultError::AllowanceExpired);
        }

        let cfg = OperatorConfig {
            operator: operator.clone(),
            allow_allocation_edits,
            expires_at_ledger,
        };
        env.storage().instance().set(&DataKey::Operator, &cfg);
        extend_instance_ttl(&env);

        VaultOperatorUpdatedEvent {
            owner,
            operator,
            allow_allocation_edits,
            expires_at_ledger,
        }
        .publish(&env);
        Ok(())
    }

    /// Immediately revokes any delegated operator access. Owner-only.
    pub fn revoke_operator(env: Env) -> Result<(), VaultError> {
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        owner.require_auth();

        env.storage().instance().remove(&DataKey::Operator);
        extend_instance_ttl(&env);

        VaultOperatorRevokedEvent { owner }.publish(&env);
        Ok(())
    }

    /// Returns the currently configured delegated operator, if any.
    pub fn operator_config(env: Env) -> Option<OperatorConfig> {
        env.storage().instance().get(&DataKey::Operator)
    }

    fn require_active_operator(env: &Env, require_alloc_edit: bool) -> Result<Address, VaultError> {
        let cfg: OperatorConfig = env
            .storage()
            .instance()
            .get(&DataKey::Operator)
            .ok_or(VaultError::Unauthorized)?;
        if cfg.expires_at_ledger < env.ledger().sequence() {
            return Err(VaultError::AllowanceExpired);
        }
        if require_alloc_edit && !cfg.allow_allocation_edits {
            return Err(VaultError::Unauthorized);
        }
        cfg.operator.require_auth();
        Ok(cfg.operator)
    }

    /// Synchronized by `trss_cdp` when shares are locked or released as collateral.
    pub fn set_locked_shares(env: Env, new_locked: i128) -> Result<(), VaultError> {
        let cdp: Address = env
            .storage()
            .instance()
            .get(&DataKey::Cdp)
            .ok_or(VaultError::NotInitialized)?;
        cdp.require_auth();
        if new_locked < 0 {
            return Err(VaultError::InvalidAmount);
        }
        env.storage()
            .instance()
            .set(&DataKey::LockedShares, &new_locked);
        extend_instance_ttl(&env);
        Ok(())
    }

    /// True only if every external allocation uses an allowlisted instant-liquidity collateral adapter.
    pub fn is_collateral_eligible(env: Env) -> Result<bool, VaultError> {
        let core_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(VaultError::NotInitialized)?;
        let allocations: Vec<AllocationTarget> = env
            .storage()
            .instance()
            .get(&DataKey::Allocations)
            .unwrap_or(Vec::new(&env));
        let core = TrussCoreClient::new(&env, &core_addr);
        let self_addr = env.current_contract_address();

        for alloc in allocations.iter() {
            if alloc.adapter != self_addr && !core.is_adapter_collateral_eligible(&alloc.adapter) {
                return Ok(false);
            }
        }
        Ok(true)
    }

    pub fn owner(env: Env) -> Result<Address, VaultError> {
        env.storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)
    }

    pub fn base_asset(env: Env) -> Result<Address, VaultError> {
        env.storage()
            .instance()
            .get(&DataKey::BaseAsset)
            .ok_or(VaultError::NotInitialized)
    }

    pub fn locked_shares(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&DataKey::LockedShares)
            .unwrap_or(0)
    }

    pub fn allocations(env: Env) -> Vec<AllocationTarget> {
        env.storage()
            .instance()
            .get(&DataKey::Allocations)
            .unwrap_or(Vec::new(&env))
    }

    // --- Internal Helpers ---

    fn is_tracked_asset(env: &Env, asset: &Address) -> Result<bool, VaultError> {
        let base_asset: Address = env
            .storage()
            .instance()
            .get(&DataKey::BaseAsset)
            .ok_or(VaultError::NotInitialized)?;
        if &base_asset == asset {
            return Ok(true);
        }
        let allocations: Vec<AllocationTarget> = env
            .storage()
            .instance()
            .get(&DataKey::Allocations)
            .unwrap_or(Vec::new(env));
        for a in allocations.iter() {
            if &a.asset == asset {
                return Ok(true);
            }
        }
        Ok(false)
    }

    fn fetch_fresh_price(
        env: &Env,
        core_addr: &Address,
        asset: &Address,
    ) -> Result<(i128, u32), VaultError> {
        let core = TrussCoreClient::new(env, core_addr);
        let cfg = core.get_asset(asset).ok_or(VaultError::UnsupportedAsset)?;
        if !cfg.enabled {
            return Err(VaultError::UnsupportedAsset);
        }

        let oracle_addr = core.oracle();
        let max_stale = core.max_staleness_secs();
        let oracle = ReflectorClient::new(env, &oracle_addr);
        let price_data = oracle
            .lastprice(&OracleAsset::Other(cfg.reflector_symbol))
            .ok_or(VaultError::OraclePriceMissing)?;

        if price_data.price <= 0 {
            return Err(VaultError::OraclePriceMissing);
        }

        let now = env.ledger().timestamp();
        if now > price_data.timestamp && (now - price_data.timestamp) > max_stale {
            return Err(VaultError::StaleOraclePrice);
        }

        Ok((price_data.price, cfg.decimals))
    }

    fn asset_amount_to_usd(
        env: &Env,
        core_addr: &Address,
        asset: &Address,
        amount: i128,
    ) -> Result<i128, VaultError> {
        let (price_1e14, decimals) = Self::fetch_fresh_price(env, core_addr, asset)?;
        let scale = pow10(decimals)?;
        mul_div_down(amount, price_1e14, scale)
    }

    fn usd_to_asset_amount(
        env: &Env,
        core_addr: &Address,
        asset: &Address,
        usd_1e14: i128,
    ) -> Result<i128, VaultError> {
        let (price_1e14, decimals) = Self::fetch_fresh_price(env, core_addr, asset)?;
        let scale = pow10(decimals)?;
        mul_div_down(usd_1e14, scale, price_1e14)
    }

    fn move_shares(
        env: &Env,
        from: &Address,
        to: &Address,
        amount: i128,
    ) -> Result<(), VaultError> {
        if amount < 0 {
            return Err(VaultError::InvalidAmount);
        }
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        let cdp: Address = env
            .storage()
            .instance()
            .get(&DataKey::Cdp)
            .ok_or(VaultError::NotInitialized)?;

        let from_key = DataKey::Balance(from.clone());
        let from_bal: i128 = env.storage().persistent().get(&from_key).unwrap_or(0);
        if from_bal < amount {
            return Err(VaultError::InsufficientBalance);
        }

        // Prevent owner from transferring shares locked as collateral (unless transferring to CDP).
        if from == &owner && to != &cdp {
            let locked = Self::locked_shares(env.clone());
            if from_bal - amount < locked {
                return Err(VaultError::InsufficientUnlockedShares);
            }
        }

        env.storage()
            .persistent()
            .set(&from_key, &(from_bal - amount));
        extend_persistent_ttl(env, &from_key);

        let to_key = DataKey::Balance(to.clone());
        let to_bal: i128 = env.storage().persistent().get(&to_key).unwrap_or(0);
        let new_to_bal = to_bal.checked_add(amount).ok_or(VaultError::MathOverflow)?;
        env.storage().persistent().set(&to_key, &new_to_bal);
        extend_persistent_ttl(env, &to_key);
        extend_instance_ttl(env);
        Ok(())
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{
        symbol_short,
        testutils::{Address as _, Ledger},
        vec,
    };

    // Local test-only oracle harness (never deployed; strictly #[cfg(test)]).
    #[contract]
    struct LocalOracleHarness;

    #[contractimpl]
    impl LocalOracleHarness {
        pub fn set_price(env: Env, sym: Symbol, price: i128, timestamp: u64) {
            env.storage()
                .instance()
                .set(&sym, &PriceData { price, timestamp });
        }

        pub fn decimals(_env: Env) -> u32 {
            14
        }

        pub fn lastprice(env: Env, asset: OracleAsset) -> Option<PriceData> {
            match asset {
                OracleAsset::Other(sym) => env.storage().instance().get(&sym),
                OracleAsset::Stellar(_) => None,
            }
        }
    }

    // Local test-only core harness (never deployed; strictly #[cfg(test)]).
    #[contract]
    struct LocalCoreHarness;

    #[contractimpl]
    impl LocalCoreHarness {
        pub fn setup(env: Env, oracle: Address, max_stale: u64) {
            env.storage().instance().set(&symbol_short!("oracle"), &oracle);
            env.storage().instance().set(&symbol_short!("stale"), &max_stale);
            env.storage().instance().set(&symbol_short!("paused"), &false);
        }

        pub fn set_asset(env: Env, cfg: CoreAssetConfig) {
            env.storage().persistent().set(&cfg.asset, &cfg);
        }

        pub fn set_adapter(env: Env, adapter: Address, allowed: bool, elig: bool) {
            env.storage().persistent().set(&adapter, &(allowed, elig));
        }

        pub fn is_global_paused(env: Env) -> bool {
            env.storage()
                .instance()
                .get(&symbol_short!("paused"))
                .unwrap_or(false)
        }

        pub fn oracle(env: Env) -> Address {
            env.storage()
                .instance()
                .get(&symbol_short!("oracle"))
                .unwrap()
        }

        pub fn max_staleness_secs(env: Env) -> u64 {
            env.storage()
                .instance()
                .get(&symbol_short!("stale"))
                .unwrap()
        }

        pub fn get_asset(env: Env, asset: Address) -> Option<CoreAssetConfig> {
            env.storage().persistent().get(&asset)
        }

        pub fn is_adapter_allowed(env: Env, adapter: Address) -> bool {
            env.storage()
                .persistent()
                .get::<Address, (bool, bool)>(&adapter)
                .map(|v| v.0)
                .unwrap_or(false)
        }

        pub fn is_adapter_collateral_eligible(env: Env, adapter: Address) -> bool {
            env.storage()
                .persistent()
                .get::<Address, (bool, bool)>(&adapter)
                .map(|v| v.0 && v.1)
                .unwrap_or(false)
        }
    }

    #[contract]
    struct LocalZeroAdapter;

    #[contractimpl]
    impl LocalZeroAdapter {
        pub fn deposit(
            _env: Env,
            _vault: Address,
            _venue: Address,
            _asset: Address,
            amount: i128,
            _min_out: i128,
        ) -> i128 {
            amount
        }

        pub fn underlying_value(_env: Env, _vault: Address, _venue: Address, _asset: Address) -> i128 {
            0
        }

        pub fn is_instant_withdrawal(_env: Env, _venue: Address) -> bool {
            true
        }
    }

    fn setup_env() -> (
        Env,
        Address,
        Address,
        Address,
        Address,
        Address,
        Address,
        Address,
        Address,
    ) {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().with_mut(|l| l.timestamp = 1_797_547_500);

        let owner = Address::generate(&env);
        let cdp = Address::generate(&env);
        let venue = Address::generate(&env);

        let oracle_id = env.register(LocalOracleHarness, ());
        let oracle = LocalOracleHarnessClient::new(&env, &oracle_id);
        // Live-equivalent Reflector prices: USDC = $1.00, XLM = $0.12
        oracle.set_price(&symbol_short!("USDC"), &100_000_000_000_000, &1_797_547_450);
        oracle.set_price(&symbol_short!("XLM"), &12_000_000_000_000, &1_797_547_450);

        let core_id = env.register(LocalCoreHarness, ());
        let core = LocalCoreHarnessClient::new(&env, &core_id);
        core.setup(&oracle_id, &900);

        let token_admin = Address::generate(&env);
        let usdc_sac = env.register_stellar_asset_contract_v2(token_admin.clone());
        let xlm_sac = env.register_stellar_asset_contract_v2(token_admin);
        let usdc = usdc_sac.address();
        let xlm = xlm_sac.address();

        core.set_asset(&CoreAssetConfig {
            asset: usdc.clone(),
            reflector_symbol: symbol_short!("USDC"),
            enabled: true,
            decimals: 7,
        });
        core.set_asset(&CoreAssetConfig {
            asset: xlm.clone(),
            reflector_symbol: symbol_short!("XLM"),
            enabled: true,
            decimals: 7,
        });

        let adapter_id = env.register(LocalZeroAdapter, ());
        core.set_adapter(&adapter_id, &true, &true);

        // Mint test balances to owner
        token::StellarAssetClient::new(&env, &usdc).mint(&owner, &10_000_0000000);
        token::StellarAssetClient::new(&env, &xlm).mint(&owner, &100_000_0000000);

        (env, owner, cdp, core_id, oracle_id, adapter_id, venue, usdc, xlm)
    }

    #[test]
    fn deposits_values_nav_redeems_and_enforces_collateral_locks() {
        let (env, owner, cdp, core_id, _oracle_id, adapter_id, venue, usdc, xlm) = setup_env();
        let allocs = vec![
            &env,
            AllocationTarget {
                adapter: adapter_id.clone(),
                venue: venue.clone(),
                asset: usdc.clone(),
                target_bps: 6_000,
            },
            AllocationTarget {
                adapter: adapter_id.clone(),
                venue: venue.clone(),
                asset: xlm.clone(),
                target_bps: 4_000,
            },
        ];

        let vault_id = env.register(
            TrussStrategyVaultContract,
            (
                owner.clone(),
                core_id,
                cdp.clone(),
                String::from_str(&env, "Owner Balanced Strategy"),
                String::from_str(&env, "tBAL"),
                usdc.clone(),
                allocs,
            ),
        );
        let vault = TrussStrategyVaultContractClient::new(&env, &vault_id);

        assert_eq!(vault.decimals(), 7);
        assert_eq!(vault.share_price_usd(), USD_SCALE); // Exact $1.00 initial share price
        assert!(vault.is_collateral_eligible());

        // Deposit 100 USDC ($100.00) -> receives 100.0000000 shares
        let shares_usdc = vault.deposit(&usdc, &100_0000000, &99_0000000);
        assert_eq!(shares_usdc, 100_0000000);
        assert_eq!(vault.nav_usd(), 100 * USD_SCALE);

        // Deposit 1,000 XLM at $0.12 ($120.00) -> total NAV $220.00, +120 shares
        let shares_xlm = vault.deposit(&xlm, &1_000_0000000, &119_0000000);
        assert_eq!(shares_xlm, 120_0000000);
        assert_eq!(vault.total_supply(), 220_0000000);
        assert_eq!(vault.nav_usd(), 220 * USD_SCALE);

        // Lock 150 shares as collateral via CDP
        vault.set_locked_shares(&150_0000000);

        // Owner cannot mutate allocations while locked
        let single_alloc = vec![
            &env,
            AllocationTarget {
                adapter: adapter_id,
                venue,
                asset: xlm.clone(),
                target_bps: 10_000,
            },
        ];
        assert!(vault.try_set_allocations(&single_alloc).is_err());

        // Owner cannot redeem more than unlocked (220 - 150 = 70 shares unlocked)
        assert!(vault.try_redeem(&owner, &80_0000000, &usdc, &1).is_err());

        // Owner can redeem 50 unlocked shares for 50 USDC
        let out = vault.redeem(&owner, &50_0000000, &usdc, &49_0000000);
        assert_eq!(out, 50_0000000);
        assert_eq!(vault.balance(&owner), 170_0000000);

        // Owner cannot transfer locked shares to an arbitrary third party
        let third_party = Address::generate(&env);
        assert!(vault.try_transfer(&owner, &third_party, &30_0000000).is_err());

        // Unlock collateral and redeem remaining 50 USDC
        vault.set_locked_shares(&0);
        let out2 = vault.redeem(&owner, &50_0000000, &usdc, &49_0000000);
        assert_eq!(out2, 50_0000000);
    }

    #[test]
    fn resists_first_depositor_donation_inflation_attack() {
        let (env, owner, cdp, core_id, _oracle_id, adapter_id, venue, usdc, _xlm) = setup_env();
        let allocs = vec![
            &env,
            AllocationTarget {
                adapter: adapter_id,
                venue,
                asset: usdc.clone(),
                target_bps: 10_000,
            },
        ];

        let vault_id = env.register(
            TrussStrategyVaultContract,
            (
                owner.clone(),
                core_id,
                cdp,
                String::from_str(&env, "USDC Vault"),
                String::from_str(&env, "tUSDC"),
                usdc.clone(),
                allocs,
            ),
        );
        let vault = TrussStrategyVaultContractClient::new(&env, &vault_id);

        // Step 1: Tiny initial deposit (1 stroop = 0.0000001 USDC)
        let s1 = vault.deposit(&usdc, &1, &1);
        assert_eq!(s1, 1);

        // Step 2: Direct donation of 1,000 USDC into vault contract
        token::Client::new(&env, &usdc).transfer(&owner, &vault_id, &1_000_0000000);

        // Step 3: Subsequent deposit of 500 USDC still receives substantial non-zero shares
        // thanks to VIRTUAL_SHARES = 1_000_000 / VIRTUAL_NAV_USD = $0.10.
        let s2 = vault.deposit(&usdc, &500_0000000, &1);
        assert!(s2 > 400_000, "virtual shares must prevent zero-share rounding theft");
    }

    #[test]
    fn fails_closed_on_stale_oracle_price() {
        let (env, owner, cdp, core_id, oracle_id, adapter_id, venue, usdc, _xlm) = setup_env();
        let allocs = vec![
            &env,
            AllocationTarget {
                adapter: adapter_id,
                venue,
                asset: usdc.clone(),
                target_bps: 10_000,
            },
        ];
        let vault_id = env.register(
            TrussStrategyVaultContract,
            (
                owner,
                core_id,
                cdp,
                String::from_str(&env, "USDC Vault"),
                String::from_str(&env, "tUSDC"),
                usdc.clone(),
                allocs,
            ),
        );
        let vault = TrussStrategyVaultContractClient::new(&env, &vault_id);

        // Make oracle timestamp 2,000s old (> 900s max_staleness)
        LocalOracleHarnessClient::new(&env, &oracle_id).set_price(
            &symbol_short!("USDC"),
            &100_000_000_000_000,
            &1_797_545_500,
        );

        assert!(vault.try_deposit(&usdc, &10_0000000, &1).is_err());
    }

    #[test]
    fn scoped_operator_enforces_permissions_expiry_and_cannot_redeem() {
        let (env, owner, cdp, core_id, _oracle_id, adapter_id, venue, usdc, xlm) = setup_env();
        let allocs = vec![
            &env,
            AllocationTarget {
                adapter: adapter_id.clone(),
                venue: venue.clone(),
                asset: usdc.clone(),
                target_bps: 7_000,
            },
            AllocationTarget {
                adapter: adapter_id.clone(),
                venue: venue.clone(),
                asset: xlm.clone(),
                target_bps: 3_000,
            },
        ];

        let vault_id = env.register(
            TrussStrategyVaultContract,
            (
                owner.clone(),
                core_id,
                cdp,
                String::from_str(&env, "Agent Vault"),
                String::from_str(&env, "tAGT"),
                usdc.clone(),
                allocs,
            ),
        );
        let vault = TrussStrategyVaultContractClient::new(&env, &vault_id);
        let agent = Address::generate(&env);

        // Deposit 100 USDC as owner
        vault.deposit(&usdc, &100_0000000, &1);

        // Before delegation, operator calls fail
        assert!(vault.try_operator_deploy_all_idle(&9_500).is_err());
        assert!(vault.operator_config().is_none());

        // Owner delegates agent with rebalance/deploy only (allow_allocation_edits = false)
        let expiry = env.ledger().sequence() + 500;
        vault.set_operator(&agent, &false, &expiry);
        let cfg = vault.operator_config().expect("operator config set");
        assert_eq!(cfg.operator, agent);
        assert!(!cfg.allow_allocation_edits);
        assert_eq!(cfg.expires_at_ledger, expiry);

        // Agent CAN deploy idle funds into allowlisted venues
        let credited = vault.operator_deploy_all_idle(&9_500);
        assert_eq!(credited, 100_0000000);

        // Agent CANNOT edit allocations when allow_allocation_edits = false
        let updated_allocs = vec![
            &env,
            AllocationTarget {
                adapter: adapter_id.clone(),
                venue: venue.clone(),
                asset: usdc.clone(),
                target_bps: 5_000,
            },
            AllocationTarget {
                adapter: adapter_id,
                venue,
                asset: xlm,
                target_bps: 5_000,
            },
        ];
        assert!(vault.try_operator_set_allocations(&updated_allocs).is_err());

        // Agent CANNOT redeem owner's shares (agent owns 0 shares)
        assert!(vault.try_redeem(&agent, &10_0000000, &usdc, &1).is_err());

        // Owner grants allocation edit permission -> agent CAN update allocations while unlocked
        vault.set_operator(&agent, &true, &expiry);
        vault.operator_set_allocations(&updated_allocs);
        assert_eq!(vault.allocations().get(0).unwrap().target_bps, 5_000);

        // Locked collateral still blocks operator allocation edits
        vault.set_locked_shares(&50_0000000);
        assert!(vault.try_operator_set_allocations(&updated_allocs).is_err());
        vault.set_locked_shares(&0);

        // Advancing ledger past expiry automatically blocks operator calls
        env.ledger().with_mut(|l| l.sequence_number = expiry + 1);
        assert!(vault.try_operator_set_allocations(&updated_allocs).is_err());

        // Re-granting with a fresh expiry and then revoking immediately blocks all operator actions
        let fresh_expiry = env.ledger().sequence() + 200;
        vault.set_operator(&agent, &true, &fresh_expiry);
        vault.revoke_operator();
        assert!(vault.operator_config().is_none());
        assert!(vault.try_operator_set_allocations(&updated_allocs).is_err());
    }
}
