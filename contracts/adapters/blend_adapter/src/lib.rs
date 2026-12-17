#![no_std]

use soroban_sdk::{contract, contractimpl, Address, Env, Symbol};

/// Thin stateless adapter targeting live Blend Protocol v2 on Stellar Testnet.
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
}
