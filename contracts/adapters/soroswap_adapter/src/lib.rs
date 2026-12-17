#![no_std]

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contracterror, contractimpl, token, vec, Address, Env, IntoVal,
    Symbol, Vec,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum SoroswapAdapterError {
    InvalidAmount = 1,
    InvalidPath = 2,
    SlippageExceeded = 3,
    MathOverflow = 4,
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

/// Stateless swap adapter targeting live Soroswap Router on Stellar Testnet.
/// Verified Router: CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD
#[contract]
pub struct SoroswapAdapterContract;

#[contractimpl]
impl SoroswapAdapterContract {
    pub fn protocol_id(env: Env) -> Symbol {
        Symbol::new(&env, "soroswap")
    }

    /// Executes a live Soroswap exact-input swap using tokens transferred into this adapter,
    /// enforces `amount_out_min`, and immediately forwards all received `path[last]` to `recipient`.
    pub fn swap_exact_in(
        env: Env,
        router: Address,
        amount_in: i128,
        amount_out_min: i128,
        path: Vec<Address>,
        recipient: Address,
        deadline: u64,
    ) -> Result<i128, SoroswapAdapterError> {
        if amount_in <= 0 || amount_out_min < 0 {
            return Err(SoroswapAdapterError::InvalidAmount);
        }
        if path.len() < 2 {
            return Err(SoroswapAdapterError::InvalidPath);
        }

        let token_in = path.get(0).ok_or(SoroswapAdapterError::InvalidPath)?;
        let token_next = path.get(1).ok_or(SoroswapAdapterError::InvalidPath)?;
        let token_out = path
            .get(path.len() - 1)
            .ok_or(SoroswapAdapterError::InvalidPath)?;

        let self_addr = env.current_contract_address();
        let router_client = SoroswapRouterClient::new(&env, &router);
        let first_pair = router_client.router_pair_for(&token_in, &token_next);

        let out_token_client = token::Client::new(&env, &token_out);
        let out_before = out_token_client.balance(&self_addr);

        // Authorize Soroswap router to transfer `amount_in` from this adapter into `first_pair`.
        env.authorize_as_current_contract(vec![
            &env,
            InvokerContractAuthEntry::Contract(SubContractInvocation {
                context: ContractContext {
                    contract: token_in,
                    fn_name: Symbol::new(&env, "transfer"),
                    args: (self_addr.clone(), first_pair, amount_in).into_val(&env),
                },
                sub_invocations: vec![&env],
            }),
        ]);

        let _amounts = router_client.swap_exact_tokens_for_tokens(
            &amount_in,
            &amount_out_min,
            &path,
            &self_addr,
            &deadline,
        );

        let out_after = out_token_client.balance(&self_addr);
        let actual_out = out_after
            .checked_sub(out_before)
            .ok_or(SoroswapAdapterError::MathOverflow)?;
        if actual_out < amount_out_min || actual_out <= 0 {
            return Err(SoroswapAdapterError::SlippageExceeded);
        }

        out_token_client.transfer(&self_addr, &recipient, &actual_out);
        Ok(actual_out)
    }
}
