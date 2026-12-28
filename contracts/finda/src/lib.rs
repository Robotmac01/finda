#![no_std]
//! Finda holds a reward for whoever returns a lost item.
//!
//! The promise this contract keeps: once a finder has claimed a reward, the
//! owner cannot get it back alone. It goes to the finder, or to a charity from
//! a list fixed at deployment, unless the finder gives it up.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token::TokenClient,
    xdr::ToXdr, Address, Bytes, BytesN, Env, Vec,
};

/// Shortest and longest time an owner can take to pay before the charity can be paid.
pub const MIN_HOLD: u64 = 60;
pub const MAX_HOLD: u64 = 30 * 24 * 60 * 60;

const DAY_IN_LEDGERS: u32 = 17_280;
const KEEP_FOR: u32 = 90 * DAY_IN_LEDGERS;
const RENEW_BELOW: u32 = 60 * DAY_IN_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    TagTaken = 1,
    TagNotFound = 2,
    CaseNotFound = 3,
    RewardTooSmall = 4,
    BadHoldTime = 5,
    UnknownCharity = 6,
    StillWaitingForFinder = 7,
    NotOpen = 8,
    NotClaimed = 9,
    WrongFinder = 10,
    OwnerCannotClaim = 11,
    TooEarly = 12,
    NoCharities = 13,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Tag {
    pub owner: Address,
    /// How many times this item has been reported lost. The newest case has this number.
    pub cases: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Status {
    /// The reward is locked and nobody has claimed it.
    Open,
    /// A finder has claimed it. The owner can no longer take it back.
    Claimed(Claim),
    Paid(Address),
    Donated(Address),
    Returned,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Claim {
    pub finder: Address,
    /// From this moment anyone can send the reward to the charity.
    pub deadline: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Case {
    pub reward: i128,
    pub hold: u64,
    pub charity: Address,
    pub status: Status,
}

#[contracttype]
enum Key {
    Token,
    Charities,
    Tag(BytesN<32>),
    Case(BytesN<32>, u32),
}

#[contractevent]
pub struct Registered {
    #[topic]
    pub tag: BytesN<32>,
    pub owner: Address,
}

#[contractevent]
pub struct Lost {
    #[topic]
    pub tag: BytesN<32>,
    pub case: u32,
    pub reward: i128,
}

#[contractevent]
pub struct Found {
    #[topic]
    pub tag: BytesN<32>,
    pub case: u32,
    pub finder: Address,
    pub deadline: u64,
}

#[contractevent]
pub struct Settled {
    #[topic]
    pub tag: BytesN<32>,
    pub case: u32,
    pub to: Address,
    pub reward: i128,
}

#[contract]
pub struct Finda;

#[contractimpl]
impl Finda {
    /// The charities are fixed here. If owners could name one freely, they
    /// could name themselves and take a claimed reward back.
    pub fn __constructor(env: Env, token: Address, charities: Vec<Address>) -> Result<(), Error> {
        if charities.is_empty() {
            return Err(Error::NoCharities);
        }
        env.storage().instance().set(&Key::Token, &token);
        env.storage().instance().set(&Key::Charities, &charities);
        Ok(())
    }

    /// Links a sticker to its owner. `tag` is the public half of a key whose
    /// secret half is printed inside the sticker's QR code. `proof` is that
    /// key's signature, so nobody can register a sticker they have not seen.
    pub fn register(env: Env, tag: BytesN<32>, owner: Address, proof: BytesN<64>) -> Result<(), Error> {
        owner.require_auth();
        let key = Key::Tag(tag.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::TagTaken);
        }
        let message = Self::register_message(env.clone(), owner.clone());
        env.crypto().ed25519_verify(&tag, &message, &proof);
        save(&env, &key, &Tag { owner: owner.clone(), cases: 0 });
        Registered { tag, owner }.publish(&env);
        Ok(())
    }

    /// Locks a reward. Allowed again while an older case is claimed, so a false
    /// claim cannot stop a second finder. The older reward stays locked.
    pub fn lost(env: Env, tag: BytesN<32>, reward: i128, hold: u64, charity: u32) -> Result<u32, Error> {
        let mut record = Self::tag(env.clone(), tag.clone())?;
        record.owner.require_auth();
        if reward <= 0 {
            return Err(Error::RewardTooSmall);
        }
        if !(MIN_HOLD..=MAX_HOLD).contains(&hold) {
            return Err(Error::BadHoldTime);
        }
        let charity = Self::charities(env.clone()).get(charity).ok_or(Error::UnknownCharity)?;
        if record.cases > 0 {
            let last = Self::case(env.clone(), tag.clone(), record.cases)?;
            if last.status == Status::Open {
                return Err(Error::StillWaitingForFinder);
            }
        }
        record.cases += 1;
        save(&env, &Key::Tag(tag.clone()), &record);
        save(
            &env,
            &Key::Case(tag.clone(), record.cases),
            &Case { reward, hold, charity, status: Status::Open },
        );
        token(&env).transfer(&record.owner, env.current_contract_address(), &reward);
        Lost { tag, case: record.cases, reward }.publish(&env);
        Ok(record.cases)
    }

    /// Takes the reward back, only while nobody has claimed it.
    pub fn cancel(env: Env, tag: BytesN<32>, case: u32) -> Result<(), Error> {
        let owner = Self::tag(env.clone(), tag.clone())?.owner;
        owner.require_auth();
        let record = Self::case(env.clone(), tag.clone(), case)?;
        if record.status != Status::Open {
            return Err(Error::NotOpen);
        }
        close(&env, tag, case, record, Status::Returned, owner);
        Ok(())
    }

    /// Reserves the reward for one finder. The finder signs nothing with an
    /// account, so they need no money for fees. `proof` is made with the key in
    /// the sticker and names the finder, so it cannot be copied by someone else.
    pub fn found(env: Env, tag: BytesN<32>, case: u32, finder: Address, proof: BytesN<64>) -> Result<u64, Error> {
        let owner = Self::tag(env.clone(), tag.clone())?.owner;
        let mut record = Self::case(env.clone(), tag.clone(), case)?;
        if record.status != Status::Open {
            return Err(Error::NotOpen);
        }
        if finder == owner || finder == env.current_contract_address() {
            return Err(Error::OwnerCannotClaim);
        }
        let message = Self::found_message(env.clone(), case, finder.clone());
        env.crypto().ed25519_verify(&tag, &message, &proof);
        let deadline = env.ledger().timestamp() + record.hold;
        record.status = Status::Claimed(Claim { finder: finder.clone(), deadline });
        save(&env, &Key::Case(tag.clone(), case), &record);
        Found { tag, case, finder, deadline }.publish(&env);
        Ok(deadline)
    }

    /// Pays the finder. The owner names the finder they are standing next to,
    /// and the contract refuses if that is not who claimed.
    pub fn pay(env: Env, tag: BytesN<32>, case: u32, finder: Address) -> Result<(), Error> {
        Self::tag(env.clone(), tag.clone())?.owner.require_auth();
        let record = Self::case(env.clone(), tag.clone(), case)?;
        if claim_of(&record)?.finder != finder {
            return Err(Error::WrongFinder);
        }
        close(&env, tag, case, record, Status::Paid(finder.clone()), finder);
        Ok(())
    }

    /// Lets a finder give up a claim. The reward returns to the owner.
    pub fn give_up(env: Env, tag: BytesN<32>, case: u32) -> Result<(), Error> {
        let owner = Self::tag(env.clone(), tag.clone())?.owner;
        let record = Self::case(env.clone(), tag.clone(), case)?;
        claim_of(&record)?.finder.require_auth();
        close(&env, tag, case, record, Status::Returned, owner);
        Ok(())
    }

    /// Sends an unsettled reward to the charity once the time is up. Anyone can call it.
    pub fn donate(env: Env, tag: BytesN<32>, case: u32) -> Result<(), Error> {
        let record = Self::case(env.clone(), tag.clone(), case)?;
        if env.ledger().timestamp() < claim_of(&record)?.deadline {
            return Err(Error::TooEarly);
        }
        let charity = record.charity.clone();
        close(&env, tag, case, record, Status::Donated(charity.clone()), charity);
        Ok(())
    }

    pub fn tag(env: Env, tag: BytesN<32>) -> Result<Tag, Error> {
        env.storage().persistent().get(&Key::Tag(tag)).ok_or(Error::TagNotFound)
    }

    pub fn case(env: Env, tag: BytesN<32>, case: u32) -> Result<Case, Error> {
        env.storage().persistent().get(&Key::Case(tag, case)).ok_or(Error::CaseNotFound)
    }

    pub fn charities(env: Env) -> Vec<Address> {
        env.storage().instance().get(&Key::Charities).unwrap()
    }

    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&Key::Token).unwrap()
    }

    /// What the sticker key must sign to register it to `owner`.
    pub fn register_message(env: Env, owner: Address) -> Bytes {
        let mut out = Bytes::from_slice(&env, b"finda:register");
        out.append(&env.current_contract_address().to_xdr(&env));
        out.append(&owner.to_xdr(&env));
        out
    }

    /// What the sticker key must sign to claim `case` for `finder`.
    pub fn found_message(env: Env, case: u32, finder: Address) -> Bytes {
        let mut out = Bytes::from_slice(&env, b"finda:found");
        out.append(&env.current_contract_address().to_xdr(&env));
        out.append(&Bytes::from_array(&env, &case.to_be_bytes()));
        out.append(&finder.to_xdr(&env));
        out
    }
}

fn token(env: &Env) -> TokenClient<'_> {
    TokenClient::new(env, &Finda::token(env.clone()))
}

fn claim_of(case: &Case) -> Result<Claim, Error> {
    match &case.status {
        Status::Claimed(claim) => Ok(claim.clone()),
        _ => Err(Error::NotClaimed),
    }
}

/// Records the result before moving the money, so a case can only be closed once.
fn close(env: &Env, tag: BytesN<32>, case: u32, mut record: Case, status: Status, to: Address) {
    record.status = status;
    save(env, &Key::Case(tag.clone(), case), &record);
    token(env).transfer(&env.current_contract_address(), &to, &record.reward);
    Settled { tag, case, to, reward: record.reward }.publish(env);
}

fn save<V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key, value: &V) {
    env.storage().persistent().set(key, value);
    env.storage().persistent().extend_ttl(key, RENEW_BELOW, KEEP_FOR);
    env.storage().instance().extend_ttl(RENEW_BELOW, KEEP_FOR);
}

#[cfg(test)]
mod test;
