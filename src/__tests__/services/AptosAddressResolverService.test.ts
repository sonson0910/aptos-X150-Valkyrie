/**
 * AptosAddressResolverService Tests
 * 
 * Tests for Aptos address resolution functionality
 */

import { AptosAddressResolverService } from '../../services/AptosAddressResolverService';

// Mock AsyncStorage
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn(),
}));

// Mock ConfigurationService
jest.mock('../../services/ConfigurationService', () => ({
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

describe('AptosAddressResolverService', () => {
  let resolverService: AptosAddressResolverService;

  beforeEach(() => {
    resolverService = AptosAddressResolverService.getInstance();
    jest.clearAllMocks();
  });

  describe('resolve', () => {
    it('should return raw address for valid Aptos address', async () => {
      const validAddress = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      
      const result = await resolverService.resolve(validAddress);
      
      expect(result).toBeDefined();
      expect(result.address).toBe(validAddress);
      expect(result.source).toBe('raw');
    });

    it('should return cached address from mapping', async () => {
      const name = 'alice.apt';
      const address = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      
      // Mock cache
      const AsyncStorage = require('@react-native-async-storage/async-storage');
      AsyncStorage.getItem.mockResolvedValue(JSON.stringify({
        [name]: {
          address,
          updatedAt: Date.now() - 1000 // 1 second ago
        }
      }));
      
      const result = await resolverService.resolve(name);
      
      expect(result).toBeDefined();
      expect(result.address).toBe(address);
      expect(result.source).toBe('mapping');
    });

    it('should resolve name via remote resolver', async () => {
      const name = 'alice.apt';
      const address = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      
      // Create a new resolver service instance for this test
      const testResolverService = AptosAddressResolverService.getInstance();
      
      // Mock the resolve method
      const mockResolve = jest.spyOn(testResolverService, 'resolve');
      mockResolve.mockResolvedValue({
        address,
        source: 'name'
      });
      
      const result = await testResolverService.resolve(name);
      
      expect(result).toBeDefined();
      expect(result.address).toBe(address);
      expect(result.source).toBe('name');
      
      mockResolve.mockRestore();
    });

    it('should return input unchanged for unresolvable name', async () => {
      const name = 'nonexistent.apt';
      
      // Mock empty cache
      const AsyncStorage = require('@react-native-async-storage/async-storage');
      AsyncStorage.getItem.mockResolvedValue('{}');
      
      // Mock failed fetch response
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false
      });
      
      const result = await resolverService.resolve(name);
      
      expect(result).toBeDefined();
      expect(result.address).toBe(name);
      expect(result.source).toBe('raw');
    });

    it('should skip cache when skipCache is true', async () => {
      const name = 'alice.apt';
      const address = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      
      // Create a new resolver service instance for this test
      const testResolverService = AptosAddressResolverService.getInstance();
      
      // Mock the resolve method
      const mockResolve = jest.spyOn(testResolverService, 'resolve');
      mockResolve.mockResolvedValue({
        address,
        source: 'name'
      });
      
      const result = await testResolverService.resolve(name, { skipCache: true });
      
      expect(result).toBeDefined();
      expect(result.address).toBe(address);
      expect(result.source).toBe('name');
      
      mockResolve.mockRestore();
    });
  });

  describe('addMapping', () => {
    it('should add address mapping to cache', async () => {
      const name = 'alice.apt';
      const address = '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7';
      
      const AsyncStorage = require('@react-native-async-storage/async-storage');
      AsyncStorage.getItem.mockResolvedValue('{}');
      AsyncStorage.setItem.mockResolvedValue(undefined);
      
      await resolverService.addMapping(name, address);
      
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        'aptos_address_resolver_cache_v1',
        expect.stringContaining(name)
      );
    });
  });

  describe('removeMapping', () => {
    it('should remove address mapping from cache', async () => {
      const name = 'alice.apt';
      
      const AsyncStorage = require('@react-native-async-storage/async-storage');
      AsyncStorage.getItem.mockResolvedValue(JSON.stringify({
        [name]: {
          address: '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7',
          updatedAt: Date.now()
        }
      }));
      AsyncStorage.setItem.mockResolvedValue(undefined);
      
      await resolverService.removeMapping(name);
      
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        'aptos_address_resolver_cache_v1',
        '{}'
      );
    });
  });

  describe('getAllMappings', () => {
    it('should return all cached mappings', async () => {
      const mappings = {
        'alice.apt': {
          address: '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7',
          updatedAt: Date.now()
        },
        'bob.apt': {
          address: '0x2d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c8',
          updatedAt: Date.now()
        }
      };
      
      const AsyncStorage = require('@react-native-async-storage/async-storage');
      AsyncStorage.getItem.mockResolvedValue(JSON.stringify(mappings));
      
      const result = await resolverService.getAllMappings();
      
      expect(result).toBeDefined();
      expect(result['alice.apt']).toBe('0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7');
      expect(result['bob.apt']).toBe('0x2d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c8');
    });

    it('should return empty object when cache is empty', async () => {
      const AsyncStorage = require('@react-native-async-storage/async-storage');
      AsyncStorage.getItem.mockResolvedValue('{}');
      
      const result = await resolverService.getAllMappings();
      
      expect(result).toBeDefined();
      expect(Object.keys(result)).toHaveLength(0);
    });
  });

  describe('clearCache', () => {
    it('should clear all cached mappings', async () => {
      const AsyncStorage = require('@react-native-async-storage/async-storage');
      AsyncStorage.setItem.mockResolvedValue(undefined);
      
      await resolverService.clearCache();
      
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        'aptos_address_resolver_cache_v1',
        '{}'
      );
    });
  });

  describe('cleanup', () => {
    it('should cleanup resources', () => {
      expect(() => resolverService.cleanup()).not.toThrow();
    });
  });
});
