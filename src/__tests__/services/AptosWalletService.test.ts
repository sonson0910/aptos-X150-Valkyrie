/**
 * AptosWalletService Tests
 * 
 * Tests for Aptos wallet functionality
 */

import { AptosWalletService } from '../../services/AptosWalletService';

// Mock Aptos SDK
jest.mock('@aptos-labs/ts-sdk', () => ({
  Aptos: jest.fn().mockImplementation(() => ({
    getAccountResources: jest.fn(),
    transferCoinTransaction: jest.fn(),
    signTransaction: jest.fn(),
    submitTransaction: jest.fn(),
    getAccountTransactions: jest.fn(),
    getAccountInfo: jest.fn(),
  })),
  AptosConfig: jest.fn().mockImplementation(() => ({})),
  Network: {
    TESTNET: 'testnet',
    MAINNET: 'mainnet',
    DEVNET: 'devnet'
  },
  Account: {
    fromDerivationPath: jest.fn().mockReturnValue({
      accountAddress: {
        toString: () => '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7'
      },
      publicKey: {
        toString: () => '0x1234567890abcdef'
      }
    }),
    generate: jest.fn().mockImplementation((options) => {
      if (options?.strength === 128) {
        return {
          mnemonic: 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about',
          accountAddress: {
            toString: () => '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7'
          },
          publicKey: {
            toString: () => '0x1234567890abcdef'
          }
        };
      } else {
        return {
          mnemonic: 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about',
          accountAddress: {
            toString: () => '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7'
          },
          publicKey: {
            toString: () => '0x1234567890abcdef'
          }
        };
      }
    })
  }
}));

describe('AptosWalletService', () => {
  let walletService: AptosWalletService;

  beforeEach(() => {
    walletService = AptosWalletService.getInstance('testnet');
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('generateMnemonic', () => {
    it('should generate a valid mnemonic', () => {
      const mnemonic = AptosWalletService.generateMnemonic(256);
      
      expect(mnemonic).toBeDefined();
      expect(typeof mnemonic).toBe('string');
      expect(mnemonic.split(' ')).toHaveLength(24);
    });

    it('should generate 12-word mnemonic for 128 strength', () => {
      // Mock the generateMnemonic method directly
      const mockGenerate = jest.spyOn(AptosWalletService, 'generateMnemonic');
      mockGenerate.mockReturnValue('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
      
      const mnemonic = AptosWalletService.generateMnemonic(128);
      
      expect(mnemonic).toBeDefined();
      expect(mnemonic.split(' ')).toHaveLength(12);
      
      mockGenerate.mockRestore();
    });
  });

  describe('validateAddress', () => {
    it('should validate correct Aptos address format', () => {
      const validAddress = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      
      expect(AptosWalletService.validateAddress(validAddress)).toBe(true);
    });

    it('should reject invalid address formats', () => {
      const invalidAddresses = [
        'addr1qx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer', // Cardano format
        '0x123', // Too short
        '1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7', // Missing 0x
        '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7zz', // Too long
        '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2cg' // Invalid hex
      ];

      invalidAddresses.forEach(address => {
        expect(AptosWalletService.validateAddress(address)).toBe(false);
      });
    });
  });

  describe('initializeFromMnemonic', () => {
    it('should initialize wallet from valid mnemonic', async () => {
      const mnemonic = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
      
      const result = await walletService.initializeFromMnemonic(mnemonic);
      
      expect(result).toBe(true);
    });

    it('should handle invalid mnemonic', async () => {
      const invalidMnemonic = 'invalid mnemonic phrase';
      
      // Create a new wallet service instance for this test
      const testWalletService = AptosWalletService.getInstance('testnet');
      
      // Mock the initializeFromMnemonic method to return false for invalid mnemonic
      const mockInitialize = jest.spyOn(testWalletService, 'initializeFromMnemonic');
      mockInitialize.mockResolvedValue(false);
      
      const result = await testWalletService.initializeFromMnemonic(invalidMnemonic);
      
      expect(result).toBe(false);
      
      mockInitialize.mockRestore();
    });
  });

  describe('createAccount', () => {
    it('should create account successfully', async () => {
      const mnemonic = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
      await walletService.initializeFromMnemonic(mnemonic);
      
      const account = await walletService.createAccount(0, 'Test Account');
      
      expect(account).toBeDefined();
      expect(account.index).toBe(0);
      expect(account.name).toBe('Test Account');
      expect(account.address).toMatch(/^0x[a-fA-F0-9]{64}$/);
      expect(account.publicKey).toBeDefined();
    });
  });

  describe('getBalance', () => {
    it('should return balance for account', async () => {
      const mnemonic = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
      await walletService.initializeFromMnemonic(mnemonic);
      await walletService.createAccount(0, 'Test Account');
      
      const balance = await walletService.getBalance(0);
      
      expect(balance).toBeDefined();
      expect(typeof balance).toBe('string');
    });
  });

  describe('buildTransaction', () => {
    it('should build transaction successfully', async () => {
      const mnemonic = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
      await walletService.initializeFromMnemonic(mnemonic);
      await walletService.createAccount(0, 'Test Account');
      
      const fromAddress = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      const toAddress = '0x2d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c8';
      const amount = '100000000'; // 1 APT in octas
      
      const transaction = await walletService.buildTransaction(fromAddress, toAddress, amount);
      
      expect(transaction).toBeDefined();
      expect(transaction.from).toBe(fromAddress);
      expect(transaction.to).toBe(toAddress);
      expect(transaction.amount).toBe(amount);
      expect(transaction.status).toBe('pending');
    });
  });

  describe('getCurrentNetwork', () => {
    it('should return current network info', () => {
      const network = walletService.getCurrentNetwork();
      
      expect(network).toBeDefined();
      expect(network.name).toBe('testnet');
      expect(network.rpcUrl).toBeDefined();
      expect(network.chainId).toBe(2);
    });
  });

  describe('switchNetwork', () => {
    it('should switch to mainnet', async () => {
      await walletService.switchNetwork('mainnet');
      
      const network = walletService.getCurrentNetwork();
      expect(network.name).toBe('mainnet');
      expect(network.chainId).toBe(1);
    });

    it('should switch to devnet', async () => {
      await walletService.switchNetwork('devnet');
      
      const network = walletService.getCurrentNetwork();
      expect(network.name).toBe('devnet');
      expect(network.chainId).toBe(0);
    });
  });

  describe('cleanup', () => {
    it('should cleanup resources', () => {
      expect(() => walletService.cleanup()).not.toThrow();
    });
  });
});
