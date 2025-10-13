(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-DESCRIPTION u101)
(define-constant ERR-INVALID-COMPLAINT-ID u102)
(define-constant ERR-INVALID-VOTING-PERIOD u103)
(define-constant ERR-INVALID-QUORUM u104)
(define-constant ERR-PROPOSAL-ALREADY-EXISTS u105)
(define-constant ERR-PROPOSAL-NOT-FOUND u106)
(define-constant ERR-INVALID-TIMESTAMP u107)
(define-constant ERR-QUORUM-NOT-VERIFIED u108)
(define-constant ERR-INVALID-PROPOSAL-TYPE u109)
(define-constant ERR-INVALID-THRESOLD u110)
(define-constant ERR-MAX-PROPOSALS-EXCEEDED u111)
(define-constant ERR-INVALID-UPDATE-PARAM u112)
(define-constant ERR-PROPOSAL-UPDATE-NOT-ALLOWED u113)
(define-constant ERR-INVALID-VOTE-AMOUNT u114)
(define-constant ERR-PROPOSAL-ENDED u300)
(define-constant ERR-ALREADY-VOTED u301)
(define-constant ERR-PROPOSAL-NOT-EXECUTABLE u302)
(define-constant ERR-INSUFFICIENT-QUORUM u303)

(define-data-var next-proposal-id uint u1)
(define-data-var max-proposals uint u1000)
(define-data-var proposal-fee uint u1000)
(define-data-var authority-contract (optional principal) none)
(define-data-var voting-period uint u144)
(define-data-var quorum-threshold uint u50)

(define-map proposals
  uint
  {
    creator: principal,
    description: (string-utf8 1024),
    complaint-id: uint,
    votes-for: uint,
    votes-against: uint,
    end-block: uint,
    executed: bool,
    proposal-type: (string-utf8 50),
    threshold: uint,
    timestamp: uint,
    status: bool
  }
)

(define-map proposals-by-description
  (string-utf8 1024)
  uint)

(define-map proposal-updates
  uint
  {
    update-description: (string-utf8 1024),
    update-threshold: uint,
    update-timestamp: uint,
    updater: principal
  }
)

(define-map votes
  {proposal-id: uint, voter: principal}
  {voted-for: bool, amount: uint})

(define-trait sip-010-trait
  (
    (transfer (uint principal principal (optional (buff 34))) (response bool uint))
    (get-balance (principal) (response uint uint))
    (get-total-supply () (response uint uint))
    (get-name () (response (string-ascii 32) uint))
    (get-symbol () (response (string-ascii 32) uint))
    (get-decimals () (response uint uint))
    (get-token-uri () (response (optional (string-utf8 256)) uint))
  )
)

(define-read-only (get-proposal (id uint))
  (map-get? proposals id)
)

(define-read-only (get-proposal-updates (id uint))
  (map-get? proposal-updates id)
)

(define-read-only (is-proposal-registered (description (string-utf8 1024)))
  (is-some (map-get? proposals-by-description description))
)

(define-read-only (get-vote (proposal-id uint) (voter principal))
  (map-get? votes {proposal-id: proposal-id, voter: voter})
)

(define-read-only (get-total-votes (proposal-id uint))
  (match (map-get? proposals proposal-id)
    some-prop
    (ok (+ (get votes-for some-prop) (get votes-against some-prop)))
    none (err ERR-PROPOSAL-NOT-FOUND)
  )
)

(define-private (validate-description (desc (string-utf8 1024)))
  (if (and (> (len desc) u0) (<= (len desc) u1024))
    (ok true)
    (err ERR-INVALID-DESCRIPTION)
  )
)

(define-private (validate-complaint-id (cid uint))
  (if (> cid u0)
    (ok true)
    (err ERR-INVALID-COMPLAINT-ID)
  )
)

(define-private (validate-voting-period (period uint))
  (if (> period u0)
    (ok true)
    (err ERR-INVALID-VOTING-PERIOD)
  )
)

(define-private (validate-quorum (quorum uint))
  (if (and (> quorum u0) (<= quorum u100))
    (ok true)
    (err ERR-INVALID-QUORUM)
  )
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
    (ok true)
    (err ERR-INVALID-TIMESTAMP)
  )
)

(define-private (validate-proposal-type (ptype (string-utf8 50)))
  (if (or (is-eq ptype "policy") (is-eq ptype "upgrade") (is-eq ptype "funding"))
    (ok true)
    (err ERR-INVALID-PROPOSAL-TYPE)
  )
)

(define-private (validate-threshold (thresh uint))
  (if (> thresh u0)
    (ok true)
    (err ERR-INVALID-THRESOLD)
  )
)

(define-private (validate-vote-amount (amount uint))
  (if (> amount u0)
    (ok true)
    (err ERR-INVALID-VOTE-AMOUNT)
  )
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
    (ok true)
    (err ERR-NOT-AUTHORIZED)
  )
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-QUORUM-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-proposals (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-MAX-PROPOSALS-EXCEEDED))
    (asserts! (is-some (var-get authority-contract)) (err ERR-QUORUM-NOT-VERIFIED))
    (var-set max-proposals new-max)
    (ok true)
  )
)

(define-public (set-proposal-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-QUORUM-NOT-VERIFIED))
    (var-set proposal-fee new-fee)
    (ok true)
  )
)

(define-public (set-voting-period (new-period uint))
  (begin
    (try! (validate-voting-period new-period))
    (asserts! (is-some (var-get authority-contract)) (err ERR-QUORUM-NOT-VERIFIED))
    (var-set voting-period new-period)
    (ok true)
  )
)

(define-public (set-quorum-threshold (new-quorum uint))
  (begin
    (try! (validate-quorum new-quorum))
    (asserts! (is-some (var-get authority-contract)) (err ERR-QUORUM-NOT-VERIFIED))
    (var-set quorum-threshold new-quorum)
    (ok true)
  )
)

(define-public (create-proposal
  (description (string-utf8 1024))
  (complaint-id uint)
  (proposal-type (string-utf8 50))
  (threshold uint)
  (token-contract <sip-010-trait>)
)
  (let (
    (next-id (var-get next-proposal-id))
    (current-max (var-get max-proposals))
    (authority (var-get authority-contract))
    (end-block (+ block-height (var-get voting-period)))
  )
    (asserts! (< next-id current-max) (err ERR-MAX-PROPOSALS-EXCEEDED))
    (try! (validate-description description))
    (try! (validate-complaint-id complaint-id))
    (try! (validate-proposal-type proposal-type))
    (try! (validate-threshold threshold))
    (asserts! (is-none (map-get? proposals-by-description description)) (err ERR-PROPOSAL-ALREADY-EXISTS))
    (let ((authority-recipient (unwrap! authority (err ERR-QUORUM-NOT-VERIFIED))))
      (try! (contract-call? token-contract transfer (var-get proposal-fee) tx-sender authority-recipient none))
    )
    (map-set proposals next-id
      {
        creator: tx-sender,
        description: description,
        complaint-id: complaint-id,
        votes-for: u0,
        votes-against: u0,
        end-block: end-block,
        executed: false,
        proposal-type: proposal-type,
        threshold: threshold,
        timestamp: block-height,
        status: true
      }
    )
    (map-set proposals-by-description description next-id)
    (var-set next-proposal-id (+ next-id u1))
    (print { event: "proposal-created", id: next-id })
    (ok next-id)
  )
)

(define-public (vote
  (proposal-id uint)
  (vote-for bool)
  (amount uint)
  (token-contract <sip-010-trait>)
)
  (let ((prop (map-get? proposals proposal-id)))
    (match prop
      some-prop
      (begin
        (asserts! (< block-height (get end-block some-prop)) (err ERR-PROPOSAL-ENDED))
        (asserts! (is-none (map-get? votes {proposal-id: proposal-id, voter: tx-sender})) (err ERR-ALREADY-VOTED))
        (try! (validate-vote-amount amount))
        (try! (contract-call? token-contract transfer amount tx-sender (as-contract tx-sender) none))
        (if vote-for
          (map-set proposals proposal-id (merge some-prop {votes-for: (+ (get votes-for some-prop) amount)}))
          (map-set proposals proposal-id (merge some-prop {votes-against: (+ (get votes-against some-prop) amount)}))
        )
        (map-set votes {proposal-id: proposal-id, voter: tx-sender} {voted-for: vote-for, amount: amount})
        (print { event: "vote-cast", proposal-id: proposal-id, voter: tx-sender })
        (ok true)
      )
      (err ERR-PROPOSAL-NOT-FOUND)
    )
  )
)

(define-public (execute-proposal (proposal-id uint))
  (let ((prop (map-get? proposals proposal-id)))
    (match prop
      some-prop
      (begin
        (asserts! (> block-height (get end-block some-prop)) (err ERR-PROPOSAL-ENDED))
        (asserts! (not (get executed some-prop)) (err ERR-PROPOSAL-NOT-EXECUTABLE))
        (asserts! (> (get votes-for some-prop) (get votes-against some-prop)) (err ERR-PROPOSAL-NOT-EXECUTABLE))
        (let ((total-votes (+ (get votes-for some-prop) (get votes-against some-prop))))
          (asserts! (>= (/ (* total-votes u100) (get threshold some-prop)) (var-get quorum-threshold)) (err ERR-INSUFFICIENT-QUORUM))
        )
        (map-set proposals proposal-id (merge some-prop {executed: true}))
        (print { event: "proposal-executed", id: proposal-id })
        (ok true)
      )
      (err ERR-PROPOSAL-NOT-FOUND)
    )
  )
)

(define-public (update-proposal
  (proposal-id uint)
  (update-description (string-utf8 1024))
  (update-threshold uint)
)
  (let ((prop (map-get? proposals proposal-id)))
    (match prop
      some-prop
      (begin
        (asserts! (is-eq (get creator some-prop) tx-sender) (err ERR-NOT-AUTHORIZED))
        (asserts! (< block-height (get end-block some-prop)) (err ERR-PROPOSAL-UPDATE-NOT-ALLOWED))
        (try! (validate-description update-description))
        (try! (validate-threshold update-threshold))
        (let ((existing (map-get? proposals-by-description update-description)))
          (match existing
            existing-id
            (asserts! (is-eq existing-id proposal-id) (err ERR-PROPOSAL-ALREADY-EXISTS))
            (begin true)
          )
        )
        (let ((old-desc (get description some-prop)))
          (if (is-eq old-desc update-description)
            (ok true)
            (begin
              (map-delete proposals-by-description old-desc)
              (map-set proposals-by-description update-description proposal-id)
              (ok true)
            )
          )
        )
        (map-set proposals proposal-id
          (merge some-prop
            {
              description: update-description,
              threshold: update-threshold,
              timestamp: block-height
            }
          )
        )
        (map-set proposal-updates proposal-id
          {
            update-description: update-description,
            update-threshold: update-threshold,
            update-timestamp: block-height,
            updater: tx-sender
          }
        )
        (print { event: "proposal-updated", id: proposal-id })
        (ok true)
      )
      (err ERR-PROPOSAL-NOT-FOUND)
    )
  )
)

(define-public (cancel-proposal (proposal-id uint))
  (let ((prop (map-get? proposals proposal-id)))
    (match prop
      some-prop
      (begin
        (asserts! (is-eq (get creator some-prop) tx-sender) (err ERR-NOT-AUTHORIZED))
        (asserts! (< block-height (get end-block some-prop)) (err ERR-PROPOSAL-ENDED))
        (asserts! (not (get executed some-prop)) (err ERR-PROPOSAL-NOT-EXECUTABLE))
        (map-set proposals proposal-id (merge some-prop {status: false}))
        (print { event: "proposal-cancelled", id: proposal-id })
        (ok true)
      )
      (err ERR-PROPOSAL-NOT-FOUND)
    )
  )
)

(define-public (get-proposal-count)
  (ok (var-get next-proposal-id))
)

(define-public (check-proposal-existence (description (string-utf8 1024)))
  (ok (is-proposal-registered description))
)