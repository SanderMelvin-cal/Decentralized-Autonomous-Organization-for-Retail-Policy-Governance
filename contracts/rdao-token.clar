(define-fungible-token rdao u1000000000000000)

(define-constant ERR-NOT-AUTHORIZED (err u100))
(define-constant ERR-NOT-OWNER (err u101))
(define-constant ERR-ALREADY-INITIALIZED (err u102))
(define-constant ERR-PAUSED (err u103))
(define-constant ERR-NOT-PAUSED (err u104))
(define-constant ERR-INSUFFICIENT-BALANCE (err u105))
(define-constant ERR-ZERO-TRANSFER (err u106))
(define-constant ERR-MINT-LIMIT-REACHED (err u107))
(define-constant ERR-BURN-EXCEEDS-BALANCE (err u108))
(define-constant ERR-INVALID-METADATA (err u109))

(define-data-var contract-owner principal tx-sender)
(define-data-var token-name (string-ascii 32) "RetailDAO Token")
(define-data-var token-symbol (string-ascii 10) "RDAO")
(define-data-var token-decimals uint u6)
(define-data-var token-uri (optional (string-utf8 256)) none)
(define-data-var is-paused bool false)
(define-data-var total-minted uint u0)

(define-map minters principal bool)
(define-map blacklist principal bool)

(define-read-only (get-contract-owner)
  (ok (var-get contract-owner)))

(define-read-only (get-name)
  (ok (var-get token-name)))

(define-read-only (get-symbol)
  (ok (var-get token-symbol)))

(define-read-only (get-decimals)
  (ok (var-get token-decimals)))

(define-read-only (get-balance (account principal))
  (ok (ft-get-balance rdao account)))

(define-read-only (get-total-supply)
  (ok (ft-get-supply rdao)))

(define-read-only (get-token-uri)
  (ok (var-get token-uri)))

(define-read-only (is-minter (who principal))
  (default-to false (map-get? minters who)))

(define-read-only (is-blacklisted (who principal))
  (default-to false (map-get? blacklist who)))

(define-read-only (get-paused)
  (ok (var-get is-paused)))

(define-public (transfer (amount uint) (sender principal) (recipient principal) (memo (optional (buff 34))))
  (let ((sender-balance (ft-get-balance rdao sender)))
    (asserts! (not (var-get is-paused)) ERR-PAUSED)
    (asserts! (not (is-blacklisted sender)) ERR-NOT-AUTHORIZED)
    (asserts! (not (is-blacklisted recipient)) ERR-NOT-AUTHORIZED)
    (asserts! (is-eq tx-sender sender) ERR-NOT-AUTHORIZED)
    (asserts! (> amount u0) ERR-ZERO-TRANSFER)
    (asserts! (>= sender-balance amount) ERR-INSUFFICIENT-BALANCE)
    (match memo data (print data) 0x)
    (ft-transfer? rdao amount sender recipient)))

(define-public (mint (amount uint) (recipient principal))
  (begin
    (asserts! (or (is-eq tx-sender (var-get contract-owner)) (is-minter tx-sender)) ERR-NOT-AUTHORIZED)
    (asserts! (not (var-get is-paused)) ERR-PAUSED)
    (asserts! (> amount u0) ERR-ZERO-TRANSFER)
    (asserts! (not (is-blacklisted recipient)) ERR-NOT-AUTHORIZED)
    (let ((new-total (+ (var-get total-minted) amount)))
      (asserts! (<= new-total u1000000000000000) ERR-MINT-LIMIT-REACHED)
      (var-set total-minted new-total)
      (ft-mint? rdao amount recipient))))

(define-public (burn (amount uint) (sender principal))
  (begin
    (asserts! (is-eq tx-sender sender) ERR-NOT-AUTHORIZED)
    (asserts! (> amount u0) ERR-ZERO-TRANSFER)
    (asserts! (>= (ft-get-balance rdao sender) amount) ERR-BURN-EXCEEDS-BALANCE)
    (ft-burn? rdao amount sender)))

(define-public (set-minter-status (minter principal) (status bool))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) ERR-NOT-AUTHORIZED)
    (map-set minters minter status)
    (ok true)))

(define-public (set-blacklist-status (account principal) (status bool))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) ERR-NOT-AUTHORIZED)
    (map-set blacklist account status)
    (ok true)))

(define-public (pause (new-state bool))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) ERR-NOT-AUTHORIZED)
    (if new-state
      (var-set is-paused true)
      (var-set is-paused false))
    (ok new-state)))

(define-public (transfer-ownership (new-owner principal))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) ERR-NOT-AUTHORIZED)
    (var-set contract-owner new-owner)
    (ok true)))

(define-public (set-token-uri (new-uri (string-utf8 256)))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) ERR-NOT-AUTHORIZED)
    (var-set token-uri (some new-uri))
    (ok true)))

(define-public (set-token-metadata 
    (name (string-ascii 32))
    (symbol (string-ascii 10))
    (decimals uint))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-owner)) ERR-NOT-AUTHORIZED)
    (var-set token-name name)
    (var-set token-symbol symbol)
    (var-set token-decimals decimals)
    (ok true)))