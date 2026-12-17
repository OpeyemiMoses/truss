#![no_std]

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, Address, Env, Vec};

pub const TOTAL_BPS: u32 = 10_000;
const INSTANCE_TTL_THRESHOLD: u32 = 17_280;
const INSTANCE_TTL_EXTEND_TO: u32 = 518_400;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum VaultError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidAllocations = 3,
    CollateralLocked = 4,
    InsufficientUnlockedShares = 5,
    UnauthorizedCdp = 6,
    InvalidAmount = 7,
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
#[derive(Clone)]
enum DataKey {
    Owner,
    Core,
    Cdp,
    BaseAsset,
    Allocations,
    TotalShares,
    LockedShares,
    Balance(Address),
}

fn extend_instance_ttl(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
}

fn validate_allocations(allocations: &Vec<AllocationTarget>) -> Result<(), VaultError> {
    if allocations.is_empty() || allocations.len() > 8 {
        return Err(VaultError::InvalidAllocations);
    }
    let mut total: u32 = 0;
    for a in allocations.iter() {
        if a.target_bps == 0 {
            return Err(VaultError::InvalidAllocations);
        }
        total = total
            .checked_add(a.target_bps)
            .ok_or(VaultError::InvalidAllocations)?;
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
    pub fn initialize(
        env: Env,
        owner: Address,
        core: Address,
        cdp: Address,
        base_asset: Address,
        allocations: Vec<AllocationTarget>,
    ) -> Result<(), VaultError> {
        if env.storage().instance().has(&DataKey::Owner) {
            return Err(VaultError::AlreadyInitialized);
        }
        owner.require_auth();
        validate_allocations(&allocations)?;

        env.storage().instance().set(&DataKey::Owner, &owner);
        env.storage().instance().set(&DataKey::Core, &core);
        env.storage().instance().set(&DataKey::Cdp, &cdp);
        env.storage().instance().set(&DataKey::BaseAsset, &base_asset);
        env.storage().instance().set(&DataKey::Allocations, &allocations);
        env.storage().instance().set(&DataKey::TotalShares, &0i128);
        env.storage().instance().set(&DataKey::LockedShares, &0i128);
        extend_instance_ttl(&env);
        Ok(())
    }

    /// Updating allocations is blocked while any shares are locked as TRSS collateral.
    pub fn set_allocations(
        env: Env,
        allocations: Vec<AllocationTarget>,
    ) -> Result<(), VaultError> {
        let owner: Address = env
            .storage()
            .instance()
            .get(&DataKey::Owner)
            .ok_or(VaultError::NotInitialized)?;
        owner.require_auth();

        let locked: i128 = env
            .storage()
            .instance()
            .get(&DataKey::LockedShares)
            .unwrap_or(0);
        if locked > 0 {
            return Err(VaultError::CollateralLocked);
        }

        validate_allocations(&allocations)?;
        env.storage().instance().set(&DataKey::Allocations, &allocations);
        extend_instance_ttl(&env);
        Ok(())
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
        env.storage().instance().set(&DataKey::LockedShares, &new_locked);
        extend_instance_ttl(&env);
        Ok(())
    }

    pub fn owner(env: Env) -> Result<Address, VaultError> {
        env.storage()
            .instance()
            .get(&DataKey::Owner)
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
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::Address as _, vec};

    #[test]
    fn enforces_10000_bps_and_post_lock_mutation_guard() {
        let env = Env::default();
        env.mock_all_auths();
        let id = env.register(TrussStrategyVaultContract, ());
        let client = TrussStrategyVaultContractClient::new(&env, &id);

        let owner = Address::generate(&env);
        let core = Address::generate(&env);
        let cdp = Address::generate(&env);
        let usdc = Address::generate(&env);
        let xlm = Address::generate(&env);
        let adapter = Address::generate(&env);
        let venue = Address::generate(&env);

        let bad_allocs = vec![
            &env,
            AllocationTarget {
                adapter: adapter.clone(),
                venue: venue.clone(),
                asset: usdc.clone(),
                target_bps: 7000,
            },
        ];
        assert!(client
            .try_initialize(&owner, &core, &cdp, &usdc, &bad_allocs)
            .is_err());

        let good_allocs = vec![
            &env,
            AllocationTarget {
                adapter: adapter.clone(),
                venue: venue.clone(),
                asset: usdc.clone(),
                target_bps: 6000,
            },
            AllocationTarget {
                adapter: adapter.clone(),
                venue: venue.clone(),
                asset: xlm.clone(),
                target_bps: 4000,
            },
        ];
        client.initialize(&owner, &core, &cdp, &usdc, &good_allocs);

        // Lock collateral via CDP
        client.set_locked_shares(&500_0000000);
        assert_eq!(client.locked_shares(), 500_0000000);

        // Owner cannot mutate allocations while collateral is locked
        let new_allocs = vec![
            &env,
            AllocationTarget {
                adapter,
                venue,
                asset: xlm,
                target_bps: 10_000,
            },
        ];
        assert!(client.try_set_allocations(&new_allocs).is_err());

        // After CDP releases collateral, owner can update allocations
        client.set_locked_shares(&0);
        client.set_allocations(&new_allocs);
        assert_eq!(client.allocations().len(), 1);
    }
}
