#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, Address,
    BytesN, ContractExecutable, Env, String, Vec,
};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultCreatedEvent {
    pub strategy_id: u64,
    pub owner: Address,
    pub vault: Address,
    pub risk_class: u32,
}

const INSTANCE_TTL_THRESHOLD: u32 = 17_280;
const INSTANCE_TTL_EXTEND_TO: u32 = 518_400;
const PERSISTENT_TTL_THRESHOLD: u32 = 51_840;
const PERSISTENT_TTL_EXTEND_TO: u32 = 1_555_200;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum FactoryError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    ProtocolPaused = 3,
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
pub struct VaultRecord {
    pub strategy_id: u64,
    pub owner: Address,
    pub vault: Address,
    pub risk_class: u32,
}

#[contractclient(name = "TrussCoreClient")]
pub trait TrussCoreInterface {
    fn is_global_paused(env: Env) -> bool;
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Core,
    Cdp,
    VaultWasmHash,
    StrategyCount,
    ValidVault(Address),
    OwnerVaults(Address),
}

fn extend_instance_ttl(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND_TO);
}

#[contract]
pub struct TrussFactoryContract;

#[contractimpl]
impl TrussFactoryContract {
    pub fn initialize(
        env: Env,
        admin: Address,
        core: Address,
        cdp: Address,
        vault_wasm_hash: BytesN<32>,
    ) -> Result<(), FactoryError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(FactoryError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Core, &core);
        env.storage().instance().set(&DataKey::Cdp, &cdp);
        env.storage()
            .instance()
            .set(&DataKey::VaultWasmHash, &vault_wasm_hash);
        env.storage().instance().set(&DataKey::StrategyCount, &0u64);
        extend_instance_ttl(&env);
        Ok(())
    }

    pub fn set_cdp(env: Env, cdp: Address) -> Result<(), FactoryError> {
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(FactoryError::NotInitialized)?;
        admin.require_auth();
        env.storage().instance().set(&DataKey::Cdp, &cdp);
        extend_instance_ttl(&env);
        Ok(())
    }

    pub fn set_vault_wasm_hash(env: Env, vault_wasm_hash: BytesN<32>) -> Result<(), FactoryError> {
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(FactoryError::NotInitialized)?;
        admin.require_auth();
        env.storage()
            .instance()
            .set(&DataKey::VaultWasmHash, &vault_wasm_hash);
        extend_instance_ttl(&env);
        Ok(())
    }

    /// Atomically deploys and initializes an isolated personal `truss_strategy_vault`
    /// instance using its `__constructor` and records authoritative factory provenance.
    pub fn create_strategy_vault(
        env: Env,
        owner: Address,
        salt: BytesN<32>,
        name: String,
        symbol: String,
        base_asset: Address,
        allocations: Vec<AllocationTarget>,
        risk_class: u32,
    ) -> Result<VaultRecord, FactoryError> {
        owner.require_auth();
        let core: Address = env
            .storage()
            .instance()
            .get(&DataKey::Core)
            .ok_or(FactoryError::NotInitialized)?;
        if TrussCoreClient::new(&env, &core).is_global_paused() {
            return Err(FactoryError::ProtocolPaused);
        }

        let cdp: Address = env
            .storage()
            .instance()
            .get(&DataKey::Cdp)
            .ok_or(FactoryError::NotInitialized)?;
        let wasm_hash: BytesN<32> = env
            .storage()
            .instance()
            .get(&DataKey::VaultWasmHash)
            .ok_or(FactoryError::NotInitialized)?;

        let count: u64 = env
            .storage()
            .instance()
            .get(&DataKey::StrategyCount)
            .unwrap_or(0);
        let strategy_id = count + 1;

        let vault = env.deployer().with_current_contract(salt).deploy_contract(
            ContractExecutable::Wasm(wasm_hash),
            (
                owner.clone(),
                core,
                cdp,
                name,
                symbol,
                base_asset,
                allocations,
            ),
        );

        let record = VaultRecord {
            strategy_id,
            owner: owner.clone(),
            vault: vault.clone(),
            risk_class,
        };

        let valid_key = DataKey::ValidVault(vault.clone());
        env.storage().persistent().set(&valid_key, &record);
        env.storage().persistent().extend_ttl(
            &valid_key,
            PERSISTENT_TTL_THRESHOLD,
            PERSISTENT_TTL_EXTEND_TO,
        );

        let owner_key = DataKey::OwnerVaults(owner.clone());
        let mut vaults: Vec<Address> = env
            .storage()
            .persistent()
            .get(&owner_key)
            .unwrap_or(Vec::new(&env));
        vaults.push_back(vault.clone());
        env.storage().persistent().set(&owner_key, &vaults);
        env.storage().persistent().extend_ttl(
            &owner_key,
            PERSISTENT_TTL_THRESHOLD,
            PERSISTENT_TTL_EXTEND_TO,
        );

        env.storage()
            .instance()
            .set(&DataKey::StrategyCount, &strategy_id);
        extend_instance_ttl(&env);

        VaultCreatedEvent {
            strategy_id,
            owner,
            vault,
            risk_class,
        }
        .publish(&env);

        Ok(record)
    }

    /// Authoritative provenance check called by `trss_cdp` before accepting collateral shares.
    pub fn is_valid_vault(env: Env, vault: Address) -> bool {
        let key = DataKey::ValidVault(vault);
        if env.storage().persistent().has(&key) {
            env.storage().persistent().extend_ttl(
                &key,
                PERSISTENT_TTL_THRESHOLD,
                PERSISTENT_TTL_EXTEND_TO,
            );
            true
        } else {
            false
        }
    }

    pub fn get_vault_record(env: Env, vault: Address) -> Option<VaultRecord> {
        let key = DataKey::ValidVault(vault);
        if env.storage().persistent().has(&key) {
            env.storage().persistent().extend_ttl(
                &key,
                PERSISTENT_TTL_THRESHOLD,
                PERSISTENT_TTL_EXTEND_TO,
            );
        }
        env.storage().persistent().get(&key)
    }

    pub fn get_owner_vaults(env: Env, owner: Address) -> Vec<Address> {
        let key = DataKey::OwnerVaults(owner);
        env.storage()
            .persistent()
            .get(&key)
            .unwrap_or(Vec::new(&env))
    }

    pub fn strategy_count(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::StrategyCount)
            .unwrap_or(0)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    #[test]
    fn rejects_unknown_vault_provenance() {
        let env = Env::default();
        env.mock_all_auths();
        let id = env.register(TrussFactoryContract, ());
        let client = TrussFactoryContractClient::new(&env, &id);

        let admin = Address::generate(&env);
        let core = Address::generate(&env);
        let cdp = Address::generate(&env);
        let fake_vault = Address::generate(&env);
        let wasm_hash = BytesN::from_array(&env, &[7u8; 32]);

        client.initialize(&admin, &core, &cdp, &wasm_hash);
        assert!(!client.is_valid_vault(&fake_vault));
        assert_eq!(client.strategy_count(), 0);
    }
}
