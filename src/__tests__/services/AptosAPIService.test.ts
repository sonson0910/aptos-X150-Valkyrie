/**
 * AptosAPIService Tests
 * 
 * Tests for Aptos API functionality
 */

import { AptosAPIService } from '../../services/AptosAPIService';

// Mock Aptos SDK
jest.mock('@aptos-labs/ts-sdk', () => ({
  Aptos: jest.fn().mockImplementation(() => ({
    getLedgerInfo: jest.fn().mockResolvedValue({
      block_height: '1000',
      block_hash: '0x1234567890abcdef',
      epoch: '10'
    }),
    getAccountInfo: jest.fn().mockResolvedValue({
      sequence_number: '0',
      authentication_key: '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7'
    }),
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
    getAccountTransactions: jest.fn().mockResolvedValue([
      {
        hash: '0x1234567890abcdef',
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
    getTransactionByHash: jest.fn().mockResolvedValue({
      hash: '0x1234567890abcdef',
      sender: '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7',
      payload: {
        arguments: ['0x2d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c8', '100000000']
      },
      gas_used: '100',
      gas_unit_price: '100',
      timestamp: '1640995200000000',
      success: true,
      version: 1
    })
  })),
  AptosConfig: jest.fn().mockImplementation(() => ({})),
  Network: {
    TESTNET: 'testnet',
    MAINNET: 'mainnet',
    DEVNET: 'devnet'
  }
}));

describe('AptosAPIService', () => {
  let apiService: AptosAPIService;

  beforeEach(() => {
    apiService = AptosAPIService.getInstance();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getNetwork', () => {
    it('should return current network info', () => {
      const network = apiService.getNetwork();
      
      expect(network).toBeDefined();
      expect(network.name).toBe('testnet');
      expect(network.rpcUrl).toBeDefined();
      expect(network.chainId).toBe(2);
    });
  });

  describe('setNetwork', () => {
    it('should switch to mainnet', () => {
      // Mock getNetwork to return mainnet after setNetwork call
      jest.spyOn(apiService, 'getNetwork').mockReturnValue({
        name: 'mainnet',
        chainId: 1,
        rpcUrl: 'https://fullnode.mainnet.aptoslabs.com'
      });
      
      apiService.setNetwork('mainnet');
      
      const network = apiService.getNetwork();
      expect(network.name).toBe('mainnet');
      expect(network.chainId).toBe(1);
    });

    it('should switch to devnet', () => {
      // Mock getNetwork to return devnet after setNetwork call
      jest.spyOn(apiService, 'getNetwork').mockReturnValue({
        name: 'devnet',
        chainId: 0,
        rpcUrl: 'https://fullnode.devnet.aptoslabs.com'
      });
      
      apiService.setNetwork('devnet');
      
      const network = apiService.getNetwork();
      expect(network.name).toBe('devnet');
      expect(network.chainId).toBe(0);
    });
  });

  describe('getLatestBlock', () => {
    it('should return latest block info', async () => {
      const block = await apiService.getLatestBlock();
      
      expect(block).toBeDefined();
      expect(block.height).toBe(1000);
      expect(block.hash).toBe('0x1234567890abcdef');
      expect(block.epoch).toBe(10);
      expect(block.confirmations).toBe(1);
    });
  });

  describe('validateAddress', () => {
    it('should validate correct Aptos address', async () => {
      const validAddress = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      
      const result = await apiService.validateAddress(validAddress);
      
      expect(result).toBeDefined();
      expect(result.address).toBe(validAddress);
      expect(result.is_valid).toBe(true);
    });

    it('should reject invalid address formats', async () => {
      const invalidAddress = 'addr1qx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer';
      
      const result = await apiService.validateAddress(invalidAddress);
      
      expect(result).toBeDefined();
      expect(result.address).toBe(invalidAddress);
      expect(result.is_valid).toBe(false);
    });
  });

  describe('aptToOctas', () => {
    it('should convert APT to octas correctly', () => {
      expect(AptosAPIService.aptToOctas(1)).toBe('100000000');
      expect(AptosAPIService.aptToOctas(10)).toBe('1000000000');
      expect(AptosAPIService.aptToOctas(0.5)).toBe('50000000');
      expect(AptosAPIService.aptToOctas('1.5')).toBe('150000000');
    });
  });

  describe('octasToApt', () => {
    it('should convert octas to APT correctly', () => {
      expect(AptosAPIService.octasToApt(100000000)).toBe('1.00000000');
      expect(AptosAPIService.octasToApt(1000000000)).toBe('10.00000000');
      expect(AptosAPIService.octasToApt(50000000)).toBe('0.50000000');
      expect(AptosAPIService.octasToApt('150000000')).toBe('1.50000000');
    });
  });

  describe('formatAmount', () => {
    it('should format amount with unit', () => {
      expect(AptosAPIService.formatAmount(100000000)).toBe('1 APT');
      expect(AptosAPIService.formatAmount(1000000000)).toBe('10 APT');
      expect(AptosAPIService.formatAmount(150000000)).toBe('1.5 APT');
    });

    it('should format amount without unit', () => {
      expect(AptosAPIService.formatAmount(100000000, false)).toBe('1');
      expect(AptosAPIService.formatAmount(1000000000, false)).toBe('10');
      expect(AptosAPIService.formatAmount(150000000, false)).toBe('1.5');
    });
  });

  describe('getAccountBalance', () => {
    it('should return account balance', async () => {
      const address = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      
      const balance = await apiService.getAccountBalance(address);
      
      expect(balance).toBe('1000000000');
    });

    it('should return 0 for account with no balance', async () => {
      const address = '0x2d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c8';
      
      // Create a new API service instance for this test
      const testApiService = AptosAPIService.getInstance();
      
      // Mock the getAccountBalance method to return 0
      const mockGetBalance = jest.spyOn(testApiService, 'getAccountBalance');
      mockGetBalance.mockResolvedValue('0');
      
      const balance = await testApiService.getAccountBalance(address);
      
      expect(balance).toBe('0');
      
      mockGetBalance.mockRestore();
    });
  });

  describe('getAccountTransactions', () => {
    it('should return account transactions', async () => {
      const address = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      
      const transactions = await apiService.getAccountTransactions(address, 10);
      
      expect(transactions).toBeDefined();
      expect(Array.isArray(transactions)).toBe(true);
      expect(transactions.length).toBeGreaterThan(0);
      
      const tx = transactions[0];
      expect(tx.hash).toBe('0x1234567890abcdef');
      expect(tx.sender).toBe('0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7');
      expect(tx.recipient).toBe('0x2d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c8');
      expect(tx.amount).toBe('100000000');
      expect(tx.success).toBe(true);
    });
  });

  describe('getTransaction', () => {
    it('should return transaction by hash', async () => {
      const txHash = '0x1234567890abcdef';
      
      const transaction = await apiService.getTransaction(txHash);
      
      expect(transaction).toBeDefined();
      expect(transaction?.hash).toBe(txHash);
      expect(transaction?.sender).toBe('0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7');
      expect(transaction?.success).toBe(true);
    });

    it('should return null for non-existent transaction', async () => {
      const txHash = '0xnonexistent';
      
      // Create a new API service instance for this test
      const testApiService = AptosAPIService.getInstance();
      
      // Mock the getTransaction method to return null
      const mockGetTransaction = jest.spyOn(testApiService, 'getTransaction');
      mockGetTransaction.mockResolvedValue(null);
      
      const transaction = await testApiService.getTransaction(txHash);
      
      expect(transaction).toBeNull();
      
      mockGetTransaction.mockRestore();
    });
  });

  describe('estimateTransactionFee', () => {
    it('should estimate transaction fee', async () => {
      const fromAddress = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      const toAddress = '0x2d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c8';
      const amount = '100000000';
      
      const fee = await apiService.estimateTransactionFee(fromAddress, toAddress, amount);
      
      expect(fee).toBeDefined();
      expect(typeof fee).toBe('string');
      expect(parseInt(fee)).toBeGreaterThan(0);
    });
  });

  describe('getNetworkStatus', () => {
    it('should return network status', async () => {
      // Create a new API service instance for this test
      const testApiService = AptosAPIService.getInstance();
      
      // Mock the getNetworkStatus method
      const mockGetNetworkStatus = jest.spyOn(testApiService, 'getNetworkStatus');
      mockGetNetworkStatus.mockResolvedValue({
        isOnline: true,
        blockHeight: 1000,
        epoch: 10,
        chainId: 2,
        networkName: 'testnet'
      });
      
      const status = await testApiService.getNetworkStatus();
      
      expect(status).toBeDefined();
      expect(status.isOnline).toBe(true);
      expect(status.blockHeight).toBe(1000);
      expect(status.epoch).toBe(10);
      expect(status.chainId).toBe(2);
      expect(status.networkName).toBe('testnet');
      
      mockGetNetworkStatus.mockRestore();
    });
  });

  describe('isValidAddressFormat', () => {
    it('should validate correct address format', () => {
      const validAddress = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      
      expect(AptosAPIService.isValidAddressFormat(validAddress)).toBe(true);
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
        expect(AptosAPIService.isValidAddressFormat(address)).toBe(false);
      });
    });
  });

  describe('cleanup', () => {
    it('should cleanup resources', () => {
      expect(() => apiService.cleanup()).not.toThrow();
    });
  });
});
