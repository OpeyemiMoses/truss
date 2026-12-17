#![no_std]

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contracterror, contractimpl, contracttype, token, vec, Address, Env,
    IntoVal, Symbol, Vec,
};

const PERSISTENT_TTL_THRESHOLD: u32 = 51_840;
const PERSISTENT_TTL_EXTEND_TO: u32 = 1_555_200;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum DefindexAdapterError {
    InvalidAmount = 1,
    SlippageExceeded = 2,
    InsufficientVaultShares = 3,
    MathOverflow = 4,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct StrategyAllocation {
    pub strategy_address: Address,
    pub amount: i128,
    pub paused: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AssetInvestmentAllocation {
    pub asset: Address,
    pub strategy_allocations: Vec<Option<StrategyAllocation>>,
}

#[contractclient(name = "DefindexVaultClient")]
pub trait DefindexVaultInterface {
    fn deposit(
        env: Env,
        amounts_desired: Vec<i128>,
        amounts_min: Vec<i128>,
        from: Address,
        invest: bool,
    ) -> (Vec<i128>, i128, Option<Vec<Option<AssetInvestmentAllocation>>>);

    fn withdraw(
        env: Env,
        df_amount: i128,
        min_amounts_out: Vec<i128>,
        from: Address,
    ) -> Vec<i128>;

    fn get_asset_amounts_per_shares(env: Env, vault_shares: i128) -> Vec<i128>;
    fn balance(env: Env, id: Address) -> i128;
    fn total_supply(env: Env) -> i128;
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    // Strictly isolated per-vault DeFindex DFXV share balance: (vault, df_vault) -> df_shares
    VaultDfShares(Address, Address),
}

fn extend_key_ttl(env: &Env, key: &DataKey) {
    if env.storage().persistent().has(key) {
        env.storage()
            .persistent()
            .extend_ttl(key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND_TO);
    }
}

/// Thin adapter targeting live single-asset DeFindex vaults on Stellar Testnet.
/// Verified Factory: CDSCWE4GLNBYYTES2OCYDFQA2LLY4RBIAX6ZI32VSUXD7GO6HRPO4A32
#[contract]
pub struct DefindexAdapterContract;

#[contractimpl]
impl DefindexAdapterContract {
    pub fn protocol_id(env: Env) -> Symbol {
        Symbol::new(&env, "defindex")
    }

    pub fn is_instant_withdrawal(_env: Env, _venue: Address) -> bool {
        true
    }

    /// Deposits `amount` of `asset` (already transferred by `vault` into this adapter)
    /// into live DeFindex `venue` vault with `invest = true` and credits exact minted DFXV shares to `vault`.
    pub fn deposit(
        env: Env,
        vault: Address,
        venue: Address,
        asset: Address,
        amount: i128,
        min_out: i128,
    ) -> Result<i128, DefindexAdapterError> {
        vault.require_auth();
        if amount <= 0 {
            return Err(DefindexAdapterError::InvalidAmount);
        }

        let self_addr = env.current_contract_address();
        let df = DefindexVaultClient::new(&env, &venue);

        // Authorize DeFindex vault to pull `amount` of `asset` from this adapter.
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

        let (deposited_amounts, minted_df_shares, _) = df.deposit(
            &vec![&env, amount],
            &vec![&env, min_out],
            &self_addr,
            &true,
        );
        if minted_df_shares <= 0 {
            return Err(DefindexAdapterError::SlippageExceeded);
        }

        let key = DataKey::VaultDfShares(vault, venue);
        let cur: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        let next = cur
            .checked_add(minted_df_shares)
            .ok_or(DefindexAdapterError::MathOverflow)?;
        env.storage().persistent().set(&key, &next);
        extend_key_ttl(&env, &key);

        let actual_dep = deposited_amounts.get(0).unwrap_or(0);
        if actual_dep < min_out {
            return Err(DefindexAdapterError::SlippageExceeded);
        }
        Ok(actual_dep)
    }

    /// Withdraws underlying `asset` targeting `amount` from live DeFindex `venue` vault,
    /// strictly bounded by `vault`'s isolated DFXV shares, and transfers received tokens to `vault`.
    pub fn withdraw(
        env: Env,
        vault: Address,
        venue: Address,
        asset: Address,
        amount: i128,
        min_out: i128,
    ) -> Result<i128, DefindexAdapterError> {
        vault.require_auth();
        if amount <= 0 {
            return Err(DefindexAdapterError::InvalidAmount);
        }

        let key = DataKey::VaultDfShares(vault.clone(), venue.clone());
        let vault_df_shares: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        if vault_df_shares <= 0 {
            return Err(DefindexAdapterError::InsufficientVaultShares);
        }

        let df = DefindexVaultClient::new(&env, &venue);
        let amounts_for_all = df.get_asset_amounts_per_shares(&vault_df_shares);
        let total_underlying = amounts_for_all.get(0).unwrap_or(0);
        if total_underlying <= 0 || amount > total_underlying {
            return Err(DefindexAdapterError::InsufficientVaultShares);
        }

        // Convert desired underlying amount into proportional DFXV shares (round up, capped at vault_df_shares).
        let shares_needed = if amount == total_underlying {
            vault_df_shares
        } else {
            let num = amount
                .checked_mul(vault_df_shares)
                .ok_or(DefindexAdapterError::MathOverflow)?;
            let mut s = (num + total_underlying - 1) / total_underlying;
            if s > vault_df_shares {
                s = vault_df_shares;
            }
            if s <= 0 {
                s = 1;
            }
            s
        };

        let self_addr = env.current_contract_address();
        let tok = token::Client::new(&env, &asset);
        let bal_before = tok.balance(&self_addr);

        let _withdrawn = df.withdraw(&shares_needed, &vec![&env, min_out], &self_addr);

        env.storage()
            .persistent()
            .set(&key, &(vault_df_shares - shares_needed));
        extend_key_ttl(&env, &key);

        let bal_after = tok.balance(&self_addr);
        let actual_out = bal_after
            .checked_sub(bal_before)
            .ok_or(DefindexAdapterError::MathOverflow)?;
        if actual_out < min_out || actual_out <= 0 {
            return Err(DefindexAdapterError::SlippageExceeded);
        }

        tok.transfer(&self_addr, &vault, &actual_out);
        Ok(actual_out)
    }

    /// Returns live underlying value of `vault`'s DeFindex shares via `get_asset_amounts_per_shares`.
    pub fn underlying_value(env: Env, vault: Address, venue: Address, _asset: Address) -> i128 {
        let key = DataKey::VaultDfShares(vault, venue.clone());
        let vault_df_shares: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        if vault_df_shares <= 0 {
            return 0;
        }
        extend_key_ttl(&env, &key);
        let df = DefindexVaultClient::new(&env, &venue);
        let amounts = df.get_asset_amounts_per_shares(&vault_df_shares);
        amounts.get(0).unwrap_or(0)
    }

    pub fn liquidity_available(env: Env, venue: Address, asset: Address) -> i128 {
        token::Client::new(&env, &asset).balance(&venue)
    }

    pub fn vault_df_shares(env: Env, vault: Address, venue: Address) -> i128 {
        let key = DataKey::VaultDfShares(vault, venue);
        env.storage().persistent().get(&key).unwrap_or(0)
    }
}
