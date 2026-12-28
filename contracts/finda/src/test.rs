extern crate std;
use super::*;
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    token::StellarAssetClient,
    vec, IntoVal,
};

const HOLD: u64 = MIN_HOLD;
const REWARD: i128 = 50_000_000;

struct World {
    env: Env,
    app: FindaClient<'static>,
    money: TokenClient<'static>,
    owner: Address,
    finder: Address,
    charity: Address,
    sticker: SigningKey,
    tag: BytesN<32>,
}

impl World {
    fn new() -> Self {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(1_000);
        let issuer = Address::generate(&env);
        let asset = env.register_stellar_asset_contract_v2(issuer).address();
        let owner = Address::generate(&env);
        let charity = Address::generate(&env);
        StellarAssetClient::new(&env, &asset).mint(&owner, &(REWARD * 10));
        let id = env.register(Finda, (asset.clone(), vec![&env, charity.clone()]));
        let sticker = SigningKey::from_bytes(&[7; 32]);
        let tag = BytesN::from_array(&env, sticker.verifying_key().as_bytes());
        World {
            app: FindaClient::new(&env, &id),
            money: TokenClient::new(&env, &asset),
            finder: Address::generate(&env),
            env, owner, charity, sticker, tag,
        }
    }

    fn sign(&self, message: &Bytes) -> BytesN<64> {
        let raw: std::vec::Vec<u8> = message.iter().collect();
        BytesN::from_array(&self.env, &self.sticker.sign(&raw).to_bytes())
    }

    fn registered() -> Self {
        let w = Self::new();
        let proof = w.sign(&w.app.register_message(&w.owner));
        w.app.register(&w.tag, &w.owner, &proof);
        w
    }

    fn lost() -> Self {
        let w = Self::registered();
        assert_eq!(w.app.lost(&w.tag, &REWARD, &HOLD, &0), 1);
        w
    }

    fn claim(&self, case: u32, finder: &Address) {
        let proof = self.sign(&self.app.found_message(&case, finder));
        self.app.found(&self.tag, &case, finder, &proof);
    }

    fn claimed() -> Self {
        let w = Self::lost();
        w.claim(1, &w.finder);
        w
    }

    fn wait(&self, seconds: u64) {
        let now = self.env.ledger().timestamp();
        self.env.ledger().set_timestamp(now + seconds);
    }
}

#[test]
fn a_returned_item_pays_the_finder() {
    let w = World::claimed();
    assert_eq!(w.money.balance(&w.app.address), REWARD);
    w.app.pay(&w.tag, &1, &w.finder);
    assert_eq!(w.money.balance(&w.finder), REWARD);
    assert_eq!(w.money.balance(&w.app.address), 0);
    assert_eq!(w.app.case(&w.tag, &1).status, Status::Paid(w.finder.clone()));
}

#[test]
fn an_owner_can_take_an_unclaimed_reward_back() {
    let w = World::lost();
    w.app.cancel(&w.tag, &1);
    assert_eq!(w.money.balance(&w.owner), REWARD * 10);
}

#[test]
fn an_owner_cannot_take_a_claimed_reward_back() {
    let w = World::claimed();
    assert_eq!(w.app.try_cancel(&w.tag, &1), Err(Ok(Error::NotOpen)));
    w.wait(MAX_HOLD);
    assert_eq!(w.app.try_cancel(&w.tag, &1), Err(Ok(Error::NotOpen)));
}

#[test]
fn an_owner_cannot_pay_someone_who_did_not_claim() {
    let w = World::claimed();
    let friend = Address::generate(&w.env);
    assert_eq!(w.app.try_pay(&w.tag, &1, &friend), Err(Ok(Error::WrongFinder)));
}

#[test]
fn an_owner_cannot_replace_the_finder() {
    let w = World::claimed();
    let friend = Address::generate(&w.env);
    let proof = w.sign(&w.app.found_message(&1, &friend));
    assert_eq!(w.app.try_found(&w.tag, &1, &friend, &proof), Err(Ok(Error::NotOpen)));
}

#[test]
fn an_owner_cannot_claim_their_own_reward() {
    let w = World::lost();
    let proof = w.sign(&w.app.found_message(&1, &w.owner));
    assert_eq!(w.app.try_found(&w.tag, &1, &w.owner, &proof), Err(Ok(Error::OwnerCannotClaim)));
}

#[test]
fn an_owner_cannot_name_a_charity_off_the_list() {
    let w = World::registered();
    assert_eq!(w.app.try_lost(&w.tag, &REWARD, &HOLD, &1), Err(Ok(Error::UnknownCharity)));
}

#[test]
fn an_unsettled_reward_goes_to_charity_only_after_the_deadline() {
    let w = World::claimed();
    w.wait(HOLD - 1);
    assert_eq!(w.app.try_donate(&w.tag, &1), Err(Ok(Error::TooEarly)));
    w.wait(1);
    w.app.donate(&w.tag, &1);
    assert_eq!(w.money.balance(&w.charity), REWARD);
}

#[test]
fn an_unclaimed_reward_is_never_donated() {
    let w = World::lost();
    w.wait(MAX_HOLD * 2);
    assert_eq!(w.app.try_donate(&w.tag, &1), Err(Ok(Error::NotClaimed)));
}

#[test]
fn a_reward_is_paid_once() {
    let w = World::claimed();
    w.app.pay(&w.tag, &1, &w.finder);
    w.wait(HOLD);
    assert_eq!(w.app.try_pay(&w.tag, &1, &w.finder), Err(Ok(Error::NotClaimed)));
    assert_eq!(w.app.try_donate(&w.tag, &1), Err(Ok(Error::NotClaimed)));
    assert_eq!(w.app.try_give_up(&w.tag, &1), Err(Ok(Error::NotClaimed)));
    assert_eq!(w.app.try_cancel(&w.tag, &1), Err(Ok(Error::NotOpen)));
}

#[test]
fn a_finder_can_give_up_a_claim() {
    let w = World::claimed();
    w.app.give_up(&w.tag, &1);
    assert_eq!(w.money.balance(&w.owner), REWARD * 10);
}

#[test]
#[should_panic]
fn a_claim_needs_the_sticker() {
    let w = World::lost();
    let fake = SigningKey::from_bytes(&[8; 32]);
    let raw: std::vec::Vec<u8> = w.app.found_message(&1, &w.finder).iter().collect();
    let proof = BytesN::from_array(&w.env, &fake.sign(&raw).to_bytes());
    w.app.found(&w.tag, &1, &w.finder, &proof);
}

#[test]
#[should_panic]
fn a_claim_cannot_be_copied_by_someone_else() {
    let w = World::lost();
    let proof = w.sign(&w.app.found_message(&1, &w.finder));
    w.app.found(&w.tag, &1, &Address::generate(&w.env), &proof);
}

#[test]
#[should_panic]
fn an_old_claim_does_not_work_on_a_new_case() {
    let w = World::lost();
    let proof = w.sign(&w.app.found_message(&1, &w.finder));
    w.app.cancel(&w.tag, &1);
    w.app.lost(&w.tag, &REWARD, &HOLD, &0);
    w.app.found(&w.tag, &2, &w.finder, &proof);
}

#[test]
fn a_false_claim_does_not_stop_the_real_finder() {
    let w = World::lost();
    let faker = Address::generate(&w.env);
    w.claim(1, &faker);
    assert_eq!(w.app.lost(&w.tag, &REWARD, &HOLD, &0), 2);
    w.claim(2, &w.finder);
    w.app.pay(&w.tag, &2, &w.finder);
    w.wait(HOLD);
    w.app.donate(&w.tag, &1);
    assert_eq!(w.money.balance(&w.finder), REWARD);
    assert_eq!(w.money.balance(&faker), 0);
    assert_eq!(w.money.balance(&w.app.address), 0);
}

#[test]
fn one_open_reward_at_a_time() {
    let w = World::lost();
    assert_eq!(w.app.try_lost(&w.tag, &REWARD, &HOLD, &0), Err(Ok(Error::StillWaitingForFinder)));
}

#[test]
fn limits_are_checked() {
    let w = World::registered();
    for reward in [0, -1] {
        assert_eq!(w.app.try_lost(&w.tag, &reward, &HOLD, &0), Err(Ok(Error::RewardTooSmall)));
    }
    for hold in [0, MIN_HOLD - 1, MAX_HOLD + 1, u64::MAX] {
        assert_eq!(w.app.try_lost(&w.tag, &REWARD, &hold, &0), Err(Ok(Error::BadHoldTime)));
    }
    assert_eq!(w.app.try_cancel(&w.tag, &1), Err(Ok(Error::CaseNotFound)));
}

#[test]
fn a_sticker_has_one_owner() {
    let w = World::registered();
    let thief = Address::generate(&w.env);
    let proof = w.sign(&w.app.register_message(&thief));
    assert_eq!(w.app.try_register(&w.tag, &thief, &proof), Err(Ok(Error::TagTaken)));
}

#[test]
#[should_panic]
fn registering_needs_the_sticker() {
    let w = World::new();
    let proof = w.sign(&w.app.register_message(&w.owner));
    w.app.register(&w.tag, &Address::generate(&w.env), &proof);
}

#[test]
fn only_the_owner_can_pay_or_cancel() {
    let w = World::claimed();
    // The finder signs instead of the owner.
    w.env.mock_auths(&[MockAuth {
        address: &w.finder,
        invoke: &MockAuthInvoke {
            contract: &w.app.address,
            fn_name: "pay",
            args: (w.tag.clone(), 1u32, w.finder.clone()).into_val(&w.env),
            sub_invokes: &[],
        },
    }]);
    assert!(w.app.try_pay(&w.tag, &1, &w.finder).is_err());
    assert!(w.app.try_cancel(&w.tag, &1).is_err());
    assert!(w.app.try_lost(&w.tag, &REWARD, &HOLD, &0).is_err());
    assert_eq!(w.money.balance(&w.finder), 0);
}

#[test]
fn only_the_finder_can_give_up() {
    let w = World::claimed();
    w.env.mock_auths(&[MockAuth {
        address: &w.owner,
        invoke: &MockAuthInvoke {
            contract: &w.app.address,
            fn_name: "give_up",
            args: (w.tag.clone(), 1u32).into_val(&w.env),
            sub_invokes: &[],
        },
    }]);
    assert!(w.app.try_give_up(&w.tag, &1).is_err());
}

#[test]
fn a_finder_needs_no_signature_of_their_own() {
    let w = World::lost();
    let proof = w.sign(&w.app.found_message(&1, &w.finder));
    w.env.mock_auths(&[]);
    w.app.found(&w.tag, &1, &w.finder, &proof);
    assert!(matches!(w.app.case(&w.tag, &1).status, Status::Claimed(_)));
}
