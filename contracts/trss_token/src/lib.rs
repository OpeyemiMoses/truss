#![no_std]

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, Address, Env, String};

const INSTANCE_TTL_THRESHOLD: u32 = 17_280;
const INSTANCE_TTL_EXTEND_TO: u32 = 518_400;
const PERSISTENT_TTL_THRESHOLD: u32 = 51_840;
const PERSISTENT_TTL_EXTEND_TO: u32 = 1_555_200;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum TokenError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidAmount = 3,
    InsufficientBalance = 4,
    InsufficientAllowance = 5,
    AllowanceExpired = 6,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AllowanceValue {
    pub amount: i128,
    pub expiration_ledger: u32,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Minter,
    TotalSupply,
    Balance(Address),
    Allowance(Address, Address),
}

fn extend_instance_ttl(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
}

#[contract]
pub struct TrssTokenContract;

#[contractimpl]
impl TrssTokenContract {
    pub fn initialize(env: Env, admin: Address, minter_cdp: Address) -> Result<(), TokenError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(TokenError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Minter, &minter_cdp);
        env.storage().instance().set(&DataKey::TotalSupply, &0i128);
        extend_instance_ttl(&env);
        Ok(())
    }

    pub fn decimals(_env: Env) -> u32 {
        7
    }

    pub fn name(env: Env) -> String {
        String::from_str(&env, "TRSS Testnet Dollar Asset")
    }

    pub fn symbol(env: Env) -> String {
        String::from_str(&env, "TRSS")
    }

    pub fn total_supply(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&DataKey::TotalSupply)
            .unwrap_or(0)
    }

    pub fn balance(env: Env, id: Address) -> i128 {
        let key = DataKey::Balance(id);
        if env.storage().persistent().has(&key) {
            env.storage()
                .persistent()
                .extend_ttl(&key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND_TO);
        }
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
    ) -> Result<(), TokenError> {
        from.require_auth();
        if amount < 0 {
            return Err(TokenError::InvalidAmount);
        }
        if amount > 0 && expiration_ledger < env.ledger().sequence() {
            return Err(TokenError::AllowanceExpired);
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

    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) -> Result<(), TokenError> {
        from.require_auth();
        Self::move_balance(&env, &from, &to, amount)
    }

    pub fn transfer_from(
        env: Env,
        spender: Address,
        from: Address,
        to: Address,
        amount: i128,
    ) -> Result<(), TokenError> {
        spender.require_auth();
        if amount < 0 {
            return Err(TokenError::InvalidAmount);
        }
        let allowed = Self::allowance(env.clone(), from.clone(), spender.clone());
        if allowed < amount {
            return Err(TokenError::InsufficientAllowance);
        }
        let key = DataKey::Allowance(from.clone(), spender);
        if let Some(mut val) = env.storage().temporary().get::<DataKey, AllowanceValue>(&key) {
            val.amount -= amount;
            env.storage().temporary().set(&key, &val);
        }
        Self::move_balance(&env, &from, &to, amount)
    }

    /// Restricted exclusively to the authorized `trss_cdp` contract.
    pub fn mint(env: Env, to: Address, amount: i128) -> Result<(), TokenError> {
        let minter: Address = env
            .storage()
            .instance()
            .get(&DataKey::Minter)
            .ok_or(TokenError::NotInitialized)?;
        minter.require_auth();
        if amount <= 0 {
            return Err(TokenError::InvalidAmount);
        }

        let key = DataKey::Balance(to);
        let cur: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        env.storage().persistent().set(&key, &(cur + amount));
        env.storage()
            .persistent()
            .extend_ttl(&key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND_TO);

        let supply = Self::total_supply(env.clone()) + amount;
        env.storage().instance().set(&DataKey::TotalSupply, &supply);
        extend_instance_ttl(&env);
        Ok(())
    }

    pub fn burn(env: Env, from: Address, amount: i128) -> Result<(), TokenError> {
        from.require_auth();
        Self::burn_internal(&env, &from, amount)
    }

    pub fn burn_from(env: Env, spender: Address, from: Address, amount: i128) -> Result<(), TokenError> {
        spender.require_auth();
        if amount <= 0 {
            return Err(TokenError::InvalidAmount);
        }
        let allowed = Self::allowance(env.clone(), from.clone(), spender.clone());
        if allowed < amount {
            return Err(TokenError::InsufficientAllowance);
        }
        let key = DataKey::Allowance(from.clone(), spender);
        if let Some(mut val) = env.storage().temporary().get::<DataKey, AllowanceValue>(&key) {
            val.amount -= amount;
            env.storage().temporary().set(&key, &val);
        }
        Self::burn_internal(&env, &from, amount)
    }

    fn move_balance(env: &Env, from: &Address, to: &Address, amount: i128) -> Result<(), TokenError> {
        if amount < 0 {
            return Err(TokenError::InvalidAmount);
        }
        let from_key = DataKey::Balance(from.clone());
        let from_bal: i128 = env.storage().persistent().get(&from_key).unwrap_or(0);
        if from_bal < amount {
            return Err(TokenError::InsufficientBalance);
        }
        env.storage()
            .persistent()
            .set(&from_key, &(from_bal - amount));
        env.storage()
            .persistent()
            .extend_ttl(&from_key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND_TO);

        let to_key = DataKey::Balance(to.clone());
        let to_bal: i128 = env.storage().persistent().get(&to_key).unwrap_or(0);
        env.storage().persistent().set(&to_key, &(to_bal + amount));
        env.storage()
            .persistent()
            .extend_ttl(&to_key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND_TO);

        extend_instance_ttl(env);
        Ok(())
    }

    fn burn_internal(env: &Env, from: &Address, amount: i128) -> Result<(), TokenError> {
        if amount <= 0 {
            return Err(TokenError::InvalidAmount);
        }
        let key = DataKey::Balance(from.clone());
        let cur: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        if cur < amount {
            return Err(TokenError::InsufficientBalance);
        }
        env.storage().persistent().set(&key, &(cur - amount));
        env.storage()
            .persistent()
            .extend_ttl(&key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND_TO);

        let supply = Self::total_supply(env.clone()) - amount;
        env.storage().instance().set(&DataKey::TotalSupply, &supply);
        extend_instance_ttl(env);
        Ok(())
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    #[test]
    fn mints_transfers_and_burns_trss_accurately() {
        let env = Env::default();
        env.mock_all_auths();
        let id = env.register(TrssTokenContract, ());
        let client = TrssTokenContractClient::new(&env, &id);

        let admin = Address::generate(&env);
        let cdp = Address::generate(&env);
        let alice = Address::generate(&env);
        let bob = Address::generate(&env);

        client.initialize(&admin, &cdp);
        assert_eq!(client.decimals(), 7);
        assert_eq!(client.total_supply(), 0);

        client.mint(&alice, &1_000_0000000);
        assert_eq!(client.balance(&alice), 1_000_0000000);
        assert_eq!(client.total_supply(), 1_000_0000000);

        client.transfer(&alice, &bob, &250_0000000);
        assert_eq!(client.balance(&alice), 750_0000000);
        assert_eq!(client.balance(&bob), 250_0000000);

        client.burn(&bob, &100_0000000);
        assert_eq!(client.balance(&bob), 150_0000000);
        assert_eq!(client.total_supply(), 900_0000000);
    }
}
