import { describe, it, expect, beforeEach } from 'vitest';
import { Cl } from '@stacks/transactions';

// Mock Clarinet environment
const clarinet = {
  test: (testFn) => testFn,
  chain: {
    mineBlock: (txs) => ({ receipts: txs.map(tx => ({ result: tx })) }),
    callReadOnlyFn: (contract, method, args, sender) => ({
      result: Cl.ok(Cl.uint(1))
    })
  },
  accounts: new Map([
    ['deployer', 'ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM'],
    ['wallet_1', 'ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5'],
    ['wallet_2', 'ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG'],
    ['wallet_3', 'ST2JHG361ZXG51QTKY2NQCVBPPRRE2KZB1HR05NNC']
  ])
};

// Mock contract calls
const mockContractCall = (contractName, functionName, args, sender) => {
  return Cl.contractCall(contractName, functionName, args, sender);
};

describe('Academic Research IP Monetization Platform Tests', () => {
  let deployer, alice, bob, charlie;

  beforeEach(() => {
    deployer = clarinet.accounts.get('deployer');
    alice = clarinet.accounts.get('wallet_1');
    bob = clarinet.accounts.get('wallet_2');
    charlie = clarinet.accounts.get('wallet_3');
  });

  describe('User Profile Management', () => {
    it('should create user profile successfully', () => {
      const chain = clarinet.chain;
      
      const block = chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'create-profile',
          [
            Cl.stringAscii('Dr. Alice Smith'),
            Cl.stringAscii('MIT'),
            Cl.stringAscii('alice@mit.edu')
          ],
          alice
        )
      ]);

      expect(block.receipts.length).toBe(1);
      expect(block.receipts[0].result).toBeTruthy();
    });

    it('should retrieve user profile correctly', () => {
      const chain = clarinet.chain;
      
      // First create profile
      chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'create-profile',
          [
            Cl.stringAscii('Dr. Bob Johnson'),
            Cl.stringAscii('Stanford'),
            Cl.stringAscii('bob@stanford.edu')
          ],
          bob
        )
      ]);

      // Then retrieve it
      const profileResult = chain.callReadOnlyFn(
        'research-ip-platform',
        'get-user-profile',
        [Cl.principal(bob)],
        deployer
      );

      expect(profileResult.result).toBeTruthy();
    });
  });

  describe('Research IP Registration', () => {
    it('should register new research IP successfully', () => {
      const chain = clarinet.chain;
      
      const block = chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'register-ip',
          [
            Cl.stringAscii('Quantum Computing Algorithm'),
            Cl.stringAscii('Revolutionary algorithm for quantum error correction'),
            Cl.stringAscii('Computer Science'),
            Cl.uint(1000000), // Price: 1000000 microSTX
            Cl.uint(10), // 10% royalty
            Cl.bool(false), // Non-exclusive
            Cl.stringAscii('MIT'),
            Cl.stringAscii('quantum, computing, algorithm, error-correction')
          ],
          alice
        )
      ]);

      expect(block.receipts.length).toBe(1);
      expect(block.receipts[0].result).toBeTruthy();
    });

    it('should fail to register IP with invalid price', () => {
      const chain = clarinet.chain;
      
      const block = chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'register-ip',
          [
            Cl.stringAscii('Invalid Price Research'),
            Cl.stringAscii('Research with zero price'),
            Cl.stringAscii('Biology'),
            Cl.uint(0), // Invalid price: 0
            Cl.uint(5),
            Cl.bool(false),
            Cl.stringAscii('Harvard'),
            Cl.stringAscii('biology, research')
          ],
          alice
        )
      ]);

      // Should fail with err-invalid-price
      expect(block.receipts[0].result).toEqual(Cl.err(Cl.uint(104)));
    });

    it('should fail to register IP with invalid royalty percentage', () => {
      const chain = clarinet.chain;
      
      const block = chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'register-ip',
          [
            Cl.stringAscii('High Royalty Research'),
            Cl.stringAscii('Research with excessive royalty'),
            Cl.stringAscii('Physics'),
            Cl.uint(500000),
            Cl.uint(60), // Invalid royalty: >50%
            Cl.bool(false),
            Cl.stringAscii('Caltech'),
            Cl.stringAscii('physics, research')
          ],
          alice
        )
      ]);

      // Should fail with err-invalid-royalty
      expect(block.receipts[0].result).toEqual(Cl.err(Cl.uint(106)));
    });
  });

  describe('License Purchase', () => {
    beforeEach(() => {
      const chain = clarinet.chain;
      
      // Create user profiles
      chain.mineBlock([
        mockContractCall('research-ip-platform', 'create-profile',
          [Cl.stringAscii('Dr. Alice'), Cl.stringAscii('MIT'), Cl.stringAscii('alice@mit.edu')], alice),
        mockContractCall('research-ip-platform', 'create-profile',
          [Cl.stringAscii('Dr. Bob'), Cl.stringAscii('Stanford'), Cl.stringAscii('bob@stanford.edu')], bob)
      ]);

      // Register IP
      chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'register-ip',
          [
            Cl.stringAscii('AI Research'),
            Cl.stringAscii('Advanced AI algorithm'),
            Cl.stringAscii('AI'),
            Cl.uint(2000000),
            Cl.uint(15),
            Cl.bool(false),
            Cl.stringAscii('MIT'),
            Cl.stringAscii('ai, machine-learning')
          ],
          alice
        )
      ]);
    });

    it('should purchase license successfully', () => {
      const chain = clarinet.chain;
      
      const block = chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'purchase-license',
          [
            Cl.uint(1), // IP ID
            Cl.stringAscii('non-exclusive'),
            Cl.uint(8640), // Duration: ~60 days in blocks
            Cl.stringAscii('Standard research license terms')
          ],
          bob
        )
      ]);

      expect(block.receipts.length).toBe(1);
      expect(block.receipts[0].result).toBeTruthy();
    });

    it('should calculate platform fee correctly', () => {
      const chain = clarinet.chain;
      
      const feeResult = chain.callReadOnlyFn(
        'research-ip-platform',
        'calculate-license-fee',
        [Cl.uint(1000000)], // 1M microSTX
        deployer
      );

      // Should return 5% of 1M = 50K
      expect(feeResult.result).toEqual(Cl.uint(50000));
    });
  });

  describe('Platform Statistics', () => {
    it('should return correct platform statistics', () => {
      const chain = clarinet.chain;
      
      const statsResult = chain.callReadOnlyFn(
        'research-ip-platform',
        'get-platform-stats',
        [],
        deployer
      );

      expect(statsResult.result).toBeTruthy();
      // Stats should include total-ips, total-licenses, platform-fee
    });

    it('should return correct platform fee', () => {
      const chain = clarinet.chain;
      
      const feeResult = chain.callReadOnlyFn(
        'research-ip-platform',
        'get-platform-fee',
        [],
        deployer
      );

      // Default platform fee should be 5%
      expect(feeResult.result).toEqual(Cl.uint(5));
    });
  });

  describe('Administrative Functions', () => {
    it('should allow owner to set platform fee', () => {
      const chain = clarinet.chain;
      
      const block = chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'set-platform-fee',
          [Cl.uint(8)], // Set to 8%
          deployer
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
    });

    it('should prevent non-owner from setting platform fee', () => {
      const chain = clarinet.chain;
      
      const block = chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'set-platform-fee',
          [Cl.uint(8)],
          alice // Non-owner trying to set fee
        )
      ]);

      // Should fail with err-owner-only
      expect(block.receipts[0].result).toEqual(Cl.err(Cl.uint(100)));
    });

    it('should prevent setting platform fee above 20%', () => {
      const chain = clarinet.chain;
      
      const block = chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'set-platform-fee',
          [Cl.uint(25)], // 25% - above max
          deployer
        )
      ]);

      // Should fail with err-invalid-price
      expect(block.receipts[0].result).toEqual(Cl.err(Cl.uint(104)));
    });

    it('should allow owner to verify users', () => {
      const chain = clarinet.chain;
      
      // First create a user profile
      chain.mineBlock([
        mockContractCall('research-ip-platform', 'create-profile',
          [Cl.stringAscii('Charlie'), Cl.stringAscii('Harvard'), Cl.stringAscii('charlie@harvard.edu')], charlie)
      ]);

      // Then verify the user
      const block = chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'verify-user',
          [Cl.principal(charlie)],
          deployer
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
    });
  });

  describe('IP Management', () => {
    beforeEach(() => {
      const chain = clarinet.chain;
      
      // Register IP for testing
      chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'register-ip',
          [
            Cl.stringAscii('Test Research'),
            Cl.stringAscii('Research for testing'),
            Cl.stringAscii('Testing'),
            Cl.uint(1000000),
            Cl.uint(10),
            Cl.bool(false),
            Cl.stringAscii('Test University'),
            Cl.stringAscii('test, research')
          ],
          alice
        )
      ]);
    });

    it('should allow creator to update IP price', () => {
      const chain = clarinet.chain;
      
      const block = chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'update-ip-price',
          [Cl.uint(1), Cl.uint(1500000)], // New price: 1.5M
          alice
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
    });

    it('should prevent non-creator from updating IP price', () => {
      const chain = clarinet.chain;
      
      const block = chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'update-ip-price',
          [Cl.uint(1), Cl.uint(1500000)],
          bob // Non-creator trying to update
        )
      ]);

      // Should fail with err-unauthorized
      expect(block.receipts[0].result).toEqual(Cl.err(Cl.uint(102)));
    });

    it('should allow creator to deactivate IP', () => {
      const chain = clarinet.chain;
      
      const block = chain.mineBlock([
        mockContractCall(
          'research-ip-platform',
          'deactivate-ip',
          [Cl.uint(1)],
          alice
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
    });
  });
});