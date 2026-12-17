#![no_std]

use soroban_sdk::{contract, contractimpl, Env, Symbol};

/// Thin stateless swap adapter targeting live Soroswap Router on Stellar Testnet.
/// Verified Router: CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD
#[contract]
pub struct SoroswapAdapterContract;

#[contractimpl]
impl SoroswapAdapterContract {
    pub fn protocol_id(env: Env) -> Symbol {
        Symbol::new(&env, "soroswap")
    }
}
