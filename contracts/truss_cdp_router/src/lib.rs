#![no_std]

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contracterror, contractimpl, contracttype, token, vec, Address, Env,
    IntoVal, Symbol, Val, Vec,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum CdpRouterError {
    InvalidAmount = 1,
    InvalidPath = 2,
    SlippageExceeded = 3,
    MathOverflow = 4,
    NoDebtToRepay = 5,
    InsufficientTrssForRepay = 6,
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

#[contractclient(name = "SoroswapRouterClient")]
pub trait SoroswapRouterInterface {
    fn swap_exact_tokens_for_tokens(
        env: Env,
        amount_in: i128,
        amount_out_min: i128,
        path: Vec<Address>,
        to: Address,
        deadline: u64,
    ) -> Vec<i128>;

    fn router_pair_for(env: Env, token_a: Address, token_b: Address) -> Address;
}

#[contractclient(name = "TrssCdpClient")]
pub trait TrssCdpInterface {
    fn lock_and_borrow(
        env: Env,
        owner: Address,
        vault: Address,
        shares: i128,
        trss_amount: i128,
    ) -> Val;
    fn repay(env: Env, payer: Address, owner: Address, vault: Address, trss_amount: i128) -> Val;
    fn release_collateral(env: Env, owner: Address, vault: Address, shares: i128) -> Val;
    fn position_health(env: Env, owner: Address, vault: Address) -> PositionHealthSummary;
}

/// Stateless 1-click atomic router bundling Soroswap swaps with TRSS CDP borrow/repay operations
/// into a single Soroban transaction and single Freighter wallet signature.
#[contract]
pub struct TrussCdpRouterContract;

#[contractimpl]
impl TrussCdpRouterContract {
    fn swap_from_owner_into_self(
        env: &Env,
        owner: &Address,
        router: &Address,
        path: &Vec<Address>,
        amount_in: i128,
        amount_out_min: i128,
        deadline: u64,
    ) -> Result<i128, CdpRouterError> {
        if amount_in <= 0 || amount_out_min < 0 {
            return Err(CdpRouterError::InvalidAmount);
        }
        if path.len() < 2 {
            return Err(CdpRouterError::InvalidPath);
        }

        let token_in = path.get(0).ok_or(CdpRouterError::InvalidPath)?;
        let token_next = path.get(1).ok_or(CdpRouterError::InvalidPath)?;
        let token_out = path
            .get(path.len() - 1)
            .ok_or(CdpRouterError::InvalidPath)?;

        let self_addr = env.current_contract_address();
        let in_client = token::Client::new(env, &token_in);
        let out_client = token::Client::new(env, &token_out);

        in_client.transfer(owner, &self_addr, &amount_in);

        let router_client = SoroswapRouterClient::new(env, router);
        let first_pair = router_client.router_pair_for(&token_in, &token_next);
        let out_before = out_client.balance(&self_addr);

        env.authorize_as_current_contract(vec![
            env,
            InvokerContractAuthEntry::Contract(SubContractInvocation {
                context: ContractContext {
                    contract: token_in,
                    fn_name: Symbol::new(env, "transfer"),
                    args: (self_addr.clone(), first_pair, amount_in).into_val(env),
                },
                sub_invocations: vec![env],
            }),
        ]);

        let _amounts = router_client.swap_exact_tokens_for_tokens(
            &amount_in,
            &amount_out_min,
            path,
            &self_addr,
            &deadline,
        );

        let out_after = out_client.balance(&self_addr);
        let actual_out = out_after
            .checked_sub(out_before)
            .ok_or(CdpRouterError::MathOverflow)?;
        if actual_out < amount_out_min || actual_out <= 0 {
            return Err(CdpRouterError::SlippageExceeded);
        }

        Ok(actual_out)
    }

    /// Atomically locks vault collateral shares, borrows TRSS from `trss_cdp`, and swaps that TRSS
    /// into `path[last]` (e.g. USDC) via Soroswap in a single transaction.
    pub fn borrow_and_swap(
        env: Env,
        owner: Address,
        cdp: Address,
        vault: Address,
        shares: i128,
        trss_amount: i128,
        router: Address,
        path: Vec<Address>,
        min_amount_out: i128,
        deadline: u64,
    ) -> Result<i128, CdpRouterError> {
        owner.require_auth();
        if shares <= 0 || trss_amount <= 0 {
            return Err(CdpRouterError::InvalidAmount);
        }
        if path.len() < 2 {
            return Err(CdpRouterError::InvalidPath);
        }

        let cdp_client = TrssCdpClient::new(&env, &cdp);
        let _ = cdp_client.lock_and_borrow(&owner, &vault, &shares, &trss_amount);

        let actual_out = Self::swap_from_owner_into_self(
            &env,
            &owner,
            &router,
            &path,
            trss_amount,
            min_amount_out,
            deadline,
        )?;

        let token_out = path
            .get(path.len() - 1)
            .ok_or(CdpRouterError::InvalidPath)?;
        let self_addr = env.current_contract_address();
        token::Client::new(&env, &token_out).transfer(&self_addr, &owner, &actual_out);
        Ok(actual_out)
    }

    /// Atomically swaps `path[0]` (e.g. USDC) into `path[last]` (TRSS) via Soroswap,
    /// repays exact live accrued debt as contract payer (immune to per-second interest drift
    /// between simulation and ledger execution), unlocks `release_shares`, and refunds any TRSS dust.
    pub fn swap_and_repay(
        env: Env,
        owner: Address,
        cdp: Address,
        vault: Address,
        router: Address,
        path: Vec<Address>,
        amount_in: i128,
        min_trss_out: i128,
        repay_trss_amount: i128,
        release_shares: i128,
        deadline: u64,
    ) -> Result<i128, CdpRouterError> {
        owner.require_auth();
        if repay_trss_amount <= 0 || release_shares < 0 || amount_in < 0 {
            return Err(CdpRouterError::InvalidAmount);
        }
        if path.len() < 2 {
            return Err(CdpRouterError::InvalidPath);
        }

        let trss_token = path
            .get(path.len() - 1)
            .ok_or(CdpRouterError::InvalidPath)?;
        let self_addr = env.current_contract_address();
        let trss_client = token::Client::new(&env, &trss_token);

        let swapped_trss = if amount_in > 0 {
            Self::swap_from_owner_into_self(
                &env,
                &owner,
                &router,
                &path,
                amount_in,
                min_trss_out,
                deadline,
            )?
        } else {
            0
        };

        // If owner already holds TRSS covering part/all of `repay_trss_amount`, top up the router.
        if repay_trss_amount > swapped_trss {
            let top_up = repay_trss_amount - swapped_trss;
            trss_client.transfer(&owner, &self_addr, &top_up);
        }

        let cdp_client = TrssCdpClient::new(&env, &cdp);
        let health = cdp_client.position_health(&owner, &vault);
        if health.total_debt <= 0 {
            return Err(CdpRouterError::NoDebtToRepay);
        }

        let exact_burn = if repay_trss_amount > health.total_debt {
            health.total_debt
        } else {
            repay_trss_amount
        };

        let router_trss_bal = trss_client.balance(&self_addr);
        if router_trss_bal < exact_burn {
            return Err(CdpRouterError::InsufficientTrssForRepay);
        }

        // Contract authorizes exact live burn at execution timestamp (zero interest-drift mismatch).
        env.authorize_as_current_contract(vec![
            &env,
            InvokerContractAuthEntry::Contract(SubContractInvocation {
                context: ContractContext {
                    contract: trss_token.clone(),
                    fn_name: Symbol::new(&env, "burn"),
                    args: (self_addr.clone(), exact_burn).into_val(&env),
                },
                sub_invocations: vec![&env],
            }),
        ]);

        let _ = cdp_client.repay(&self_addr, &owner, &vault, &exact_burn);

        if release_shares > 0 {
            let _ = cdp_client.release_collateral(&owner, &vault, &release_shares);
        }

        // Return any excess TRSS dust directly to owner.
        let leftover = trss_client.balance(&self_addr);
        if leftover > 0 {
            trss_client.transfer(&self_addr, &owner, &leftover);
        }

        Ok(exact_burn)
    }
}
