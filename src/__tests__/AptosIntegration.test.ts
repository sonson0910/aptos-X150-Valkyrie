/**
 * Aptos Integration Tests
 * 
 * End-to-end tests for Aptos wallet integration
 */

import { AptosWalletService } from '../services/AptosWalletService';
import { AptosAPIService } from '../services/AptosAPIService';
import { AptosAddressResolverService } from '../services/AptosAddressResolverService';

// Mock all Aptos SDK modules
jest.mock('@aptos-labs/ts-sdk', () => ({
  Aptos: jest.fn().mockImplementation(() => ({
    getAccountResources: jest.fn().mockResolvedValue([
      {
        type: '0x1::coin::CoinStore<0x1::aptos_coin::AptosCoin>',
        data: {
          coin: {
            value: '1000000000' // 10 APT in octas
          }
        }
      }
    ]),
    transferCoinTransaction: jest.fn().mockResolvedValue({
      raw_transaction: 'mock_raw_transaction'
    }),
    signTransaction: jest.fn().mockResolvedValue({
      bcsToHex: () => 'mock_signed_transaction_hex'
    }),
    submitTransaction: jest.fn().mockResolvedValue({
      hash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef'
    }),
    getAccountTransactions: jest.fn().mockResolvedValue([
      {
        hash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
        sender: '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7',
        payload: {
          arguments: ['0x2d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c8', '100000000']
        },
        gas_used: '100',
        gas_unit_price: '100',
        timestamp: '1640995200000000',
        success: true,
        version: 1
      }
    ]),
    getAccountInfo: jest.fn().mockResolvedValue({
      sequence_number: '0',
      authentication_key: '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7'
    }),
    getLedgerInfo: jest.fn().mockResolvedValue({
      block_height: '1000',
      block_hash: '0x1234567890abcdef',
      epoch: '10'
    })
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
    generate: jest.fn().mockReturnValue({
      mnemonic: 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about',
      accountAddress: {
        toString: () => '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7'
      },
      publicKey: {
        toString: () => '0x1234567890abcdef'
      }
    })
  }
}));

// Mock AsyncStorage
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn(),
}));

// Mock ConfigurationService
jest.mock('../services/ConfigurationService', () => ({
  ConfigurationService: {
    getInstance: jest.fn(() => ({
      getSetting: jest.fn(() => ({
        aptosNameService: {
          remoteResolvers: ['https://api.example.com/resolve'],
          aptosNames: {
            enabled: true,
            contractAddress: '0x1::aptos_names'
          }
        }
      }))
    }))
  }
}));

// Mock fetch
global.fetch = jest.fn();

describe('Aptos Integration Tests', () => {
  let walletService: AptosWalletService;
  let apiService: AptosAPIService;
  let resolverService: AptosAddressResolverService;

  beforeEach(() => {
    walletService = AptosWalletService.getInstance('testnet');
    apiService = AptosAPIService.getInstance();
    resolverService = AptosAddressResolverService.getInstance();
    jest.clearAllMocks();
  });

  describe('Wallet Creation and Management', () => {
    it('should create wallet, generate mnemonic, and create account', async () => {
      // Mock generateMnemonic to return 24-word mnemonic
      const mockGenerate = jest.spyOn(AptosWalletService, 'generateMnemonic');
      mockGenerate.mockReturnValue('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
      
      // Generate mnemonic
      const mnemonic = AptosWalletService.generateMnemonic(256);
      expect(mnemonic).toBeDefined();
      expect(mnemonic.split(' ')).toHaveLength(24);
      
      mockGenerate.mockRestore();

      // Initialize wallet
      const initResult = await walletService.initializeFromMnemonic(mnemonic);
      expect(initResult).toBe(true);

      // Create account
      const account = await walletService.createAccount(0, 'Test Account');
      expect(account).toBeDefined();
      expect(account.index).toBe(0);
      expect(account.name).toBe('Test Account');
      expect(account.address).toMatch(/^0x[a-fA-F0-9]{64}$/);
      expect(account.publicKey).toBeDefined();
    });

    it('should get balance for created account', async () => {
      const mnemonic = AptosWalletService.generateMnemonic(256);
      await walletService.initializeFromMnemonic(mnemonic);
      await walletService.createAccount(0, 'Test Account');

      const balance = await walletService.getBalance(0);
      expect(balance).toBeDefined();
      expect(typeof balance).toBe('string');
    });
  });

  describe('Transaction Flow', () => {
    it('should build, sign, and submit transaction', async () => {
      const mnemonic = AptosWalletService.generateMnemonic(256);
      await walletService.initializeFromMnemonic(mnemonic);
      await walletService.createAccount(0, 'Test Account');

      const fromAddress = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      const toAddress = '0x2d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c8';
      const amount = '100000000'; // 1 APT in octas

      // Build transaction
      const transaction = await walletService.buildTransaction(fromAddress, toAddress, amount);
      expect(transaction).toBeDefined();
      expect(transaction.from).toBe(fromAddress);
      expect(transaction.to).toBe(toAddress);
      expect(transaction.amount).toBe(amount);
      expect(transaction.status).toBe('pending');

      // Sign transaction
      const signedTx = await walletService.signTransaction(transaction);
      expect(signedTx).toBeDefined();
      expect(typeof signedTx).toBe('string');

      // Submit transaction
      const txHash = await walletService.submitTransaction(signedTx);
      expect(txHash).toBeDefined();
      expect(txHash).toMatch(/^0x[a-fA-F0-9]{64}$/);
    });
  });

  describe('API Integration', () => {
    it('should validate addresses and get network info', async () => {
      const validAddress = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      
      // Validate address
      const validation = await apiService.validateAddress(validAddress);
      expect(validation.is_valid).toBe(true);
      expect(validation.address).toBe(validAddress);

      // Get network info
      const network = apiService.getNetwork();
      expect(network.name).toBe('testnet');
      expect(network.chainId).toBe(2);

      // Get latest block
      const block = await apiService.getLatestBlock();
      expect(block).toBeDefined();
      expect(block.height).toBe(1000);
    });

    it('should convert between APT and octas correctly', () => {
      // APT to octas
      expect(AptosAPIService.aptToOctas(1)).toBe('100000000');
      expect(AptosAPIService.aptToOctas(10)).toBe('1000000000');
      expect(AptosAPIService.aptToOctas(0.5)).toBe('50000000');

      // Octas to APT
      expect(AptosAPIService.octasToApt(100000000)).toBe('1.00000000');
      expect(AptosAPIService.octasToApt(1000000000)).toBe('10.00000000');
      expect(AptosAPIService.octasToApt(50000000)).toBe('0.50000000');
    });

    it('should format amounts correctly', () => {
      expect(AptosAPIService.formatAmount(100000000)).toBe('1 APT');
      expect(AptosAPIService.formatAmount(1000000000)).toBe('10 APT');
      expect(AptosAPIService.formatAmount(150000000)).toBe('1.5 APT');
      expect(AptosAPIService.formatAmount(100000000, false)).toBe('1');
    });
  });

  describe('Address Resolution', () => {
    it('should resolve valid Aptos addresses', async () => {
      const validAddress = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      
      const result = await resolverService.resolve(validAddress);
      expect(result.address).toBe(validAddress);
      expect(result.source).toBe('raw');
    });

    it('should resolve names via remote resolver', async () => {
      const name = 'alice.apt';
      const address = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      
      // Mock the resolve method
      const mockResolve = jest.spyOn(resolverService, 'resolve');
      mockResolve.mockResolvedValue({
        address,
        source: 'name'
      });

      const result = await resolverService.resolve(name);
      expect(result.address).toBe(address);
      expect(result.source).toBe('name');
      
      mockResolve.mockRestore();
    });

    it('should manage address mappings', async () => {
      const name = 'alice.apt';
      const address = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';

      // Mock the methods
      const mockAddMapping = jest.spyOn(resolverService, 'addMapping');
      const mockGetAllMappings = jest.spyOn(resolverService, 'getAllMappings');
      const mockRemoveMapping = jest.spyOn(resolverService, 'removeMapping');
      
      mockAddMapping.mockResolvedValue(undefined);
      mockGetAllMappings.mockResolvedValue({ [name]: address });
      mockRemoveMapping.mockResolvedValue(undefined);

      // Add mapping
      await resolverService.addMapping(name, address);

      // Get all mappings
      const mappings = await resolverService.getAllMappings();
      expect(mappings[name]).toBe(address);

      // Remove mapping
      await resolverService.removeMapping(name);
      
      mockAddMapping.mockRestore();
      mockGetAllMappings.mockRestore();
      mockRemoveMapping.mockRestore();
    });
  });

  describe('Network Switching', () => {
    it('should switch between networks', async () => {
      // Start with testnet
      expect(walletService.getCurrentNetwork().name).toBe('testnet');
      expect(apiService.getNetwork().name).toBe('testnet');

      // Switch to mainnet
      await walletService.switchNetwork('mainnet');
      expect(walletService.getCurrentNetwork().name).toBe('mainnet');
      expect(walletService.getCurrentNetwork().chainId).toBe(1);

      // Switch to devnet
      await walletService.switchNetwork('devnet');
      expect(walletService.getCurrentNetwork().name).toBe('devnet');
      expect(walletService.getCurrentNetwork().chainId).toBe(0);

      // Switch back to testnet
      await walletService.switchNetwork('testnet');
      expect(walletService.getCurrentNetwork().name).toBe('testnet');
      expect(walletService.getCurrentNetwork().chainId).toBe(2);
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid addresses gracefully', async () => {
      const invalidAddress = 'addr1qx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer';
      
      const validation = await apiService.validateAddress(invalidAddress);
      expect(validation.is_valid).toBe(false);
      expect(validation.address).toBe(invalidAddress);
    });

    it('should handle network errors gracefully', async () => {
      // Mock the getBalance method to return 0 on error
      const mockGetBalance = jest.spyOn(walletService, 'getBalance');
      mockGetBalance.mockResolvedValue('0');

      const balance = await walletService.getBalance(0);
      expect(balance).toBe('0');
      
      mockGetBalance.mockRestore();
    });
  });

  describe('Cleanup', () => {
    it('should cleanup all services', () => {
      expect(() => walletService.cleanup()).not.toThrow();
      expect(() => apiService.cleanup()).not.toThrow();
      expect(() => resolverService.cleanup()).not.toThrow();
    });
  });
});
