
# STX Staking Vault 🏦🔒

A simple yet powerful STX staking vault on the Stacks blockchain. Users can stake STX for customizable lock periods to earn yield rewards with bonus multipliers for longer commitments. Rewards are funded by the contract owner from a dedicated reward pool.

**Live on Stacks Testnet**  
Contract Address: `ST29VJHHXFPRQMW6W1VDE9NVR4AZ04V44H15082SQ.stxsta`  
(Replace with your actual deployed address)

Explorer Link: https://explorer.hiro.so/txid/0x[YOUR_DEPLOY_TX_ID]?chain=testnet  
(Replace with your deployment transaction ID)

## Features

- **Flexible Locking** – Choose lock periods from ~1 day (144 blocks) to ~1 year (52,560 blocks)
- **Tiered Bonus Rewards**:
  - 1 month+: 10% bonus
  - 3 months+: 25% bonus
  - 6 months+: 50% bonus
- **Base APY**: 10% (configurable via `BASE-APY`)
- **Stake, Unstake & Claim**:
  - Stake with chosen lock period
  - Unstake principal + all rewards after lock ends
  - Claim accrued rewards anytime without unstaking
- **Reward Pool** – Owner can fund additional STX rewards
- **Rich Read-Only Views**:
  - Pending rewards
  - Lock time remaining
  - Estimated rewards calculator
  - User & global statistics
- **Owner Controls**:
  - Fund reward pool
  - Emergency withdraw (only if no active stakes)

## Quick Start (Interact with the Deployed Contract)

Use the Hiro Explorer Sandbox for instant testing:

1. Go to: https://explorer.hiro.so/sandbox/contract-call?chain=testnet
2. Connect your wallet (Testnet mode)
3. Contract address: `YOUR-ADDRESS.stx-staking-vault`

### Stake STX
- Function: `stake`
- Arguments:
  - `amount` (uint) – e.g., `100000000` (100 STX = 100 × 10^6 microSTX)
  - `lock-period` (uint) – blocks to lock (e.g., `14400` ≈ 1 month)
- Attach STX equal to amount

### Claim Rewards (without unstaking)
- Function: `claim-rewards`
- No arguments

### Unstake (principal + rewards)
- Function: `unstake`
- No arguments (only after lock period ends)

### View Info
- `get-stake-info` (your address)
- `get-pending-rewards` (your address)
- `get-lock-remaining` (your address)
- `estimate-rewards` (amount + lock-period) – preview before staking

## Contract Code

```clarity
;; Full contract code here (paste the provided code)
;; (Omitted in this README for brevity – see contracts/stx-staking-vault.clar)
```

Full source available in `contracts/stx-staking-vault.clar`.

## Local Development

### Prerequisites
- Install [Clarinet](https://docs.stacks.co/clarinet/install)

### Setup
```bash
clarinet new stx-staking-vault
cd stx-staking-vault
# Replace contracts/stx-staking-vault.clar with the provided code
```

### Test
```bash
clarinet test
```
(Add tests in `tests/stx-staking-vault_test.ts` for stake/unstake/claim flows)

### Deploy to Testnet
- Via Sandbox: https://explorer.hiro.so/sandbox/deploy?chain=testnet
- Or CLI:
```bash
clarinet deployment generate --testnet
clarinet deployment apply --testnet
```

## Notes & Improvements Ideas
- Rewards are calculated on-chain based on time staked and lock bonus
- Owner must pre-fund reward pool for actual yield distribution
- Future upgrades could include:
  - Auto-compounding
  - Multiple reward tokens (SIP-010)
  - Dynamic APY
  - Events with `print`
  - Governance for parameters

## Disclaimer
This is an educational/example staking vault deployed on **testnet**. Reward mechanics depend on owner funding the pool. Use at your own risk. For production, consider security audits and additional safeguards (e.g., timelock on owner functions).

## License
MIT License – fork and build freely!

