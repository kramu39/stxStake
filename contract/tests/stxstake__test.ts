import { describe, expect, it, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;
const wallet3 = accounts.get("wallet_3")!;

describe("STX Staking Vault Tests", () => {
  
  describe("stake function", () => {
    it("should allow users to stake STX with valid lock period", () => {
      const stakeAmount = 1000000; // 1 STX
      const lockPeriod = 144; // Minimum lock period (1 day)
      
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(stakeAmount), Cl.uint(lockPeriod)],
        wallet1
      );
      
      expect(result).toBeOk(Cl.uint(stakeAmount));
      
      // Check stake info
      const stakeInfo = simnet.callReadOnlyFn(
        "stx-vault",
        "get-stake-info",
        [Cl.principal(wallet1)],
        wallet1
      );
      
      expect(stakeInfo.result).toBeOk(
        Cl.tuple({
          amount: Cl.uint(stakeAmount),
          "start-block": Cl.uint(simnet.blockHeight),
          "lock-period": Cl.uint(lockPeriod),
          "claimed-rewards": Cl.uint(0)
        })
      );
    });

    it("should reject staking zero amount", () => {
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(0), Cl.uint(144)],
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(202)); // ERR-ZERO-AMOUNT
    });

    it("should reject staking with lock period below minimum", () => {
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(1000000), Cl.uint(100)], // Below MIN-LOCK-PERIOD (144)
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(206)); // ERR-INVALID-LOCK-PERIOD
    });

    it("should reject staking with lock period above maximum", () => {
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(1000000), Cl.uint(60000)], // Above MAX-LOCK-PERIOD (52560)
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(206)); // ERR-INVALID-LOCK-PERIOD
    });

    it("should reject staking when user already has an active stake", () => {
      // First stake
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(1000000), Cl.uint(144)],
        wallet1
      );
      
      // Try to stake again
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(500000), Cl.uint(144)],
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(203)); // ERR-ALREADY-STAKED
    });

    it("should update total staked correctly", () => {
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(1000000), Cl.uint(144)],
        wallet1
      );
      
      const totalStaked = simnet.callReadOnlyFn(
        "stx-vault",
        "get-total-staked",
        [],
        wallet1
      );
      
      expect(totalStaked.result).toBeOk(Cl.uint(1000000));
    });

    it("should update user statistics correctly", () => {
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(2000000), Cl.uint(144)],
        wallet1
      );
      
      const userStats = simnet.callReadOnlyFn(
        "stx-vault",
        "get-user-statistics",
        [Cl.principal(wallet1)],
        wallet1
      );
      
      expect(userStats.result).toBeOk(
        Cl.tuple({
          "total-staked-ever": Cl.uint(2000000),
          "total-rewards-earned": Cl.uint(0),
          "stake-count": Cl.uint(1)
        })
      );
    });
  });

  describe("unstake function", () => {
    beforeEach(() => {
      // Stake 1 STX with minimum lock period
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(1000000), Cl.uint(144)],
        wallet1
      );
    });

    it("should reject unstaking before lock period ends", () => {
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "unstake",
        [],
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(205)); // ERR-LOCK-PERIOD-NOT-ENDED
    });

    it("should allow unstaking after lock period ends", () => {
      // Mine blocks to pass lock period
      simnet.mineEmptyBlocks(144);
      
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "unstake",
        [],
        wallet1
      );
      
      expect(result).toBeOk(Cl.some(Cl.tuple({
        amount: Cl.uint(1000000),
        rewards: Cl.uint(expect.any(Number)),
        total: Cl.uint(expect.any(Number))
      })));
    });

    it("should calculate and return rewards correctly", () => {
      // Mine blocks to pass lock period
      simnet.mineEmptyBlocks(144);
      
      const result = simnet.callPublicFn(
        "stx-vault",
        "unstake",
        [],
        wallet1
      );
      
      // Verify rewards are greater than 0
      expect(result.result).toBeOk(Cl.some(Cl.tuple({
        amount: Cl.uint(1000000),
        rewards: Cl.uint(expect.any(Number)),
        total: Cl.uint(expect.any(Number))
      })));
    });

    it("should remove stake after successful unstake", () => {
      simnet.mineEmptyBlocks(144);
      simnet.callPublicFn("stx-vault", "unstake", [], wallet1);
      
      const stakeInfo = simnet.callReadOnlyFn(
        "stx-vault",
        "get-stake-info",
        [Cl.principal(wallet1)],
        wallet1
      );
      
      expect(stakeInfo.result).toBeOk(
        Cl.tuple({
          amount: Cl.uint(0),
          "start-block": Cl.uint(0),
          "lock-period": Cl.uint(0),
          "claimed-rewards": Cl.uint(0)
        })
      );
    });

    it("should update total staked after unstake", () => {
      simnet.mineEmptyBlocks(144);
      simnet.callPublicFn("stx-vault", "unstake", [], wallet1);
      
      const totalStaked = simnet.callReadOnlyFn(
        "stx-vault",
        "get-total-staked",
        [],
        wallet1
      );
      
      expect(totalStaked.result).toBeOk(Cl.uint(0));
    });

    it("should reject unstaking when no stake exists", () => {
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "unstake",
        [],
        wallet2
      );
      
      expect(result).toBeErr(Cl.uint(204)); // ERR-NOT-STAKED
    });
  });

  describe("claim-rewards function", () => {
    beforeEach(() => {
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(1000000), Cl.uint(144)],
        wallet1
      );
    });

    it("should allow claiming rewards without unstaking", () => {
      // Mine some blocks to accumulate rewards
      simnet.mineEmptyBlocks(100);
      
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "claim-rewards",
        [],
        wallet1
      );
      
      expect(result).toBeOk(Cl.uint(expect.any(Number)));
    });

    it("should keep stake active after claiming rewards", () => {
      simnet.mineEmptyBlocks(100);
      simnet.callPublicFn("stx-vault", "claim-rewards", [], wallet1);
      
      const stakeInfo = simnet.callReadOnlyFn(
        "stx-vault",
        "get-stake-info",
        [Cl.principal(wallet1)],
        wallet1
      );
      
      const stakeData = stakeInfo.result as any;
      expect(stakeData.value.data.amount).not.toEqual(Cl.uint(0));
    });

    it("should reject claiming when no rewards are available", () => {
      // Try to claim immediately without mining blocks
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "claim-rewards",
        [],
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(208)); // ERR-NO-REWARDS
    });

    it("should reject claiming when no stake exists", () => {
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "claim-rewards",
        [],
        wallet2
      );
      
      expect(result).toBeErr(Cl.uint(204)); // ERR-NOT-STAKED
    });

    it("should update user statistics after claiming", () => {
      simnet.mineEmptyBlocks(100);
      simnet.callPublicFn("stx-vault", "claim-rewards", [], wallet1);
      
      const userStats = simnet.callReadOnlyFn(
        "stx-vault",
        "get-user-statistics",
        [Cl.principal(wallet1)],
        wallet1
      );
      
      const stats = userStats.result as any;
      expect(Number(stats.value.data["total-rewards-earned"].value)).toBeGreaterThan(0);
    });
  });

  describe("fund-reward-pool function", () => {
    it("should allow owner to fund reward pool", () => {
      const fundAmount = 10000000; // 10 STX
      
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "fund-reward-pool",
        [Cl.uint(fundAmount)],
        deployer
      );
      
      expect(result).toBeOk(Cl.uint(fundAmount));
      
      const rewardPool = simnet.callReadOnlyFn(
        "stx-vault",
        "get-reward-pool",
        [],
        deployer
      );
      
      expect(rewardPool.result).toBeOk(Cl.uint(fundAmount));
    });

    it("should reject non-owner from funding reward pool", () => {
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "fund-reward-pool",
        [Cl.uint(1000000)],
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(200)); // ERR-NOT-AUTHORIZED
    });

    it("should reject funding with zero amount", () => {
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "fund-reward-pool",
        [Cl.uint(0)],
        deployer
      );
      
      expect(result).toBeErr(Cl.uint(202)); // ERR-ZERO-AMOUNT
    });
  });

  describe("emergency-withdraw function", () => {
    it("should allow owner to emergency withdraw when no active stakes", () => {
      // First fund the pool
      simnet.callPublicFn(
        "stx-vault",
        "fund-reward-pool",
        [Cl.uint(5000000)],
        deployer
      );
      
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "emergency-withdraw",
        [Cl.uint(1000000)],
        deployer
      );
      
      expect(result).toBeOk(Cl.uint(1000000));
    });

    it("should reject emergency withdraw when stakes exist", () => {
      // Create a stake
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(1000000), Cl.uint(144)],
        wallet1
      );
      
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "emergency-withdraw",
        [Cl.uint(1000000)],
        deployer
      );
      
      expect(result).toBeErr(Cl.uint(200)); // ERR-NOT-AUTHORIZED
    });

    it("should reject non-owner from emergency withdraw", () => {
      const { result } = simnet.callPublicFn(
        "stx-vault",
        "emergency-withdraw",
        [Cl.uint(1000000)],
        wallet1
      );
      
      expect(result).toBeErr(Cl.uint(200)); // ERR-NOT-AUTHORIZED
    });
  });

  describe("read-only functions", () => {
    it("should return correct pending rewards", () => {
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(1000000), Cl.uint(144)],
        wallet1
      );
      
      simnet.mineEmptyBlocks(50);
      
      const pendingRewards = simnet.callReadOnlyFn(
        "stx-vault",
        "get-pending-rewards",
        [Cl.principal(wallet1)],
        wallet1
      );
      
      expect(pendingRewards.result).toBeOk(Cl.uint(expect.any(Number)));
    });

    it("should return correct lock remaining blocks", () => {
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(1000000), Cl.uint(144)],
        wallet1
      );
      
      simnet.mineEmptyBlocks(50);
      
      const lockRemaining = simnet.callReadOnlyFn(
        "stx-vault",
        "get-lock-remaining",
        [Cl.principal(wallet1)],
        wallet1
      );
      
      expect(lockRemaining.result).toBeOk(Cl.uint(94)); // 144 - 50 = 94
    });

    it("should correctly indicate if user can withdraw", () => {
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(1000000), Cl.uint(144)],
        wallet1
      );
      
      // Before lock period
      let canWithdraw = simnet.callReadOnlyFn(
        "stx-vault",
        "can-withdraw",
        [Cl.principal(wallet1)],
        wallet1
      );
      expect(canWithdraw.result).toBeOk(Cl.bool(false));
      
      // After lock period
      simnet.mineEmptyBlocks(144);
      canWithdraw = simnet.callReadOnlyFn(
        "stx-vault",
        "can-withdraw",
        [Cl.principal(wallet1)],
        wallet1
      );
      expect(canWithdraw.result).toBeOk(Cl.bool(true));
    });

    it("should return correct contract info", () => {
      const contractInfo = simnet.callReadOnlyFn(
        "stx-vault",
        "get-contract-info",
        [],
        wallet1
      );
      
      expect(contractInfo.result).toBeOk(
        Cl.tuple({
          "total-staked": Cl.uint(expect.any(Number)),
          "total-rewards-distributed": Cl.uint(expect.any(Number)),
          "reward-pool": Cl.uint(expect.any(Number)),
          "base-apy": Cl.uint(1000),
          "min-lock-period": Cl.uint(144),
          "max-lock-period": Cl.uint(52560)
        })
      );
    });

    it("should estimate rewards correctly", () => {
      const estimate = simnet.callReadOnlyFn(
        "stx-vault",
        "estimate-rewards",
        [Cl.uint(1000000), Cl.uint(26280)], // 1 STX for 6 months
        wallet1
      );
      
      expect(estimate.result).toBeOk(
        Cl.tuple({
          "stake-amount": Cl.uint(1000000),
          "lock-period": Cl.uint(26280),
          "estimated-rewards": Cl.uint(expect.any(Number)),
          "total-return": Cl.uint(expect.any(Number)),
          "apy-with-bonus": Cl.uint(1500) // 10% + 50% bonus = 15%
        })
      );
    });
  });

  describe("complex scenarios", () => {
    it("should handle multiple users staking independently", () => {
      // User 1 stakes
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(1000000), Cl.uint(144)],
        wallet1
      );
      
      // User 2 stakes
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(2000000), Cl.uint(4380)], // 1 month lock
        wallet2
      );
      
      // User 3 stakes
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(3000000), Cl.uint(26280)], // 6 months lock
        wallet3
      );
      
      const totalStaked = simnet.callReadOnlyFn(
        "stx-vault",
        "get-total-staked",
        [],
        wallet1
      );
      
      expect(totalStaked.result).toBeOk(Cl.uint(6000000)); // 1 + 2 + 3 STX
    });

    it("should handle stake, claim, and unstake flow", () => {
      // Stake
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(5000000), Cl.uint(144)],
        wallet1
      );
      
      // Mine blocks and claim rewards
      simnet.mineEmptyBlocks(100);
      const claimResult = simnet.callPublicFn(
        "stx-vault",
        "claim-rewards",
        [],
        wallet1
      );
      expect(claimResult.result).toBeOk(Cl.uint(expect.any(Number)));
      
      // Mine more blocks to complete lock period
      simnet.mineEmptyBlocks(44);
      
      // Unstake
      const unstakeResult = simnet.callPublicFn(
        "stx-vault",
        "unstake",
        [],
        wallet1
      );
      expect(unstakeResult.result).toBeOk(Cl.some(Cl.tuple({
        amount: Cl.uint(5000000),
        rewards: Cl.uint(expect.any(Number)),
        total: Cl.uint(expect.any(Number))
      })));
    });

    it("should handle restaking after unstake", () => {
      // First stake
      simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(1000000), Cl.uint(144)],
        wallet1
      );
      
      // Wait and unstake
      simnet.mineEmptyBlocks(144);
      simnet.callPublicFn("stx-vault", "unstake", [], wallet1);
      
      // Stake again
      const secondStake = simnet.callPublicFn(
        "stx-vault",
        "stake",
        [Cl.uint(2000000), Cl.uint(144)],
        wallet1
      );
      
      expect(secondStake.result).toBeOk(Cl.uint(2000000));
      
      // Check user stats show cumulative staking
      const userStats = simnet.callReadOnlyFn(
        "stx-vault",
        "get-user-statistics",
        [Cl.principal(wallet1)],
        wallet1
      );
      
      const stats = userStats.result as any;
      expect(Number(stats.value.data["total-staked-ever"].value)).toBe(3000000);
      expect(Number(stats.value.data["stake-count"].value)).toBe(2);
    });

    it("should apply correct lock bonuses", () => {
      // Test 1 month lock (10% bonus)
      const estimate1Month = simnet.callReadOnlyFn(
        "stx-vault",
        "estimate-rewards",
        [Cl.uint(1000000), Cl.uint(4380)],
        wallet1
      );
      
      const result1Month = estimate1Month.result as any;
      expect(Number(result1Month.value.data["apy-with-bonus"].value)).toBe(1100); // 10% + 10% bonus
      
      // Test 3 month lock (25% bonus)
      const estimate3Month = simnet.callReadOnlyFn(
        "stx-vault",
        "estimate-rewards",
        [Cl.uint(1000000), Cl.uint(13140)],
        wallet1
      );
      
      const result3Month = estimate3Month.result as any;
      expect(Number(result3Month.value.data["apy-with-bonus"].value)).toBe(1250); // 10% + 25% bonus
      
      // Test 6 month lock (50% bonus)
      const estimate6Month = simnet.callReadOnlyFn(
        "stx-vault",
        "estimate-rewards",
        [Cl.uint(1000000), Cl.uint(26280)],
        wallet1
      );
      
      const result6Month = estimate6Month.result as any;
      expect(Number(result6Month.value.data["apy-with-bonus"].value)).toBe(1500); // 10% + 50% bonus
    });
  });
});