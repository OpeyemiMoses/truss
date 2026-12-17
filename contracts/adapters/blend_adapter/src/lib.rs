#![no_std]

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contracterror, contractimpl, contracttype, token, vec, Address, Env,
    IntoVal, Map, Symbol, Vec,
};

const SCALAR_12: i128 = 1_000_000_000_000;
const REQUEST_TYPE_SUPPLY: u32 = 0;
const REQUEST_TYPE_WITHDRAW: u32 = 1;

const PERSISTENT_TTL_THRESHOLD: u32 = 51_840;
const PERSISTENT_TTL_EXTEND_TO: u32 = 1_555_200;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum BlendAdapterError {
    InvalidAmount = 1,
    SlippageExceeded = 2,
    InsufficientVaultPosition = 3,
    MathOverflow = 4,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Request {
    pub request_type: u32,
    pub address: Address,
    pub amount: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Positions {
    pub liabilities: Map<u32, i128>,
    pub collateral: Map<u32, i128>,
    pub supply: Map<u32, i128>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ReserveConfig {
    pub index: u32,
    pub decimals: u32,
    pub c_factor: u32,
    pub l_factor: u32,
    pub util: u32,
    pub max_util: u32,
    pub r_base: u32,
    pub r_one: u32,
    pub r_two: u32,
    pub r_three: u32,
    pub reactivity: u32,
    pub supply_cap: i128,
    pub enabled: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ReserveData {
    pub d_rate: i128,
    pub b_rate: i128,
    pub ir_mod: i128,
    pub b_supply: i128,
    pub d_supply: i128,
    pub backstop_credit: i128,
    pub last_time: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Reserve {
    pub asset: Address,
    pub config: ReserveConfig,
    pub data: ReserveData,
    pub scalar: i128,
}

#[contractclient(name = "BlendPoolClient")]
pub trait BlendPoolInterface {
    fn submit(
        env: Env,
        from: Address,
        spender: Address,
        to: Address,
        requests: Vec<Request>,
    ) -> Positions;
    fn get_positions(env: Env, address: Address) -> Positions;
    fn get_reserve(env: Env, asset: Address) -> Reserve;
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    // Strictly isolated per-vault Blend bToken supply balance: (vault, pool, asset) -> b_shares
    VaultBShares(Address, Address, Address),
}

fn extend_key_ttl(env: &Env, key: &DataKey) {
    if env.storage().persistent().has(key) {
        env.storage()
            .persistent()
            .extend_ttl(key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND_TO);
    }
}

/// Thin adapter targeting live Blend Protocol v2 pools on Stellar Testnet.
/// Verified Pool TestnetV2: CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF
#[contract]
pub struct BlendAdapterContract;

#[contractimpl]
impl BlendAdapterContract {
    pub fn protocol_id(env: Env) -> Symbol {
        Symbol::new(&env, "blend_v2")
    }

    pub fn is_instant_withdrawal(_env: Env, _venue: Address) -> bool {
        true
    }

    /// Supplies `amount` of `asset` (already transferred by `vault` into this adapter)
    /// into live Blend v2 `venue` pool and credits exact minted bTokens to `vault`.
    pub fn deposit(
        env: Env,
        vault: Address,
        venue: Address,
        asset: Address,
        amount: i128,
        min_out: i128,
    ) -> Result<i128, BlendAdapterError> {
        vault.require_auth();
        if amount <= 0 {
            return Err(BlendAdapterError::InvalidAmount);
        }

        let self_addr = env.current_contract_address();
        let pool = BlendPoolClient::new(&env, &venue);
        let reserve = pool.get_reserve(&asset);
        let reserve_idx = reserve.config.index;

        let pos_before = pool.get_positions(&self_addr);
        let b_before = pos_before.supply.get(reserve_idx).unwrap_or(0);

        // Authorize Blend pool to pull `amount` of `asset` from this adapter.
        env.authorize_as_current_contract(vec![
            &env,
            InvokerContractAuthEntry::Contract(SubContractInvocation {
                context: ContractContext {
                    contract: asset.clone(),
                    fn_name: Symbol::new(&env, "transfer"),
                    args: (self_addr.clone(), venue.clone(), amount).into_val(&env),
                },
                sub_invocations: vec![&env],
            }),
        ]);

        let requests = vec![
            &env,
            Request {
                request_type: REQUEST_TYPE_SUPPLY,
                address: asset.clone(),
                amount,
            },
        ];
        let pos_after = pool.submit(&self_addr, &self_addr, &self_addr, &requests);
        let b_after = pos_after.supply.get(reserve_idx).unwrap_or(0);
        let delta_b = b_after
            .checked_sub(b_before)
            .ok_or(BlendAdapterError::MathOverflow)?;
        if delta_b <= 0 {
            return Err(BlendAdapterError::SlippageExceeded);
        }

        let key = DataKey::VaultBShares(vault, venue, asset);
        let cur_b: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        let new_b = cur_b
            .checked_add(delta_b)
            .ok_or(BlendAdapterError::MathOverflow)?;
        env.storage().persistent().set(&key, &new_b);
        extend_key_ttl(&env, &key);

        let updated_reserve = pool.get_reserve(&reserve.asset);
        let credited_underlying = delta_b
            .checked_mul(updated_reserve.data.b_rate)
            .ok_or(BlendAdapterError::MathOverflow)?
            / SCALAR_12;
        if credited_underlying < min_out {
            return Err(BlendAdapterError::SlippageExceeded);
        }
        Ok(credited_underlying)
    }

    /// Withdraws up to `amount` of underlying `asset` from Blend v2 `venue` pool
    /// strictly bounded by `vault`'s isolated bToken balance, and transfers it to `vault`.
    pub fn withdraw(
        env: Env,
        vault: Address,
        venue: Address,
        asset: Address,
        amount: i128,
        min_out: i128,
    ) -> Result<i128, BlendAdapterError> {
        vault.require_auth();
        if amount <= 0 {
            return Err(BlendAdapterError::InvalidAmount);
        }

        let key = DataKey::VaultBShares(vault.clone(), venue.clone(), asset.clone());
        let vault_b: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        if vault_b <= 0 {
            return Err(BlendAdapterError::InsufficientVaultPosition);
        }

        let self_addr = env.current_contract_address();
        let pool = BlendPoolClient::new(&env, &venue);
        let reserve = pool.get_reserve(&asset);
        let reserve_idx = reserve.config.index;
        let max_vault_underlying = vault_b
            .checked_mul(reserve.data.b_rate)
            .ok_or(BlendAdapterError::MathOverflow)?
            / SCALAR_12;
        if amount > max_vault_underlying {
            return Err(BlendAdapterError::InsufficientVaultPosition);
        }

        let tok = token::Client::new(&env, &asset);
        let bal_before = tok.balance(&self_addr);
        let pos_before = pool.get_positions(&self_addr);
        let b_before = pos_before.supply.get(reserve_idx).unwrap_or(0);

        let requests = vec![
            &env,
            Request {
                request_type: REQUEST_TYPE_WITHDRAW,
                address: asset.clone(),
                amount,
            },
        ];
        let pos_after = pool.submit(&self_addr, &self_addr, &self_addr, &requests);
        let b_after = pos_after.supply.get(reserve_idx).unwrap_or(0);
        let b_burned = b_before
            .checked_sub(b_after)
            .ok_or(BlendAdapterError::MathOverflow)?;
        if b_burned > vault_b {
            return Err(BlendAdapterError::InsufficientVaultPosition);
        }

        env.storage().persistent().set(&key, &(vault_b - b_burned));
        extend_key_ttl(&env, &key);

        let bal_after = tok.balance(&self_addr);
        let actual_out = bal_after
            .checked_sub(bal_before)
            .ok_or(BlendAdapterError::MathOverflow)?;
        if actual_out < min_out || actual_out <= 0 {
            return Err(BlendAdapterError::SlippageExceeded);
        }

        tok.transfer(&self_addr, &vault, &actual_out);
        Ok(actual_out)
    }

    /// Returns real live underlying value (in `asset` base units) owned by `vault`,
    /// accruing block-by-block from Blend's live `b_rate`.
    pub fn underlying_value(env: Env, vault: Address, venue: Address, asset: Address) -> i128 {
        let key = DataKey::VaultBShares(vault, venue.clone(), asset.clone());
        let vault_b: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        if vault_b <= 0 {
            return 0;
        }
        extend_key_ttl(&env, &key);
        let pool = BlendPoolClient::new(&env, &venue);
        let reserve = pool.get_reserve(&asset);
        vault_b.saturating_mul(reserve.data.b_rate) / SCALAR_12
    }

    pub fn liquidity_available(env: Env, venue: Address, asset: Address) -> i128 {
        token::Client::new(&env, &asset).balance(&venue)
    }

    pub fn vault_b_shares(env: Env, vault: Address, venue: Address, asset: Address) -> i128 {
        let key = DataKey::VaultBShares(vault, venue, asset);
        env.storage().persistent().get(&key).unwrap_or(0)
    }
}
