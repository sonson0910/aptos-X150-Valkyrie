/**
 * AptosAddressResolverService - Service for resolving Aptos addresses and names
 * 
 * This service provides the same interface as AddressResolverService
 * but works with Aptos addresses and naming services.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ConfigurationService } from './ConfigurationService';
import logger from '../utils/Logger';

export class AptosAddressResolverService {
    private static instance: AptosAddressResolverService;
    private config = ConfigurationService.getInstance();
    private static CACHE_KEY = 'aptos_address_resolver_cache_v1';
    private cache: Record<string, { address: string; updatedAt: number }> = {};

    static getInstance(): AptosAddressResolverService {
        if (!AptosAddressResolverService.instance) {
            AptosAddressResolverService.instance = new AptosAddressResolverService();
        }
        return AptosAddressResolverService.instance;
    }

    private async loadCache(): Promise<void> {
        try {
            const raw = await AsyncStorage.getItem(AptosAddressResolverService.CACHE_KEY);
            this.cache = raw ? JSON.parse(raw) : {};
        } catch (error) {
            logger.warn('Failed to load address resolver cache', 'AptosAddressResolverService.loadCache', error);
            this.cache = {};
        }
    }

    private async saveCache(): Promise<void> {
        try {
            await AsyncStorage.setItem(AptosAddressResolverService.CACHE_KEY, JSON.stringify(this.cache));
        } catch (error) {
            logger.warn('Failed to save address resolver cache', 'AptosAddressResolverService.saveCache', error);
        }
    }

    /**
     * Resolve input to Aptos address
     * @param input - Input string (address, name, or handle)
     * @param opts - Resolution options
     * @returns Resolved address and source
     */
    async resolve(
        input: string, 
        opts?: { network?: 'mainnet' | 'testnet' | 'devnet'; skipCache?: boolean }
    ): Promise<{ address: string; source: 'raw' | 'name' | 'mapping' | 'remote' | 'aptos_names' }> {
        await this.loadCache();
        
        const trimmed = input.trim();
        
        // If it's already a valid Aptos address, return it
        if (this.isValidAptosAddress(trimmed)) {
            return { address: trimmed, source: 'raw' };
        }
        
        // Check cache first (unless skipCache is true)
        if (!opts?.skipCache && this.cache[trimmed]) {
            const cached = this.cache[trimmed];
            const age = Date.now() - cached.updatedAt;
            const maxAge = 24 * 60 * 60 * 1000; // 24 hours
            
            if (age < maxAge) {
                return { address: cached.address, source: 'mapping' };
            }
        }
        
        // Try to resolve as name/handle
        const resolved = await this.resolveName(trimmed, opts?.network || 'mainnet');
        if (resolved) {
            // Cache the result
            this.cache[trimmed] = { address: resolved, updatedAt: Date.now() };
            await this.saveCache();
            return { address: resolved, source: 'name' };
        }
        
        // Fallback: return input unchanged (UI should validate)
        return { address: trimmed, source: 'raw' };
    }

    /**
     * Check if string is a valid Aptos address
     * @param address - Address to check
     * @returns True if valid Aptos address format
     */
    private isValidAptosAddress(address: string): boolean {
        try {
            if (!address.startsWith('0x')) {
                return false;
            }
            
            const hexPart = address.slice(2);
            if (hexPart.length !== 64) {
                return false;
            }
            
            return /^[0-9a-fA-F]+$/.test(hexPart);
        } catch (error) {
            return false;
        }
    }

    /**
     * Resolve name to Aptos address
     * @param name - Name to resolve
     * @param network - Network to resolve on
     * @returns Resolved address or null
     */
    private async resolveName(name: string, network: 'mainnet' | 'testnet' | 'devnet'): Promise<string | null> {
        try {
            // Check configuration for name service resolvers
            const nameServiceCfg = this.config.getSetting('aptosNameService') || {};
            
            // Try remote resolvers first
            const resolvers: string[] = Array.isArray(nameServiceCfg.remoteResolvers) 
                ? nameServiceCfg.remoteResolvers 
                : [];
                
            for (const endpoint of resolvers) {
                try {
                    const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}name=${encodeURIComponent(name)}&network=${network}`;
                    const resp = await fetch(url, { method: 'GET' });
                    if (!resp.ok) continue;
                    
                    const data = await resp.json().catch(() => ({} as any));
                    const candidate = data?.address || data?.result?.address || data?.data?.address;
                    
                    if (typeof candidate === 'string' && this.isValidAptosAddress(candidate)) {
                        return candidate;
                    }
                } catch (error) {
                    // Try next resolver
                    continue;
                }
                await new Promise(r => setTimeout(r, 100));
            }
            
            // Try Aptos Names service (if configured)
            const aptosNamesCfg = nameServiceCfg.aptosNames || {};
            if (aptosNamesCfg.enabled && aptosNamesCfg.contractAddress) {
                try {
                    const resolved = await this.resolveAptosNames(name, aptosNamesCfg.contractAddress, network);
                    if (resolved) {
                        return resolved;
                    }
                } catch (error) {
                    logger.warn('Failed to resolve via Aptos Names', 'AptosAddressResolverService.resolveName', error);
                }
            }
            
            return null;
        } catch (error) {
            logger.error('Failed to resolve name', 'AptosAddressResolverService.resolveName', error);
            return null;
        }
    }

    /**
     * Resolve name using Aptos Names service
     * @param name - Name to resolve
     * @param contractAddress - Aptos Names contract address
     * @param network - Network to resolve on
     * @returns Resolved address or null
     */
    private async resolveAptosNames(
        name: string, 
        contractAddress: string, 
        network: 'mainnet' | 'testnet' | 'devnet'
    ): Promise<string | null> {
        try {
            // This would require Aptos SDK to query the contract
            // For now, return null as this is a placeholder implementation
            logger.debug('Aptos Names resolution not implemented yet', 'AptosAddressResolverService.resolveAptosNames');
            return null;
        } catch (error) {
            logger.error('Failed to resolve via Aptos Names', 'AptosAddressResolverService.resolveAptosNames', error);
            return null;
        }
    }

    /**
     * Add address mapping to cache
     * @param name - Name or handle
     * @param address - Aptos address
     */
    async addMapping(name: string, address: string): Promise<void> {
        try {
            await this.loadCache();
            this.cache[name] = { address, updatedAt: Date.now() };
            await this.saveCache();
            
            logger.debug('Address mapping added', 'AptosAddressResolverService.addMapping', { name, address });
        } catch (error) {
            logger.error('Failed to add address mapping', 'AptosAddressResolverService.addMapping', error);
        }
    }

    /**
     * Remove address mapping from cache
     * @param name - Name or handle to remove
     */
    async removeMapping(name: string): Promise<void> {
        try {
            await this.loadCache();
            delete this.cache[name];
            await this.saveCache();
            
            logger.debug('Address mapping removed', 'AptosAddressResolverService.removeMapping', { name });
        } catch (error) {
            logger.error('Failed to remove address mapping', 'AptosAddressResolverService.removeMapping', error);
        }
    }

    /**
     * Get all cached mappings
     * @returns Object with name -> address mappings
     */
    async getAllMappings(): Promise<Record<string, string>> {
        try {
            await this.loadCache();
            const mappings: Record<string, string> = {};
            
            for (const [name, data] of Object.entries(this.cache)) {
                mappings[name] = data.address;
            }
            
            return mappings;
        } catch (error) {
            logger.error('Failed to get all mappings', 'AptosAddressResolverService.getAllMappings', error);
            return {};
        }
    }

    /**
     * Clear all cached mappings
     */
    async clearCache(): Promise<void> {
        try {
            this.cache = {};
            await this.saveCache();
            
            logger.info('Address resolver cache cleared', 'AptosAddressResolverService.clearCache');
        } catch (error) {
            logger.error('Failed to clear cache', 'AptosAddressResolverService.clearCache', error);
        }
    }

    /**
     * Cleanup service
     */
    cleanup(): void {
        logger.info('AptosAddressResolverService cleaned up', 'AptosAddressResolverService.cleanup');
    }
}

export default AptosAddressResolverService;
