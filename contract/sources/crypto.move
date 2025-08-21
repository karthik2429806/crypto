module marketplace_addr::marketplace {
    use std::signer;
    use std::vector;
    use std::string::String;
    use aptos_framework::coin;
    use aptos_framework::aptos_coin::AptosCoin;
    use aptos_framework::timestamp;
    use aptos_framework::event;
    use aptos_std::table::{Self, Table};

    // Error codes
    const E_NOT_AUTHORIZED: u64 = 1;
    const E_TRADE_NOT_FOUND: u64 = 2;
    const E_TRADE_EXPIRED: u64 = 3;
    const E_TRADE_ALREADY_FILLED: u64 = 4;
    const E_INSUFFICIENT_BALANCE: u64 = 5;
    const E_LISTING_NOT_FOUND: u64 = 6;
    const E_LISTING_EXPIRED: u64 = 7;
    const E_SELF_TRADE: u64 = 8;

    // Trade structure
    struct Trade has store, drop, copy {
        id: u64,
        title: String,
        creator: address,
        asset_type: String,
        amount: u64,
        price_apt: u64,
        created_at: u64,
        expiry_ts: u64,
        filled: bool,
    }

    // Listing structure  
    struct Listing has store, drop, copy {
        id: u64,
        creator: address,
        asset_type: String,
        price_apt: u64,
        created_at: u64,
        expiry_ts: u64,
        active: bool,
    }

    // Global marketplace state
    struct Marketplace has key {
        trades: Table<u64, Trade>,
        listings: Table<u64, Listing>,
        next_trade_id: u64,
        next_listing_id: u64,
        escrow_balance: u64,
    }

    // User profile for tracking activities
    struct UserProfile has key {
        created_trades: vector<u64>,
        created_listings: vector<u64>,
        total_volume: u64,
    }

    // Events
    #[event]
    struct TradeCreatedEvent has drop, store {
        trade_id: u64,
        creator: address,
        asset_type: String,
        amount: u64,
        price_apt: u64,
    }

    #[event]
    struct TradeFilledEvent has drop, store {
        trade_id: u64,
        buyer: address,
        seller: address,
        price_apt: u64,
    }

    #[event]
    struct ListingCreatedEvent has drop, store {
        listing_id: u64,
        creator: address,
        asset_type: String,
        price_apt: u64,
    }

    #[event]
    struct ListingPurchasedEvent has drop, store {
        listing_id: u64,
        buyer: address,
        seller: address,
        price_apt: u64,
    }

    // Initialize marketplace (call once by deployer)
    public entry fun initialize(admin: &signer) {
        let admin_addr = signer::address_of(admin);
        
        if (!exists<Marketplace>(admin_addr)) {
            move_to(admin, Marketplace {
                trades: table::new(),
                listings: table::new(),
                next_trade_id: 1,
                next_listing_id: 1,
                escrow_balance: 0,
            });
        };
    }

    // Initialize user profile
    fun ensure_user_profile(user: &signer) {
        let user_addr = signer::address_of(user);
        if (!exists<UserProfile>(user_addr)) {
            move_to(user, UserProfile {
                created_trades: vector::empty(),
                created_listings: vector::empty(),
                total_volume: 0,
            });
        };
    }

    // Create a new trade (matches your frontend call)
    public entry fun create_trade(
        creator: &signer,
        creator_addr: address, // This parameter matches your frontend call
        title: String,
        asset_type: String,
        amount: String,
        price_apt: String,
        expiry_ts: String,
    ) acquires Marketplace, UserProfile {
        let creator_address = signer::address_of(creator);
        assert!(creator_address == creator_addr, E_NOT_AUTHORIZED);
        
        ensure_user_profile(creator);
        
        // Parse string inputs to u64
        let amount_u64 = parse_string_to_u64(amount);
        let price_u64 = parse_string_to_u64(price_apt);
        let expiry_u64 = parse_string_to_u64(expiry_ts);
        
        let marketplace_addr = @marketplace_addr;
        let marketplace = borrow_global_mut<Marketplace>(marketplace_addr);
        
        let trade_id = marketplace.next_trade_id;
        let current_time = timestamp::now_seconds();
        
        let trade = Trade {
            id: trade_id,
            title,
            creator: creator_address,
            asset_type,
            amount: amount_u64,
            price_apt: price_u64,
            created_at: current_time,
            expiry_ts: if (expiry_u64 == 0) { current_time + 86400 * 7 } else { expiry_u64 }, // Default 7 days
            filled: false,
        };
        
        table::add(&mut marketplace.trades, trade_id, trade);
        marketplace.next_trade_id = trade_id + 1;
        
        // Update user profile
        let user_profile = borrow_global_mut<UserProfile>(creator_address);
        vector::push_back(&mut user_profile.created_trades, trade_id);
        
        // Emit event
        event::emit(TradeCreatedEvent {
            trade_id,
            creator: creator_address,
            asset_type,
            amount: amount_u64,
            price_apt: price_u64,
        });
    }

    // Create a listing (matches your frontend call)
    public entry fun create_listing(
        creator: &signer,
        creator_addr: address,
        asset_type: String,
        price_apt: String,
        expiry_ts: String,
    ) acquires Marketplace, UserProfile {
        let creator_address = signer::address_of(creator);
        assert!(creator_address == creator_addr, E_NOT_AUTHORIZED);
        
        ensure_user_profile(creator);
        
        let price_u64 = parse_string_to_u64(price_apt);
        let expiry_u64 = parse_string_to_u64(expiry_ts);
        
        let marketplace_addr = @marketplace_addr;
        let marketplace = borrow_global_mut<Marketplace>(marketplace_addr);
        
        let listing_id = marketplace.next_listing_id;
        let current_time = timestamp::now_seconds();
        
        let listing = Listing {
            id: listing_id,
            creator: creator_address,
            asset_type,
            price_apt: price_u64,
            created_at: current_time,
            expiry_ts: if (expiry_u64 == 0) { current_time + 86400 * 7 } else { expiry_u64 },
            active: true,
        };
        
        table::add(&mut marketplace.listings, listing_id, listing);
        marketplace.next_listing_id = listing_id + 1;
        
        // Update user profile
        let user_profile = borrow_global_mut<UserProfile>(creator_address);
        vector::push_back(&mut user_profile.created_listings, listing_id);
        
        // Emit event
        event::emit(ListingCreatedEvent {
            listing_id,
            creator: creator_address,
            asset_type,
            price_apt: price_u64,
        });
    }

    // Execute trade (buy from a trade)
    public entry fun execute_trade(
        buyer: &signer,
        trade_id: u64,
    ) acquires Marketplace, UserProfile {
        let buyer_addr = signer::address_of(buyer);
        let marketplace_addr = @marketplace_addr;
        let marketplace = borrow_global_mut<Marketplace>(marketplace_addr);
        
        assert!(table::contains(&marketplace.trades, trade_id), E_TRADE_NOT_FOUND);
        
        let trade = table::borrow_mut(&mut marketplace.trades, trade_id);
        assert!(!trade.filled, E_TRADE_ALREADY_FILLED);
        assert!(trade.creator != buyer_addr, E_SELF_TRADE);
        
        let current_time = timestamp::now_seconds();
        assert!(current_time <= trade.expiry_ts, E_TRADE_EXPIRED);
        
        // Check buyer has sufficient balance
        let buyer_balance = coin::balance<AptosCoin>(buyer_addr);
        assert!(buyer_balance >= trade.price_apt, E_INSUFFICIENT_BALANCE);
        
        // Transfer payment from buyer to seller
        coin::transfer<AptosCoin>(buyer, trade.creator, trade.price_apt);
        
        // Mark trade as filled
        trade.filled = true;
        
        // Update user profiles
        ensure_user_profile(buyer);
        let buyer_profile = borrow_global_mut<UserProfile>(buyer_addr);
        buyer_profile.total_volume = buyer_profile.total_volume + trade.price_apt;
        
        if (exists<UserProfile>(trade.creator)) {
            let seller_profile = borrow_global_mut<UserProfile>(trade.creator);
            seller_profile.total_volume = seller_profile.total_volume + trade.price_apt;
        };
        
        // Emit event
        event::emit(TradeFilledEvent {
            trade_id,
            buyer: buyer_addr,
            seller: trade.creator,
            price_apt: trade.price_apt,
        });
    }

    // Purchase from listing
    public entry fun purchase_listing(
        buyer: &signer,
        listing_id: u64,
    ) acquires Marketplace, UserProfile {
        let buyer_addr = signer::address_of(buyer);
        let marketplace_addr = @marketplace_addr;
        let marketplace = borrow_global_mut<Marketplace>(marketplace_addr);
        
        assert!(table::contains(&marketplace.listings, listing_id), E_LISTING_NOT_FOUND);
        
        let listing = table::borrow_mut(&mut marketplace.listings, listing_id);
        assert!(listing.active, E_LISTING_NOT_FOUND);
        assert!(listing.creator != buyer_addr, E_SELF_TRADE);
        
        let current_time = timestamp::now_seconds();
        assert!(current_time <= listing.expiry_ts, E_LISTING_EXPIRED);
        
        // Check buyer has sufficient balance
        let buyer_balance = coin::balance<AptosCoin>(buyer_addr);
        assert!(buyer_balance >= listing.price_apt, E_INSUFFICIENT_BALANCE);
        
        // Transfer payment from buyer to seller
        coin::transfer<AptosCoin>(buyer, listing.creator, listing.price_apt);
        
        // Mark listing as inactive
        listing.active = false;
        
        // Update user profiles
        ensure_user_profile(buyer);
        let buyer_profile = borrow_global_mut<UserProfile>(buyer_addr);
        buyer_profile.total_volume = buyer_profile.total_volume + listing.price_apt;
        
        if (exists<UserProfile>(listing.creator)) {
            let seller_profile = borrow_global_mut<UserProfile>(listing.creator);
            seller_profile.total_volume = seller_profile.total_volume + listing.price_apt;
        };
        
        // Emit event
        event::emit(ListingPurchasedEvent {
            listing_id,
            buyer: buyer_addr,
            seller: listing.creator,
            price_apt: listing.price_apt,
        });
    }

    // View functions for frontend integration
    #[view]
    public fun get_trade(trade_id: u64): Trade acquires Marketplace {
        let marketplace = borrow_global<Marketplace>(@marketplace_addr);
        *table::borrow(&marketplace.trades, trade_id)
    }

    #[view]
    public fun get_listing(listing_id: u64): Listing acquires Marketplace {
        let marketplace = borrow_global<Marketplace>(@marketplace_addr);
        *table::borrow(&marketplace.listings, listing_id)
    }

    #[view]
    public fun get_user_profile(user_addr: address): (vector<u64>, vector<u64>, u64) acquires UserProfile {
        if (!exists<UserProfile>(user_addr)) {
            return (vector::empty(), vector::empty(), 0)
        };
        
        let profile = borrow_global<UserProfile>(user_addr);
        (profile.created_trades, profile.created_listings, profile.total_volume)
    }

    #[view]
    public fun get_marketplace_stats(): (u64, u64) acquires Marketplace {
        let marketplace = borrow_global<Marketplace>(@marketplace_addr);
        (marketplace.next_trade_id - 1, marketplace.next_listing_id - 1)
    }

    // Helper function to parse string to u64 (simplified but robust)
    fun parse_string_to_u64(str: String): u64 {
        let bytes = *std::string::bytes(&str);
        let len = vector::length(&bytes);
        
        if (len == 0) return 0;
        
        let result = 0u64;
        let i = 0;
        
        while (i < len) {
            let byte = *vector::borrow(&bytes, i);
            if (byte >= 48 && byte <= 57) { // ASCII '0' to '9'
                result = result * 10 + ((byte - 48) as u64);
            };
            i = i + 1;
        };
        
        result
    }

    // Cancel trade (optional - for enhanced functionality)
    public entry fun cancel_trade(
        creator: &signer,
        trade_id: u64,
    ) acquires Marketplace {
        let creator_addr = signer::address_of(creator);
        let marketplace_addr = @marketplace_addr;
        let marketplace = borrow_global_mut<Marketplace>(marketplace_addr);
        
        assert!(table::contains(&marketplace.trades, trade_id), E_TRADE_NOT_FOUND);
        
        let trade = table::borrow_mut(&mut marketplace.trades, trade_id);
        assert!(trade.creator == creator_addr, E_NOT_AUTHORIZED);
        assert!(!trade.filled, E_TRADE_ALREADY_FILLED);
        
        // Mark as filled to deactivate
        trade.filled = true;
    }

    // Cancel listing (optional - for enhanced functionality)
    public entry fun cancel_listing(
        creator: &signer,
        listing_id: u64,
    ) acquires Marketplace {
        let creator_addr = signer::address_of(creator);
        let marketplace_addr = @marketplace_addr;
        let marketplace = borrow_global_mut<Marketplace>(marketplace_addr);
        
        assert!(table::contains(&marketplace.listings, listing_id), E_LISTING_NOT_FOUND);
        
        let listing = table::borrow_mut(&mut marketplace.listings, listing_id);
        assert!(listing.creator == creator_addr, E_NOT_AUTHORIZED);
        assert!(listing.active, E_LISTING_NOT_FOUND);
        
        // Mark as inactive
        listing.active = false;
    }
}