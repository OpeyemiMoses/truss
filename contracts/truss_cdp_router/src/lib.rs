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

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{
        testutils::Address as _,
        token::{Client as TokenClient, StellarAssetClient},
        Address, Env, Vec,
    };

    #[contract]
    struct MockPair;

    #[contractimpl]
    impl MockPair {}

    #[contract]
    struct MockRouter;

    #[contractimpl]
    impl MockRouter {
        pub fn init(env: Env, pair: Address, rate_num: i128, rate_den: i128) {
            env.storage().instance().set(&Symbol::new(&env, "pair"), &pair);
            env.storage().instance().set(&Symbol::new(&env, "num"), &rate_num);
            env.storage().instance().set(&Symbol::new(&env, "den"), &rate_den);
        }

        pub fn router_pair_for(env: Env, _token_a: Address, _token_b: Address) -> Address {
            env.storage()
                .instance()
                .get(&Symbol::new(&env, "pair"))
                .unwrap()
        }

        pub fn swap_exact_tokens_for_tokens(
            env: Env,
            amount_in: i128,
            amount_out_min: i128,
            path: Vec<Address>,
            to: Address,
            _deadline: u64,
        ) -> Vec<i128> {
            let pair: Address = env
                .storage()
                .instance()
                .get(&Symbol::new(&env, "pair"))
                .unwrap();
            let num: i128 = env
                .storage()
                .instance()
                .get(&Symbol::new(&env, "num"))
                .unwrap();
            let den: i128 = env
                .storage()
                .instance()
                .get(&Symbol::new(&env, "den"))
                .unwrap();

            let token_in = path.get(0).unwrap();
            let token_out = path.get(path.len() - 1).unwrap();
            TokenClient::new(&env, &token_in).transfer(&to, &pair, &amount_in);

            let amount_out = (amount_in * num) / den;
            assert!(amount_out >= amount_out_min, "slippage");
            StellarAssetClient::new(&env, &token_out).mint(&to, &amount_out);

            let mut out = Vec::new(&env);
            out.push_back(amount_in);
            out.push_back(amount_out);
            out
        }
    }

    #[contract]
    struct MockCdp;

    #[contractimpl]
    impl MockCdp {
        pub fn init(env: Env, trss: Address) {
            env.storage().instance().set(&Symbol::new(&env, "trss"), &trss);
            env.storage().instance().set(&Symbol::new(&env, "debt"), &0i128);
            env.storage().instance().set(&Symbol::new(&env, "locked"), &0i128);
        }

        pub fn accrue_extra(env: Env, extra_interest: i128) {
            let cur: i128 = env
                .storage()
                .instance()
                .get(&Symbol::new(&env, "debt"))
                .unwrap_or(0);
            env.storage()
                .instance()
                .set(&Symbol::new(&env, "debt"), &(cur + extra_interest));
        }

        pub fn lock_and_borrow(
            env: Env,
            owner: Address,
            _vault: Address,
            shares: i128,
            trss_amount: i128,
        ) -> i128 {
            owner.require_auth();
            let locked: i128 = env
                .storage()
                .instance()
                .get(&Symbol::new(&env, "locked"))
                .unwrap_or(0);
            let debt: i128 = env
                .storage()
                .instance()
                .get(&Symbol::new(&env, "debt"))
                .unwrap_or(0);
            env.storage()
                .instance()
                .set(&Symbol::new(&env, "locked"), &(locked + shares));
            env.storage()
                .instance()
                .set(&Symbol::new(&env, "debt"), &(debt + trss_amount));

            let trss: Address = env
                .storage()
                .instance()
                .get(&Symbol::new(&env, "trss"))
                .unwrap();
            StellarAssetClient::new(&env, &trss).mint(&owner, &trss_amount);
            debt + trss_amount
        }

        pub fn position_health(env: Env, _owner: Address, _vault: Address) -> PositionHealthSummary {
            let locked: i128 = env
                .storage()
                .instance()
                .get(&Symbol::new(&env, "locked"))
                .unwrap_or(0);
            let debt: i128 = env
                .storage()
                .instance()
                .get(&Symbol::new(&env, "debt"))
                .unwrap_or(0);
            PositionHealthSummary {
                locked_shares: locked,
                collateral_value_trss: locked * 2,
                borrow_capacity_trss: locked,
                principal_debt: debt,
                accrued_interest: 0,
                total_debt: debt,
                health_factor_1e7: 20_000_000,
                liquidatable: false,
            }
        }

        pub fn repay(
            env: Env,
            payer: Address,
            _owner: Address,
            _vault: Address,
            trss_amount: i128,
        ) -> i128 {
            payer.require_auth();
            let trss: Address = env
                .storage()
                .instance()
                .get(&Symbol::new(&env, "trss"))
                .unwrap();
            TokenClient::new(&env, &trss).burn(&payer, &trss_amount);
            let debt: i128 = env
                .storage()
                .instance()
                .get(&Symbol::new(&env, "debt"))
                .unwrap_or(0);
            let next = if debt > trss_amount {
                debt - trss_amount
            } else {
                0
            };
            env.storage().instance().set(&Symbol::new(&env, "debt"), &next);
            next
        }

        pub fn release_collateral(env: Env, owner: Address, _vault: Address, shares: i128) -> i128 {
            owner.require_auth();
            let locked: i128 = env
                .storage()
                .instance()
                .get(&Symbol::new(&env, "locked"))
                .unwrap_or(0);
            let next = locked - shares;
            env.storage()
                .instance()
                .set(&Symbol::new(&env, "locked"), &next);
            next
        }
    }

    #[test]
    fn atomic_borrow_and_swap_then_interest_drift_safe_repay_refunds_dust() {
        let env = Env::default();
        env.mock_all_auths_allowing_non_root_auth();

        let admin = Address::generate(&env);
        let owner = Address::generate(&env);
        let vault = Address::generate(&env);

        let trss_id = env.register_stellar_asset_contract_v2(admin.clone()).address();
        let usdc_id = env.register_stellar_asset_contract_v2(admin.clone()).address();
        let trss_tok = TokenClient::new(&env, &trss_id);
        let usdc_tok = TokenClient::new(&env, &usdc_id);

        let pair_id = env.register(MockPair, ());
        let router_id = env.register(MockRouter, ());
        MockRouterClient::new(&env, &router_id).init(&pair_id, &1, &1);

        let cdp_id = env.register(MockCdp, ());
        let cdp_client = MockCdpClient::new(&env, &cdp_id);
        cdp_client.init(&trss_id);

        let cdp_router_id = env.register(TrussCdpRouterContract, ());
        let cdp_router = TrussCdpRouterContractClient::new(&env, &cdp_router_id);

        // 1. 1-click atomic borrow_and_swap: lock 80 shares, borrow 10 TRSS, receive 10 USDC
        let mut borrow_path = Vec::new(&env);
        borrow_path.push_back(trss_id.clone());
        borrow_path.push_back(usdc_id.clone());

        let usdc_out = cdp_router.borrow_and_swap(
            &owner,
            &cdp_id,
            &vault,
            &80_000_000,
            &10_000_000,
            &router_id,
            &borrow_path,
            &9_500_000,
            &999_999,
        );
        assert_eq!(usdc_out, 10_000_000);
        assert_eq!(usdc_tok.balance(&owner), 10_000_000);
        assert_eq!(trss_tok.balance(&owner), 0);

        // 2. Simulate live per-second interest accrual (+25 stroops) and mint extra USDC for fee/interest
        cdp_client.accrue_extra(&25);
        StellarAssetClient::new(&env, &usdc_id).mint(&owner, &500_000);

        // 3. 1-click atomic swap_and_repay: swap 10.50 USDC -> 10.50 TRSS, burn exact 10.0000025 TRSS,
        //    unlock all 80 shares, and refund leftover 0.4999975 TRSS dust to owner.
        let mut repay_path = Vec::new(&env);
        repay_path.push_back(usdc_id.clone());
        repay_path.push_back(trss_id.clone());

        let burned = cdp_router.swap_and_repay(
            &owner,
            &cdp_id,
            &vault,
            &router_id,
            &repay_path,
            &10_500_000,
            &10_000_025,
            &10_100_000,
            &80_000_000,
            &999_999,
        );

        assert_eq!(burned, 10_000_025);
        let post = cdp_client.position_health(&owner, &vault);
        assert_eq!(post.total_debt, 0);
        assert_eq!(post.locked_shares, 0);
        assert_eq!(trss_tok.balance(&cdp_router_id), 0);
        assert_eq!(trss_tok.balance(&owner), 499_975);
    }

    #[test]
    fn rejects_invalid_amounts_paths_and_empty_debt() {
        let env = Env::default();
        env.mock_all_auths();

        let admin = Address::generate(&env);
        let owner = Address::generate(&env);
        let vault = Address::generate(&env);

        let trss_id = env.register_stellar_asset_contract_v2(admin.clone()).address();
        let usdc_id = env.register_stellar_asset_contract_v2(admin.clone()).address();

        let pair_id = env.register(MockPair, ());
        let router_id = env.register(MockRouter, ());
        MockRouterClient::new(&env, &router_id).init(&pair_id, &1, &1);

        let cdp_id = env.register(MockCdp, ());
        MockCdpClient::new(&env, &cdp_id).init(&trss_id);

        let cdp_router_id = env.register(TrussCdpRouterContract, ());
        let cdp_router = TrussCdpRouterContractClient::new(&env, &cdp_router_id);

        let mut short_path = Vec::new(&env);
        short_path.push_back(trss_id.clone());

        assert_eq!(
            cdp_router.try_borrow_and_swap(
                &owner,
                &cdp_id,
                &vault,
                &0,
                &10_000_000,
                &router_id,
                &short_path,
                &1,
                &999_999,
            ),
            Err(Ok(CdpRouterError::InvalidAmount))
        );

        assert_eq!(
            cdp_router.try_borrow_and_swap(
                &owner,
                &cdp_id,
                &vault,
                &10_000_000,
                &10_000_000,
                &router_id,
                &short_path,
                &1,
                &999_999,
            ),
            Err(Ok(CdpRouterError::InvalidPath))
        );

        let mut repay_path = Vec::new(&env);
        repay_path.push_back(usdc_id.clone());
        repay_path.push_back(trss_id.clone());
        StellarAssetClient::new(&env, &trss_id).mint(&owner, &1_000_000);

        // Repaying when CDP has zero live debt must fail cleanly with NoDebtToRepay.
        assert_eq!(
            cdp_router.try_swap_and_repay(
                &owner,
                &cdp_id,
                &vault,
                &router_id,
                &repay_path,
                &0,
                &0,
                &1_000_000,
                &0,
                &999_999,
            ),
            Err(Ok(CdpRouterError::NoDebtToRepay))
        );
    }
}
