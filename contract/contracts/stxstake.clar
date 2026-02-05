;; STX Staking Vault Contract
;; A simple vault where users can stake STX and earn yield rewards

;; Error constants
(define-constant ERR-NOT-AUTHORIZED (err u200))
(define-constant ERR-INSUFFICIENT-BALANCE (err u201))
(define-constant ERR-ZERO-AMOUNT (err u202))
(define-constant ERR-ALREADY-STAKED (err u203))
(define-constant ERR-NOT-STAKED (err u204))
(define-constant ERR-LOCK-PERIOD-NOT-ENDED (err u205))
(define-constant ERR-INVALID-LOCK-PERIOD (err u206))
(define-constant ERR-TRANSFER-FAILED (err u207))
(define-constant ERR-NO-REWARDS (err u208))

;; Constants
(define-constant CONTRACT-OWNER tx-sender)
(define-constant MIN-LOCK-PERIOD u144) ;; Minimum ~1 day in blocks (144 blocks)
(define-constant MAX-LOCK-PERIOD u52560) ;; Maximum ~1 year in blocks
(define-constant BASE-APY u1000) ;; 10% APY (in basis points: 1000 = 10%)
(define-constant BLOCKS-PER-YEAR u52560) ;; Approximate blocks per year

;; Data Variables
(define-data-var total-staked uint u0)
(define-data-var total-rewards-distributed uint u0)
(define-data-var reward-pool uint u0)

;; Data Maps
(define-map stakes 
  principal 
  {
    amount: uint,
    start-block: uint,
    lock-period: uint,
    claimed-rewards: uint
  }
)

(define-map user-stats
  principal
  {
    total-staked-ever: uint,
    total-rewards-earned: uint,
    stake-count: uint
  }
)

;; Private Functions

;; Calculate rewards based on stake amount, duration, and lock period
(define-private (calculate-rewards (stake-amount uint) (blocks-staked uint) (lock-period uint))
  (let
    (
      (base-reward (/ (* (* stake-amount BASE-APY) blocks-staked) (* BLOCKS-PER-YEAR u10000)))
      (lock-bonus (get-lock-bonus lock-period))
      (bonus-reward (/ (* base-reward lock-bonus) u100))
    )
    (+ base-reward bonus-reward)
  )
)

;; Get lock period bonus percentage
(define-private (get-lock-bonus (lock-period uint))
  (if (>= lock-period u26280) ;; ~6 months
    u50  ;; 50% bonus
    (if (>= lock-period u13140) ;; ~3 months
      u25  ;; 25% bonus
      (if (>= lock-period u4380) ;; ~1 month
        u10  ;; 10% bonus
        u0   ;; No bonus
      )
    )
  )
)

;; Get stake info or default
(define-private (get-stake-or-default (user principal))
  (default-to 
    {
      amount: u0,
      start-block: u0,
      lock-period: u0,
      claimed-rewards: u0
    }
    (map-get? stakes user)
  )
)

;; Get user stats or default
(define-private (get-user-stats-or-default (user principal))
  (default-to
    {
      total-staked-ever: u0,
      total-rewards-earned: u0,
      stake-count: u0
    }
    (map-get? user-stats user)
  )
)

;; Public Functions

;; Stake STX tokens
(define-public (stake (amount uint) (lock-period uint))
  (let
    (
      (sender tx-sender)
      (existing-stake (get-stake-or-default sender))
      (user-stat (get-user-stats-or-default sender))
    )
    ;; Validations
    (asserts! (> amount u0) ERR-ZERO-AMOUNT)
    (asserts! (is-eq (get amount existing-stake) u0) ERR-ALREADY-STAKED)
    (asserts! (>= lock-period MIN-LOCK-PERIOD) ERR-INVALID-LOCK-PERIOD)
    (asserts! (<= lock-period MAX-LOCK-PERIOD) ERR-INVALID-LOCK-PERIOD)
    
    ;; Transfer STX to contract
    (try! (stx-transfer? amount sender tx-sender))
    
    ;; Update stake
    (map-set stakes sender {
      amount: amount,
      start-block: block-height,
      lock-period: lock-period,
      claimed-rewards: u0
    })
    
    ;; Update user stats
    (map-set user-stats sender {
      total-staked-ever: (+ (get total-staked-ever user-stat) amount),
      total-rewards-earned: (get total-rewards-earned user-stat),
      stake-count: (+ (get stake-count user-stat) u1)
    })
    
    ;; Update total staked
    (var-set total-staked (+ (var-get total-staked) amount))
    
    (ok amount)
  )
)

;; Unstake STX and claim rewards
(define-public (unstake)
  (let
    (
      (sender tx-sender)
      (stake-info (get-stake-or-default sender))
      (stake-amount (get amount stake-info))
      (start-block (get start-block stake-info))
      (lock-period (get lock-period stake-info))
      (blocks-staked (- block-height start-block))
      (end-block (+ start-block lock-period))
      (rewards (calculate-rewards stake-amount blocks-staked lock-period))
      (total-return (+ stake-amount rewards))
      (user-stat (get-user-stats-or-default sender))
    )
    ;; Validations
    (asserts! (> stake-amount u0) ERR-NOT-STAKED)
    (asserts! (>= block-height end-block) ERR-LOCK-PERIOD-NOT-ENDED)
    
    ;; Transfer stake + rewards back to user
    (try! (stx-transfer? total-return tx-sender sender))
    
    ;; Update user stats
    (map-set user-stats sender {
      total-staked-ever: (get total-staked-ever user-stat),
      total-rewards-earned: (+ (get total-rewards-earned user-stat) rewards),
      stake-count: (get stake-count user-stat)
    })
    
    ;; Remove stake
    (map-delete stakes sender)
    
    ;; Update totals
    (var-set total-staked (- (var-get total-staked) stake-amount))
    (var-set total-rewards-distributed (+ (var-get total-rewards-distributed) rewards))
    
    (ok {amount: stake-amount, rewards: rewards, total: total-return})
  )
)

;; Claim rewards without unstaking
(define-public (claim-rewards)
  (let
    (
      (sender tx-sender)
      (stake-info (get-stake-or-default sender))
      (stake-amount (get amount stake-info))
      (start-block (get start-block stake-info))
      (lock-period (get lock-period stake-info))
      (claimed-rewards (get claimed-rewards stake-info))
      (blocks-staked (- block-height start-block))
      (total-rewards (calculate-rewards stake-amount blocks-staked lock-period))
      (claimable-rewards (- total-rewards claimed-rewards))
      (user-stat (get-user-stats-or-default sender))
    )
    ;; Validations
    (asserts! (> stake-amount u0) ERR-NOT-STAKED)
    (asserts! (> claimable-rewards u0) ERR-NO-REWARDS)
    
    ;; Transfer rewards to user
    (try! (stx-transfer? claimable-rewards tx-sender sender))
    
    ;; Update stake with new claimed amount
    (map-set stakes sender {
      amount: stake-amount,
      start-block: start-block,
      lock-period: lock-period,
      claimed-rewards: total-rewards
    })
    
    ;; Update user stats
    (map-set user-stats sender {
      total-staked-ever: (get total-staked-ever user-stat),
      total-rewards-earned: (+ (get total-rewards-earned user-stat) claimable-rewards),
      stake-count: (get stake-count user-stat)
    })
    
    ;; Update total rewards distributed
    (var-set total-rewards-distributed (+ (var-get total-rewards-distributed) claimable-rewards))
    
    (ok claimable-rewards)
  )
)

;; Add funds to reward pool (only owner)
(define-public (fund-reward-pool (amount uint))
  (begin
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    (asserts! (> amount u0) ERR-ZERO-AMOUNT)
    
    (try! (stx-transfer? amount tx-sender tx-sender))
    (var-set reward-pool (+ (var-get reward-pool) amount))
    
    (ok amount)
  )
)

;; Emergency withdraw by owner (only if no active stakes)
(define-public (emergency-withdraw (amount uint))
  (begin
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    (asserts! (is-eq (var-get total-staked) u0) ERR-NOT-AUTHORIZED)
    (asserts! (> amount u0) ERR-ZERO-AMOUNT)
    
    (try! (stx-transfer? amount tx-sender CONTRACT-OWNER))
    
    (ok amount)
  )
)

;; Read-Only Functions

;; Get stake information for a user
(define-read-only (get-stake-info (user principal))
  (ok (get-stake-or-default user))
)

;; Get user statistics
(define-read-only (get-user-statistics (user principal))
  (ok (get-user-stats-or-default user))
)

;; Calculate current pending rewards
(define-read-only (get-pending-rewards (user principal))
  (let
    (
      (stake-info (get-stake-or-default user))
      (stake-amount (get amount stake-info))
      (start-block (get start-block stake-info))
      (lock-period (get lock-period stake-info))
      (claimed-rewards (get claimed-rewards stake-info))
      (blocks-staked (- block-height start-block))
      (total-rewards (calculate-rewards stake-amount blocks-staked lock-period))
      (pending (- total-rewards claimed-rewards))
    )
    (ok pending)
  )
)

;; Get lock period remaining
(define-read-only (get-lock-remaining (user principal))
  (let
    (
      (stake-info (get-stake-or-default user))
      (start-block (get start-block stake-info))
      (lock-period (get lock-period stake-info))
      (end-block (+ start-block lock-period))
      (remaining (if (> end-block block-height) (- end-block block-height) u0))
    )
    (ok remaining)
  )
)

;; Check if stake can be withdrawn
(define-read-only (can-withdraw (user principal))
  (let
    (
      (stake-info (get-stake-or-default user))
      (start-block (get start-block stake-info))
      (lock-period (get lock-period stake-info))
      (end-block (+ start-block lock-period))
    )
    (ok (>= block-height end-block))
  )
)

;; Get total staked in vault
(define-read-only (get-total-staked)
  (ok (var-get total-staked))
)

;; Get total rewards distributed
(define-read-only (get-total-rewards-distributed)
  (ok (var-get total-rewards-distributed))
)

;; Get reward pool balance
(define-read-only (get-reward-pool)
  (ok (var-get reward-pool))
)

;; Get contract info
(define-read-only (get-contract-info)
  (ok {
    total-staked: (var-get total-staked),
    total-rewards-distributed: (var-get total-rewards-distributed),
    reward-pool: (var-get reward-pool),
    base-apy: BASE-APY,
    min-lock-period: MIN-LOCK-PERIOD,
    max-lock-period: MAX-LOCK-PERIOD
  })
)

;; Calculate estimated rewards for a potential stake
(define-read-only (estimate-rewards (amount uint) (lock-period uint))
  (let
    (
      (rewards (calculate-rewards amount lock-period lock-period))
    )
    (ok {
      stake-amount: amount,
      lock-period: lock-period,
      estimated-rewards: rewards,
      total-return: (+ amount rewards),
      apy-with-bonus: (+ BASE-APY (/ (* BASE-APY (get-lock-bonus lock-period)) u100))
    })
  )
)