;; Academic Research IP Monetization Platform
;; A smart contract for registering, licensing, and monetizing academic research IP

;; Constants
(define-constant contract-owner tx-sender)
(define-constant err-owner-only (err u100))
(define-constant err-not-found (err u101))
(define-constant err-unauthorized (err u102))
(define-constant err-already-exists (err u103))
(define-constant err-invalid-price (err u104))
(define-constant err-insufficient-funds (err u105))
(define-constant err-invalid-royalty (err u106))
(define-constant err-license-expired (err u107))
(define-constant err-ip-not-available (err u108))

;; Data Variables
(define-data-var platform-fee-percentage uint u5) ;; 5% platform fee
(define-data-var next-ip-id uint u1)
(define-data-var next-license-id uint u1)
(define-data-var current-block uint u0) ;; Manual block height counter

;; Helper function to get current block height
(define-private (get-current-block)
  (let
    ((current-block-val (var-get current-block)))
    (var-set current-block (+ current-block-val u1))
    (+ current-block-val u1)
  )
)

;; Data Maps
;; Research IP Registry
(define-map research-ip
    { ip-id: uint }
    {
        creator: principal,
        title: (string-ascii 256),
        description: (string-ascii 1024),
        category: (string-ascii 64),
        price: uint,
        royalty-percentage: uint,
        is-exclusive: bool,
        is-active: bool,
        creation-block: uint,
        institution: (string-ascii 128),
        keywords: (string-ascii 256)
    }
)

;; License Registry
(define-map licenses
    { license-id: uint }
    {
        ip-id: uint,
        licensee: principal,
        licensor: principal,
        license-type: (string-ascii 32), ;; "exclusive", "non-exclusive", "research-only"
        price-paid: uint,
        royalty-percentage: uint,
        start-block: uint,
        duration-blocks: uint,
        is-active: bool,
        terms: (string-ascii 512)
    }
)

;; User profiles for researchers and institutions
(define-map user-profiles
    { user: principal }
    {
        name: (string-ascii 128),
        institution: (string-ascii 128),
        email: (string-ascii 128),
        reputation-score: uint,
        total-earnings: uint,
        total-spent: uint,
        is-verified: bool
    }
)

;; IP ownership tracking
(define-map ip-ownership
    { ip-id: uint, owner: principal }
    { ownership-percentage: uint }
)

;; Revenue tracking
(define-map ip-revenue
    { ip-id: uint }
    {
        total-revenue: uint,
        license-count: uint,
        exclusive-licensed: bool
    }
)

;; Royalty payments tracking
(define-map royalty-payments
    { payment-id: uint }
    {
        ip-id: uint,
        from: principal,
        to: principal,
        amount: uint,
        block-height: uint
    }
)

;; Read-only functions
(define-read-only (get-research-ip (ip-id uint))
    (map-get? research-ip { ip-id: ip-id })
)

(define-read-only (get-license (license-id uint))
    (map-get? licenses { license-id: license-id })
)

(define-read-only (get-user-profile (user principal))
    (map-get? user-profiles { user: user })
)

(define-read-only (get-ip-revenue (ip-id uint))
    (map-get? ip-revenue { ip-id: ip-id })
)

(define-read-only (get-platform-fee)
    (var-get platform-fee-percentage)
)

(define-read-only (calculate-license-fee (base-price uint))
    (/ (* base-price (var-get platform-fee-percentage)) u100)
)

(define-read-only (is-license-valid (license-id uint))
    (match (get-license license-id)
        license-data
        (and 
            (get is-active license-data)
            (< (var-get current-block) (+ (get start-block license-data) (get duration-blocks license-data)))
        )
        false
    )
)

;; Public functions

;; Register new research IP
(define-public (register-ip 
    (title (string-ascii 256))
    (description (string-ascii 1024))
    (category (string-ascii 64))
    (price uint)
    (royalty-percentage uint)
    (is-exclusive bool)
    (institution (string-ascii 128))
    (keywords (string-ascii 256))
)
    (let
        (
            (ip-id (var-get next-ip-id))
            (current-block-height (get-current-block))
        )
        (asserts! (> price u0) err-invalid-price)
        (asserts! (<= royalty-percentage u50) err-invalid-royalty) ;; Max 50% royalty
        
        (map-set research-ip
            { ip-id: ip-id }
            {
                creator: tx-sender,
                title: title,
                description: description,
                category: category,
                price: price,
                royalty-percentage: royalty-percentage,
                is-exclusive: is-exclusive,
                is-active: true,
                creation-block: current-block-height,
                institution: institution,
                keywords: keywords
            }
        )
        
        ;; Set full ownership to creator
        (map-set ip-ownership
            { ip-id: ip-id, owner: tx-sender }
            { ownership-percentage: u100 }
        )
        
        ;; Initialize revenue tracking
        (map-set ip-revenue
            { ip-id: ip-id }
            {
                total-revenue: u0,
                license-count: u0,
                exclusive-licensed: false
            }
        )
        
        (var-set next-ip-id (+ ip-id u1))
        (ok ip-id)
    )
)

;; Create user profile
(define-public (create-profile
    (name (string-ascii 128))
    (institution (string-ascii 128))
    (email (string-ascii 128))
)
    (begin
        (map-set user-profiles
            { user: tx-sender }
            {
                name: name,
                institution: institution,
                email: email,
                reputation-score: u100,
                total-earnings: u0,
                total-spent: u0,
                is-verified: false
            }
        )
        (ok true)
    )
)

;; Purchase license for research IP
(define-public (purchase-license
    (ip-id uint)
    (license-type (string-ascii 32))
    (duration-blocks uint)
    (terms (string-ascii 512))
)
    (let
        (
            (ip-data (unwrap! (get-research-ip ip-id) err-not-found))
            (license-id (var-get next-license-id))
            (base-price (get price ip-data))
            (platform-fee (calculate-license-fee base-price))
            (total-cost (+ base-price platform-fee))
            (revenue-data (unwrap! (get-ip-revenue ip-id) err-not-found))
            (current-block-height (get-current-block))
        )
        
        ;; Verify IP is available
        (asserts! (get is-active ip-data) err-ip-not-available)
        (asserts! (or (not (get is-exclusive ip-data)) (not (get exclusive-licensed revenue-data))) err-ip-not-available)
        
        ;; Transfer payment
        (try! (stx-transfer? total-cost tx-sender (get creator ip-data)))
        
        ;; Create license
        (map-set licenses
            { license-id: license-id }
            {
                ip-id: ip-id,
                licensee: tx-sender,
                licensor: (get creator ip-data),
                license-type: license-type,
                price-paid: base-price,
                royalty-percentage: (get royalty-percentage ip-data),
                start-block: current-block-height,
                duration-blocks: duration-blocks,
                is-active: true,
                terms: terms
            }
        )
        
        ;; Update revenue tracking
        (map-set ip-revenue
            { ip-id: ip-id }
            {
                total-revenue: (+ (get total-revenue revenue-data) base-price),
                license-count: (+ (get license-count revenue-data) u1),
                exclusive-licensed: (or (get exclusive-licensed revenue-data) (is-eq license-type "exclusive"))
            }
        )
        
        ;; Update user profiles
        (update-user-spending tx-sender base-price)
        (update-user-earnings (get creator ip-data) base-price)
        
        (var-set next-license-id (+ license-id u1))
        (ok license-id)
    )
)

;; Pay royalties for ongoing use
(define-public (pay-royalty (license-id uint) (amount uint))
    (let
        (
            (license-data (unwrap! (get-license license-id) err-not-found))
            (ip-data (unwrap! (get-research-ip (get ip-id license-data)) err-not-found))
            (royalty-amount (/ (* amount (get royalty-percentage license-data)) u100))
        )
        
        ;; Verify license is valid and sender is licensee
        (asserts! (is-license-valid license-id) err-license-expired)
        (asserts! (is-eq tx-sender (get licensee license-data)) err-unauthorized)
        (asserts! (>= amount royalty-amount) err-insufficient-funds)
        
        ;; Transfer royalty payment
        (try! (stx-transfer? royalty-amount tx-sender (get licensor license-data)))
        
        ;; Update earnings
        (update-user-earnings (get licensor license-data) royalty-amount)
        
        (ok true)
    )
)

;; Deactivate IP (only creator can do this)
(define-public (deactivate-ip (ip-id uint))
    (let
        (
            (ip-data (unwrap! (get-research-ip ip-id) err-not-found))
        )
        (asserts! (is-eq tx-sender (get creator ip-data)) err-unauthorized)
        
        (map-set research-ip
            { ip-id: ip-id }
            (merge ip-data { is-active: false })
        )
        (ok true)
    )
)

;; Update IP pricing (only creator)
(define-public (update-ip-price (ip-id uint) (new-price uint))
    (let
        (
            (ip-data (unwrap! (get-research-ip ip-id) err-not-found))
        )
        (asserts! (is-eq tx-sender (get creator ip-data)) err-unauthorized)
        (asserts! (> new-price u0) err-invalid-price)
        
        (map-set research-ip
            { ip-id: ip-id }
            (merge ip-data { price: new-price })
        )
        (ok true)
    )
)

;; Verify user (only contract owner)
(define-public (verify-user (user principal))
    (let
        (
            (profile (unwrap! (get-user-profile user) err-not-found))
        )
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        
        (map-set user-profiles
            { user: user }
            (merge profile { is-verified: true })
        )
        (ok true)
    )
)

;; Set platform fee (only contract owner)
(define-public (set-platform-fee (new-fee uint))
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (asserts! (<= new-fee u20) err-invalid-price) ;; Max 20% platform fee
        (var-set platform-fee-percentage new-fee)
        (ok true)
    )
)

;; Helper functions
(define-private (update-user-earnings (user principal) (amount uint))
    (match (get-user-profile user)
        profile
        (let
            ((current-rep (get reputation-score profile))
             (new-rep (if (>= (+ current-rep u1) u1000) u1000 (+ current-rep u1))))
            (map-set user-profiles
                { user: user }
                (merge profile { 
                    total-earnings: (+ (get total-earnings profile) amount),
                    reputation-score: new-rep
                })
            )
        )
        true ;; If no profile exists, do nothing
    )
)

(define-private (update-user-spending (user principal) (amount uint))
    (match (get-user-profile user)
        profile
        (map-set user-profiles
            { user: user }
            (merge profile { 
                total-spent: (+ (get total-spent profile) amount)
            })
        )
        true ;; If no profile exists, do nothing
    )
)

;; Search and discovery functions
(define-read-only (get-ip-by-creator (creator principal))
    ;; This would typically require an index in a real implementation
    ;; For now, this is a placeholder that would need to be implemented
    ;; with proper indexing mechanisms
    (ok "Search functionality requires off-chain indexing")
)

;; Get platform statistics
(define-read-only (get-platform-stats)
    {
        total-ips: (- (var-get next-ip-id) u1),
        total-licenses: (- (var-get next-license-id) u1),
        platform-fee: (var-get platform-fee-percentage)
    }
)